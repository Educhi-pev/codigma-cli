import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { trackCdFromInput } from './stores.js';

type PtyData = { sessionId: string; data: string };
type PtyExit = { sessionId: string };

type Entry = { term: Terminal; fit: FitAddon };

const terms = new Map<string, Entry>();
const lineBuf = new Map<string, string>();
const pending = new Map<string, string[]>();
let wired = false;

/** Acumula la línea tecleada para detectar `cd` (xterm entrega de a un carácter). */
function feedInput(sessionId: string, d: string): void {
  let buf = lineBuf.get(sessionId) ?? '';
  for (const ch of d) {
    if (ch === '\r' || ch === '\n') {
      if (buf) trackCdFromInput(buf);
      buf = '';
    } else if (ch === '\x7f' || ch === '\b') {
      buf = buf.slice(0, -1);
    } else if (ch === '\x03') {
      // Ctrl+C limpia la línea en curso
      buf = '';
    } else if (ch >= ' ') {
      buf += ch;
    }
  }
  if (buf.length > 512) buf = buf.slice(-512);
  lineBuf.set(sessionId, buf);
}

const theme = {
  background: '#0f1117',
  foreground: '#d5dae6',
  cursor: '#5b8cff',
  cursorAccent: '#0f1117',
  selectionBackground: 'rgba(91, 140, 255, 0.35)',
  black: '#161b22',
  red: '#ff7b72',
  green: '#3fb950',
  yellow: '#d29922',
  blue: '#58a6ff',
  magenta: '#bc8cff',
  cyan: '#39c5cf',
  white: '#b1bac4',
  brightBlack: '#484f58',
  brightRed: '#ffa198',
  brightGreen: '#56d364',
  brightYellow: '#e3b341',
  brightBlue: '#79c0ff',
  brightMagenta: '#d2a8ff',
  brightCyan: '#56d4dd',
  brightWhite: '#f0f6fc',
};

function wire(): void {
  if (wired) return;
  wired = true;
  listen<PtyData>('pty-data', (e) => {
    const entry = terms.get(e.payload.sessionId);
    if (!entry) {
      // el shell arrancó antes de que existiera la vista: bufferizar
      const buf = pending.get(e.payload.sessionId) ?? [];
      if (buf.length < 500) buf.push(e.payload.data);
      pending.set(e.payload.sessionId, buf);
      return;
    }
    entry.term.write(e.payload.data);
  }).catch(() => {});
  listen<PtyExit>('pty-exit', (e) => {
    const entry = terms.get(e.payload.sessionId);
    if (!entry) return;
    entry.term.writeln('');
    entry.term.writeln(
      '\x1b[90m[proceso finalizado — cierra la sesión para eliminarla]\x1b[0m'
    );
  }).catch(() => {});
}

export function createTerm(sessionId: string, container: HTMLElement): Entry {
  wire();
  const existing = terms.get(sessionId);
  if (existing) return existing;

  const term = new Terminal({
    fontSize: 14,
    fontFamily:
      "ui-monospace, 'Cascadia Mono', 'JetBrains Mono', Consolas, 'Courier New', monospace",
    theme,
    cursorBlink: true,
    scrollback: 10000,
    letterSpacing: 0,
    lineHeight: 1.15,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon());
  term.open(container);

  // volcar salida recibida antes de que la vista existiera
  const buf = pending.get(sessionId);
  if (buf) {
    pending.delete(sessionId);
    for (const chunk of buf) term.write(chunk);
  }

  const entry: Entry = { term, fit };
  terms.set(sessionId, entry);

  term.onData((d) => {
    feedInput(sessionId, d);
    invoke('write_session', { id: sessionId, data: d }).catch(() => {});
  });
  term.onResize(({ cols, rows }) => {
    invoke('resize_session', { id: sessionId, cols, rows }).catch(() => {});
  });

  return entry;
}

export function fitTerm(sessionId: string): void {
  const entry = terms.get(sessionId);
  if (!entry) return;
  try {
    entry.fit.fit();
  } catch {
    // contenedor oculto o tamaño 0: se reintentará al hacer visible
  }
}

export function focusTerm(sessionId: string): void {
  terms.get(sessionId)?.term.focus();
}

export function disposeTerm(sessionId: string): void {
  const entry = terms.get(sessionId);
  if (!entry) return;
  entry.term.dispose();
  terms.delete(sessionId);
  lineBuf.delete(sessionId);
}
