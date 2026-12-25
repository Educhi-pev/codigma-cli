import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { handleInputLine, markActivity, markEnter, markPrompt, setAgentTitle, setSessionCwd } from './stores.js';
import { parseOsc7Path } from './domain/path.ts';
import { stripInputEscapes } from './domain/modules.ts';
import { ICONS } from './icons.ts';
import { say } from './i18n.ts';
import { enablePaste, wireFileDrop } from './paste.ts';

type PtyData = { sessionId: string; data: string };
type PtyExit = { sessionId: string };

type Entry = {
  term: Terminal;
  fit: FitAddon;
  /** nodo raíz propio: se mueve entre contenedores sin recrear la terminal */
  host: HTMLDivElement;
  blocks: number;
  /** solo mientras el panel se ve; sin él, xterm usa el renderer DOM (en pausa si está oculto) */
  webgl?: WebglAddon;
  releaseTimer?: ReturnType<typeof setTimeout>;
};

const terms = new Map<string, Entry>();
const lineBuf = new Map<string, string>();
const pending = new Map<string, string[]>();
let wired = false;
const OSC_BLOCK = String.fromCharCode(27) + ']633;A';

export const TERM_FONT =
  "'JetBrains Mono', 'SF Mono', 'Cascadia Mono', Menlo, Consolas, 'Courier New', " +
  // Solo para los íconos (Powerlevel10k, Starship, eza…) que no traen las anteriores
  "'MesloLGS Nerd Font Mono', 'MesloLGS NF', 'JetBrainsMono Nerd Font Mono', 'CaskaydiaMono Nerd Font Mono', " +
  "'FiraCode Nerd Font Mono', 'Hack Nerd Font Mono', 'Symbols Nerd Font Mono', monospace";

const theme = {
  background: '#000000',
  foreground: '#e4e4e4',
  cursor: '#6ea8ff',
  cursorAccent: '#000000',
  selectionBackground: 'rgba(110, 168, 255, 0.28)',
  black: '#000000',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#22d3ee',
  white: '#d4d4d4',
  brightBlack: '#5c5c5c',
  brightRed: '#fca5a5',
  brightGreen: '#86efac',
  brightYellow: '#fde047',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#67e8f9',
  brightWhite: '#ffffff',
};

/** Acumula la línea tecleada para detectar `cd` y prompts de agente. */
function feedInput(sessionId: string, d: string): void {
  let buf = lineBuf.get(sessionId) ?? '';
  // historial (↑/↓): la línea la pone el shell, lo tecleado ya no la describe
  if (/^\x1b[[O][AB]$/.test(d)) buf = '';
  for (const ch of stripInputEscapes(d)) {
    if (ch === '\r' || ch === '\n') {
      markEnter(sessionId, buf);
      if (buf) handleInputLine(sessionId, buf);
      buf = '';
    } else if (ch === '\x7f' || ch === '\b') {
      buf = buf.slice(0, -1);
    } else if (ch === '\x03') {
      buf = '';
    } else if (ch >= ' ') {
      buf += ch;
    }
  }
  if (buf.length > 512) buf = buf.slice(-512);
  lineBuf.set(sessionId, buf);
}

function wire(): void {
  if (wired) return;
  wired = true;
  wireFileDrop((id) => terms.get(id)?.term);
  listen<PtyData>('pty-data', (e) => {
    const { sessionId, data } = e.payload;
    markActivity(sessionId);
    if (data.includes(OSC_BLOCK)) markPrompt(sessionId);
    const oscCwd = parseOsc7Path(data);
    if (oscCwd) setSessionCwd(sessionId, oscCwd);

    const entry = terms.get(sessionId);
    if (!entry) {
      const buf = pending.get(sessionId) ?? [];
      if (buf.length < 2000) buf.push(data);
      pending.set(sessionId, buf);
      return;
    }
    entry.term.write(data);
  }).catch(() => {});
  listen<PtyExit>('pty-exit', (e) => {
    const entry = terms.get(e.payload.sessionId);
    if (!entry) return;
    entry.term.write(`\r\n\x1b[38;2;92;92;92m[${say('process exited')}]\x1b[0m\r\n`);
  }).catch(() => {});
}

/**
 * Inicio de bloque (OSC 633;A emitido por la integración de shell):
 * ícono de carpeta en la línea del encabezado + separador en la línea en blanco previa.
 */
function startBlock(entry: Entry): void {
  const { term } = entry;
  if (term.buffer.active.type === 'alternate') return;
  entry.blocks += 1;

  // Las TUIs (Claude Code, Codex…) redibujan encima del buffer normal: solo se
  // muestran las decoraciones mientras la línea siga siendo nuestro encabezado/hueco.
  const lineText = (line: number) =>
    term.buffer.active.getLine(line)?.translateToString(true) ?? '';
  const isHeader = (line: number) => /^ {3}\S/.test(lineText(line));
  const isBlank = (line: number) => lineText(line).trim() === '';

  const head = term.registerMarker(0);
  if (head) {
    const deco = term.registerDecoration({ marker: head, x: 0, width: 2, layer: 'top' });
    deco?.onRender((el) => {
      if (!el.dataset.tm) {
        el.dataset.tm = '1';
        el.classList.add('tm-folder');
        el.innerHTML = ICONS.folder;
      }
      el.style.visibility = isHeader(head.line) ? 'visible' : 'hidden';
    });
  }

  if (entry.blocks > 1 && term.buffer.active.cursorY + term.buffer.active.baseY > 0) {
    const gap = term.registerMarker(-1);
    if (gap) {
      const sep = term.registerDecoration({ marker: gap, x: 0, width: term.cols, layer: 'bottom' });
      sep?.onRender((el) => {
        el.classList.add('tm-sep');
        const screen = el.closest('.xterm-screen') as HTMLElement | null;
        if (screen) el.style.width = `${screen.clientWidth}px`;
        el.style.visibility = isBlank(gap.line) && isHeader(gap.line + 1) ? 'visible' : 'hidden';
      });
    }
  }
}

/**
 * El renderer DOM dibuja los bloques (▐▛███▜▌) con la fuente y deja huecos entre
 * filas cuando lineHeight > 1; WebGL los dibuja a celda completa (customGlyphs).
 * Si no hay WebGL o se pierde el contexto, xterm vuelve solo al renderer DOM.
 */
function enableWebgl(entry: Entry): void {
  if (entry.webgl) return;
  try {
    const webgl = new WebglAddon();
    webgl.onContextLoss(() => releaseWebgl(entry));
    entry.term.loadAddon(webgl);
    entry.webgl = webgl;
  } catch (err) {
    console.warn('WebGL no disponible, se usa el renderer DOM', err);
  }
}

function releaseWebgl(entry: Entry): void {
  const { webgl, host } = entry;
  if (!webgl) return;
  entry.webgl = undefined;
  const canvases = [...host.querySelectorAll('canvas')];
  webgl.dispose();
  // El addon solo quita el canvas: sin esto el contexto sigue contando hasta que pase el GC
  for (const c of canvases) c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * El navegador permite unos 16 contextos WebGL: si cada terminal guarda el suyo, con muchas
 * abiertas alguna visible lo pierde. Por eso solo lo tienen los paneles que se ven.
 */
export function setTermVisible(sessionId: string, visible: boolean): void {
  const entry = terms.get(sessionId);
  if (!entry) return;
  clearTimeout(entry.releaseTimer);
  if (visible) enableWebgl(entry);
  // con un respiro: al soltarlo, xterm ya está en pausa y el panel nuevo reutiliza los glifos
  else if (entry.webgl) entry.releaseTimer = setTimeout(() => releaseWebgl(entry), 200);
}

function create(sessionId: string): Entry {
  wire();
  const host = document.createElement('div');
  host.className = 'tm-host';

  const term = new Terminal({
    fontSize: 13,
    fontFamily: TERM_FONT,
    theme,
    cursorBlink: true,
    cursorStyle: 'bar',
    cursorWidth: 2,
    scrollback: 10000,
    lineHeight: 1.32,
    allowProposedApi: true,
    drawBoldTextInBrightColors: false,
    fontWeightBold: '600',
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon());

  const entry: Entry = { term, fit, host, blocks: 0 };
  terms.set(sessionId, entry);

  term.parser.registerOscHandler(633, (data) => {
    if (data === 'A' || data.startsWith('A;')) startBlock(entry);
    return true;
  });

  term.onTitleChange((title) => setAgentTitle(sessionId, title));
  term.onData((d) => {
    feedInput(sessionId, d);
    invoke('write_session', { id: sessionId, data: d }).catch(() => {});
  });
  enablePaste(term, sessionId, host);
  term.onResize(({ cols, rows }) => {
    invoke('resize_session', { id: sessionId, cols, rows }).catch(() => {});
  });
  return entry;
}

/** Monta (o re-monta) la terminal de la sesión dentro de `container`. */
export function attachTerm(sessionId: string, container: HTMLElement): void {
  let entry = terms.get(sessionId);
  const fresh = !entry;
  if (!entry) entry = create(sessionId);
  if (entry.host.parentElement !== container) container.appendChild(entry.host);
  if (fresh) {
    entry.term.open(entry.host);
    const buf = pending.get(sessionId);
    if (buf) {
      pending.delete(sessionId);
      for (const chunk of buf) entry.term.write(chunk);
    }
  }
}

export function fitTerm(sessionId: string): void {
  const entry = terms.get(sessionId);
  if (!entry || !entry.host.isConnected || entry.host.clientWidth === 0) return;
  try {
    entry.fit.fit();
  } catch {
    /* contenedor oculto */
  }
}

export function focusTerm(sessionId: string): void {
  terms.get(sessionId)?.term.focus();
}

/** Libera la terminal: solo al cerrar la sesión, no al desmontar el componente. */
export function disposeTerm(sessionId: string): void {
  const entry = terms.get(sessionId);
  pending.delete(sessionId);
  lineBuf.delete(sessionId);
  if (!entry) return;
  clearTimeout(entry.releaseTimer);
  releaseWebgl(entry);
  entry.term.dispose();
  entry.host.remove();
  terms.delete(sessionId);
}
