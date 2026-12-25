import { writable, derived, get } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';
import { basename, resolveCdPath } from './domain/path.ts';
import { cleanAgentTitle, derivePromptTitle } from './domain/agentTitle.ts';
import {
  leaf,
  insertBeside,
  removeLeaf,
  moveLeaf,
  resizeAt,
  leafIds,
  neighbor,
  type LayoutNode,
  type Zone,
} from './domain/layout.ts';
import {
  AGENT_SPECS,
  buildCommand,
  shellFamily,
  titleFromPrompt,
  type PermissionMode,
} from './domain/agents.ts';
import { extendSpan, isRealWork, type WorkSpan } from './domain/activity.ts';
import type { TokenUsage } from './domain/usage.ts';
import { formatPaths } from './domain/paste.ts';
import { parseWorkspace, restoreLayout, resumeCommand, type SavedPane, type SavedSpace } from './domain/workspace.ts';
import { cleanName, nextColor, type WorkModule } from './domain/modules.ts';
import { disposeTerm, focusTerm } from './termManager.js';
import { AI_LOGOS } from './ai-logos.js';
import { pickShell } from './shellPicker.ts';
import { loadJson, persisted } from './persisted.ts';
import { say } from './i18n.ts';

// ───────────────────────────── tipos ─────────────────────────────

export type Shell = { id: string; name: string; short: string; path: string; args: string[] };

export type GitInfo = {
  repo: boolean;
  branch: string;
  ahead: number;
  behind: number;
  files: number;
  added: number;
  removed: number;
};

export type Session = {
  id: string;
  title: string;
  /** agente lanzado explícitamente (launcher / íconos del sidebar) */
  agent: string | null;
  /** true cuando el título viene del prompt del usuario */
  titled: boolean;
  exited: boolean;
  startedAt: number;
  cwd: string;
  /** último comando tecleado en el shell (vacío si no se conoce) */
  command: string;
  /** último encargo escrito al agente */
  task: string;
  /** id de la conversación del agente, para volver a ella al reabrir */
  resume: string | null;
};

/** Un "space": una pestaña superior con su propio layout de paneles. */
export type Section = {
  id: string;
  shellId: string;
  shellName: string;
  project: string;
  sessions: Session[];
  layout: LayoutNode | null;
  activeSessionId: string | null;
  maximizedSessionId: string | null;
  /** módulo de trabajo al que pertenece la pestaña */
  moduleId: string | null;
};

export type AiProviderInfo = {
  id: string;
  label: string;
  installed: boolean;
  detail: string;
  percent: number | null;
};

export type ArchivedItem = {
  id: string;
  title: string;
  project: string;
  cwd: string;
  agent: string | null;
  closedAt: number;
  moduleId?: string | null;
  /** lo que se archivó, para reabrirlo igual (falta en los de versiones anteriores) */
  space?: SavedSpace;
};

export type AgentStatus = 'working' | 'waiting' | 'exited';

export type AgentRow = {
  sectionId: string;
  session: Session;
  project: string;
  cli: string;
  status: AgentStatus;
  moduleId: string | null;
};

/** Panel sin agente: un shell, quizá con un comando en marcha. */
export type TerminalRow = {
  sectionId: string;
  session: Session;
  label: string;
  running: boolean;
  moduleId: string | null;
};

/** segundos de agente trabajando y sesiones iniciadas, por CLI y por día (YYYY-MM-DD) */
export type UsageLog = Record<string, { seconds: Record<string, number>; sessions: Record<string, number> }>;

export const EMPTY_GIT: GitInfo = {
  repo: false,
  branch: '',
  ahead: 0,
  behind: 0,
  files: 0,
  added: 0,
  removed: 0,
};

/** sin salida durante este tiempo → el agente está esperando al usuario */
const IDLE_MS = 2500;

// ───────────────────────────── stores ─────────────────────────────

export const shells = writable<Shell[]>([]);
export const sections = writable<Section[]>([]);
export const activeSectionId = writable<string | null>(null);
export const toolsOpen = writable(false);
export const sidebarOpen = persisted('tm.sidebarOpen', true);
/** anchos de los paneles, en px */
export const sidebarWidth = persisted('tm.sidebarWidth', 280);
export const toolsWidth = persisted('tm.toolsWidth', 300);
export const editorWidth = persisted('tm.editorWidth', 560);
export const editorMaximized = writable(false);
export const showLauncher = writable(false);
export const aiBySession = writable<Record<string, string>>({});
export const aiProviders = writable<AiProviderInfo[]>([]);
export const cwdHome = writable<string>('');
export const now = writable(Date.now());
/** sesiones de agente que terminaron de trabajar sin estar en foco */
export const attention = writable<Record<string, true>>({});
export const archivedItems = persisted<ArchivedItem[]>('tm.archived', []);
export const recentDirs = persisted<string[]>('tm.recentDirs', []);
export const usageLog = persisted<UsageLog>('tm.usage', {});
/** directorio elegido en el launcher (vacío = cwd activo) */
export const launcherDir = writable<string>('');
/** módulo donde se abrirá lo que lance el launcher */
export const launcherModule = writable<string | null>(null);
export const modules = persisted<WorkModule[]>('tm.modules', []);
/** módulo cuyo nombre se está editando en el sidebar */
export const editingModule = writable<string | null>(null);
/** avisos del sistema al terminar un agente */
export const notifyEnabled = persisted('tm.notify', true);

const lastOutput = new Map<string, number>();
const pendingCommand = new Map<string, string>();
const workSpans = new Map<string, WorkSpan>();
/** shells en su prompt / con un comando en marcha (requiere integración de shell) */
const atPrompt = new Set<string>();
const running = new Set<string>();

export const activeSection = derived([sections, activeSectionId], ([$s, $id]) => $s.find((s) => s.id === $id) ?? null);

export const activeSession = derived(activeSection, ($sec) =>
  $sec ? $sec.sessions.find((s) => s.id === $sec.activeSessionId) ?? null : null
);

/** Directorio activo (ToolsPanel y launcher). */
export const cwd = derived([activeSession, cwdHome], ([$sess, $home]) => $sess?.cwd || $home || '');

/** CLI de agente en una sesión: detectada por el watcher, o recién lanzada (mientras arranca). */
export function cliOf(session: Session, ai: Record<string, string>, at: number): string | null {
  const detected = ai[session.id];
  if (detected) return detected;
  if (session.agent && !session.exited && at - session.startedAt < 10_000) return session.agent;
  return null;
}

function statusOf(session: Session, at: number): AgentStatus {
  if (session.exited) return 'exited';
  const last = lastOutput.get(session.id) ?? 0;
  return at - last < IDLE_MS ? 'working' : 'waiting';
}

/** Todas las sesiones con un agente activo (lo que lista el sidebar). */
export const agents = derived([sections, aiBySession, now], ([$sections, $ai, $now]) => {
  const rows: AgentRow[] = [];
  for (const sec of $sections) {
    for (const session of sec.sessions) {
      const cli = cliOf(session, $ai, $now);
      if (!cli) continue;
      rows.push({
        sectionId: sec.id,
        session,
        project: basename(session.cwd) || sec.project,
        cli,
        status: statusOf(session, $now),
        moduleId: sec.moduleId,
      });
    }
  }
  return rows;
});

/** Paneles sin agente (servidores, builds, shells): se listan dentro de los módulos. */
export const terminals = derived([sections, aiBySession, now], ([$sections, $ai, $now]) => {
  const rows: TerminalRow[] = [];
  for (const sec of $sections) {
    for (const session of sec.sessions) {
      if (cliOf(session, $ai, $now)) continue;
      rows.push({
        sectionId: sec.id,
        session,
        label: session.command || sec.shellName,
        running: !session.exited && running.has(session.id),
        moduleId: sec.moduleId,
      });
    }
  }
  return rows;
});

// ───────────────────────────── helpers ─────────────────────────────

function findSession(sessionId: string): { sec: Section; session: Session } | null {
  for (const sec of get(sections)) {
    const session = sec.sessions.find((s) => s.id === sessionId);
    if (session) return { sec, session };
  }
  return null;
}

function updateSection(sectionId: string, fn: (sec: Section) => Section): void {
  sections.update((list) => list.map((s) => (s.id === sectionId ? fn(s) : s)));
}

function updateSession(sessionId: string, fn: (s: Session) => Session): void {
  sections.update((list) =>
    list.map((sec) =>
      sec.sessions.some((s) => s.id === sessionId)
        ? { ...sec, sessions: sec.sessions.map((s) => (s.id === sessionId ? fn(s) : s)) }
        : sec
    )
  );
}

function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function agentLabel(id: string | null): string {
  return (id && AI_LOGOS[id]?.label) || say('Agent');
}

// ───────────────────────────── arranque ─────────────────────────────

export async function initShells(): Promise<Shell[]> {
  const list = await invoke<Shell[]>('list_shells');
  shells.set(list);
  return list;
}

export async function loadHome(): Promise<void> {
  const home = await invoke<string>('get_home').catch(() => '');
  if (home) cwdHome.set(home);
}

export async function loadAiProviders(): Promise<void> {
  try {
    aiProviders.set(await invoke<AiProviderInfo[]>('list_ai_providers'));
  } catch {
    /* sin inspección local */
  }
}

const usageCache = new Map<string, { at: number; value: Promise<TokenUsage> }>();

/** Tokens y límites de una CLI; se releen del disco como mucho cada 20 s. */
export function fetchTokenUsage(cli: string): Promise<TokenUsage> {
  const hit = usageCache.get(cli);
  if (hit && Date.now() - hit.at < 20_000) return hit.value;
  const value = invoke<TokenUsage>('token_usage', { cli });
  value.catch(() => usageCache.delete(cli));
  usageCache.set(cli, { at: Date.now(), value });
  return value;
}

// ───────────────────────────── git / cwd ─────────────────────────────

export function setSessionCwd(sessionId: string, nextCwd: string): void {
  if (!nextCwd) return;
  const found = findSession(sessionId);
  if (!found || found.session.cwd === nextCwd) return;
  sections.update((list) =>
    list.map((sec) => {
      if (sec.id !== found.sec.id) return sec;
      return {
        ...sec,
        project: sec.activeSessionId === sessionId ? basename(nextCwd) || sec.project : sec.project,
        sessions: sec.sessions.map((s) => (s.id === sessionId ? { ...s, cwd: nextCwd } : s)),
      };
    })
  );
  rememberDir(nextCwd);
}

export function rememberDir(dir: string): void {
  if (!dir || dir === get(cwdHome)) return;
  recentDirs.update((list) => [dir, ...list.filter((d) => d !== dir)].slice(0, 12));
}

export async function fetchGit(path: string): Promise<GitInfo> {
  try {
    return await invoke<GitInfo>('git_info', { path });
  } catch {
    return EMPTY_GIT;
  }
}

// ───────────────────────────── sesiones ─────────────────────────────

type SpawnOpts = {
  shellId?: string;
  cwd?: string;
  /** comando a ejecutar cuando el shell muestre su primer prompt */
  command?: string;
  agent?: string | null;
  title?: string;
  task?: string;
  resume?: string | null;
  /** sin indicar: el módulo de la pestaña activa (o el del launcher) */
  moduleId?: string | null;
};

async function spawn(shellId: string, dir: string, opts: SpawnOpts): Promise<Session> {
  const id = await invoke<string>('create_session', { shell: shellId, cols: 100, rows: 30, cwd: dir || null });
  if (opts.command) {
    pendingCommand.set(id, opts.command);
    // shells sin integración no emiten OSC 633: enviar igual tras un margen
    setTimeout(() => promptReady(id), 4000);
  }
  return {
    id,
    title: opts.title ?? (opts.agent ? agentLabel(opts.agent) : ''),
    agent: opts.agent ?? null,
    titled: Boolean(opts.title),
    exited: false,
    startedAt: Date.now(),
    cwd: dir,
    command: '',
    task: opts.task ?? '',
    resume: opts.resume ?? null,
  };
}

/** El shell volvió a su prompt (OSC 633;A): ya no hay comando en marcha. */
export function markPrompt(sessionId: string): void {
  atPrompt.add(sessionId);
  running.delete(sessionId);
  if (promptReady(sessionId)) {
    // el comando lo escribió la app: el próximo Enter ya es para el programa, no para el shell
    atPrompt.delete(sessionId);
    running.add(sessionId);
  }
}

/**
 * Enter en la terminal. Solo cuenta si el shell estaba en su prompt: así lo que se
 * escribe dentro de un programa (contraseñas incluidas) nunca acaba como título.
 */
export function markEnter(sessionId: string, line: string): void {
  if (!atPrompt.delete(sessionId)) return;
  running.add(sessionId);
  // comando nuevo: el título del agente anterior ya no aplica
  updateSession(sessionId, (s) => ({ ...s, command: line.trim().slice(0, 80), title: '', titled: false, task: '', resume: null }));
}

/** El agente cambió el título de la ventana: dice en qué está trabajando. */
export function setAgentTitle(sessionId: string, raw: string): void {
  const session = findSession(sessionId)?.session;
  if (!session || !cliOf(session, get(aiBySession), Date.now())) return;
  const title = cleanAgentTitle(raw, [basename(session.cwd)]);
  if (title && title !== session.title) updateSession(sessionId, (s) => ({ ...s, title, titled: true }));
}

/** Llamado cuando el shell imprimió su primer prompt: envía el comando pendiente. */
export function promptReady(sessionId: string): boolean {
  const command = pendingCommand.get(sessionId);
  if (!command) return false;
  pendingCommand.delete(sessionId);
  invoke('write_session', { id: sessionId, data: command + '\r' }).catch(() => {});
  return true;
}

function resolveShell(shellId?: string): Shell | undefined {
  const list = get(shells);
  return list.find((s) => s.id === shellId) ?? list[0];
}

/** En Windows pregunta CMD o PowerShell; en el resto abre el shell del usuario. */
async function chooseShell(): Promise<string | null | undefined> {
  const list = get(shells);
  if (list.length < 2 || !/Windows/i.test(navigator.userAgent)) return undefined;
  return pickShell(list);
}

/** Terminal nueva pedida por el usuario: pregunta el shell antes de abrirla. */
export async function newTerminal(opts: SpawnOpts = {}): Promise<void> {
  const shellId = await chooseShell();
  if (shellId !== null) await createSection({ ...opts, shellId });
}

export async function newSplit(zone: Zone = 'right'): Promise<void> {
  const shellId = await chooseShell();
  if (shellId !== null) await splitPane(zone, { shellId });
}

/** Crea un nuevo space (pestaña) con una sesión. */
export async function createSection(opts: SpawnOpts = {}): Promise<void> {
  const shell = resolveShell(opts.shellId);
  if (!shell) return;
  if (!get(cwdHome)) await loadHome();
  const dir = opts.cwd || get(cwd) || get(cwdHome);
  const inherited = get(showLauncher) ? get(launcherModule) : get(activeSection)?.moduleId;
  const wanted = opts.moduleId !== undefined ? opts.moduleId : inherited;
  const moduleId = get(modules).some((m) => m.id === wanted) ? wanted! : null;
  try {
    const session = await spawn(shell.id, dir, opts);
    const section: Section = {
      id: crypto.randomUUID(),
      shellId: shell.id,
      shellName: shell.name,
      project: basename(dir) || shell.name,
      sessions: [session],
      layout: leaf(session.id),
      activeSessionId: session.id,
      maximizedSessionId: null,
      moduleId,
    };
    sections.update((v) => [...v, section]);
    activeSectionId.set(section.id);
    showLauncher.set(false);
    rememberDir(dir);
  } catch (e) {
    console.error('create_section failed:', e);
  }
}

/** Divide el panel activo (o crea un space si no hay ninguno). */
export async function splitPane(zone: Zone = 'right', opts: SpawnOpts = {}): Promise<void> {
  const sec = get(activeSection);
  if (!sec || get(showLauncher)) {
    await createSection(opts);
    return;
  }
  const target = sec.activeSessionId ?? leafIds(sec.layout).at(-1);
  const from = sec.sessions.find((s) => s.id === target);
  const dir = opts.cwd || from?.cwd || get(cwdHome);
  try {
    const session = await spawn(opts.shellId ?? sec.shellId, dir, opts);
    updateSection(sec.id, (s) => ({
      ...s,
      sessions: [...s.sessions, session],
      layout: insertBeside(s.layout, target ?? session.id, session.id, zone),
      activeSessionId: session.id,
      maximizedSessionId: null,
    }));
    focusIfActive(session.id);
  } catch (e) {
    console.error('split failed:', e);
  }
}

export type LaunchRequest = {
  agentId: string;
  prompt: string;
  /** rutas de imágenes o archivos adjuntos: se añaden al final del prompt */
  attachments?: string[];
  model: string;
  mode: PermissionMode;
  cwd?: string;
  shellId?: string;
};

/** Launcher "What should we build?": abre un space con el agente y el prompt. */
export async function launchAgent(req: LaunchRequest): Promise<void> {
  const spec = AGENT_SPECS.find((a) => a.id === req.agentId);
  if (!spec) return;
  const shell = resolveShell(req.shellId);
  if (!shell) return;
  const files = formatPaths(req.attachments ?? [], shellFamily(shell.id), true);
  const prompt = [req.prompt.trim(), files].filter(Boolean).join('\n');
  const command = buildCommand(spec.argv(prompt, req.model, req.mode), shellFamily(shell.id));
  await createSection({
    shellId: shell.id,
    cwd: req.cwd,
    command,
    agent: spec.id,
    title: req.prompt.trim() ? titleFromPrompt(req.prompt) : undefined,
  });
}

/** Íconos del pie del sidebar: abre la CLI en una pestaña nueva. */
export async function launchCli(cliId: string): Promise<void> {
  await createSection({ command: cliId, agent: cliId });
}

export function setActiveSection(id: string): void {
  activeSectionId.set(id);
  showLauncher.set(false);
  const sec = get(sections).find((s) => s.id === id);
  if (sec?.activeSessionId) clearAttention(sec.activeSessionId);
}

export function setActiveSession(sectionId: string, sessionId: string): void {
  updateSection(sectionId, (s) => ({
    ...s,
    activeSessionId: sessionId,
    project: basename(s.sessions.find((x) => x.id === sessionId)?.cwd ?? '') || s.project,
  }));
  clearAttention(sessionId);
}

/** Enfoca una sesión desde el sidebar (cambia de space si hace falta). */
export function focusSession(sectionId: string, sessionId: string): void {
  setActiveSection(sectionId);
  setActiveSession(sectionId, sessionId);
  focusIfActive(sessionId);
}

/** Enfoca la terminal en el siguiente fotograma, si para entonces sigue siendo la activa. */
function focusIfActive(sessionId: string): void {
  requestAnimationFrame(() => {
    if (get(activeSession)?.id === sessionId) focusTerm(sessionId);
  });
}

function clearAttention(sessionId: string): void {
  if (!get(attention)[sessionId]) return;
  attention.update((a) => {
    const next = { ...a };
    delete next[sessionId];
    return next;
  });
}

export function toggleMaximizePane(sectionId: string, sessionId: string): void {
  updateSection(sectionId, (s) => ({
    ...s,
    activeSessionId: sessionId,
    maximizedSessionId: s.maximizedSessionId === sessionId ? null : sessionId,
  }));
}

export function movePane(sectionId: string, src: string, target: string, zone: Zone): void {
  updateSection(sectionId, (s) => (s.layout ? { ...s, layout: moveLeaf(s.layout, src, target, zone) } : s));
}

export function resizePane(sectionId: string, path: number[], index: number, delta: number): void {
  updateSection(sectionId, (s) => (s.layout ? { ...s, layout: resizeAt(s.layout, path, index, delta) } : s));
}

/** Las acciones de foco devuelven false si no había a dónde ir: el atajo pasa entonces a la terminal. */
export function cycleSection(dir: 1 | -1): boolean {
  const list = get(sections);
  if (list.length < 2) return false;
  const idx = list.findIndex((s) => s.id === get(activeSectionId));
  const next = list[(idx + dir + list.length) % list.length];
  if (next) setActiveSection(next.id);
  return true;
}

/** Pestaña N; 9 es siempre la última, como en Ghostty y los navegadores. */
export function goToSection(n: number): boolean {
  const target = n === 9 ? get(sections).at(-1) : get(sections)[n - 1];
  if (!target) return false;
  setActiveSection(target.id);
  return true;
}

function focusPane(pick: (sec: Section, ids: string[]) => string | null | undefined): boolean {
  const sec = get(activeSection);
  if (!sec || get(showLauncher)) return false;
  const id = pick(sec, leafIds(sec.layout));
  if (!id || id === sec.activeSessionId) return false;
  // con un panel maximizado, el foco lleva la vista al otro
  if (sec.maximizedSessionId) updateSection(sec.id, (s) => ({ ...s, maximizedSessionId: id }));
  focusSession(sec.id, id);
  return true;
}

export const cyclePane = (dir: 1 | -1): boolean =>
  focusPane((sec, ids) => ids[(ids.indexOf(sec.activeSessionId ?? '') + dir + ids.length) % ids.length]);

export const goToPane = (n: number): boolean => focusPane((_, ids) => ids[n - 1]);

export const focusNeighbor = (zone: Exclude<Zone, 'center'>): boolean =>
  focusPane((sec) => (sec.activeSessionId ? neighbor(sec.layout, sec.activeSessionId, zone) : null));

async function destroySession(sec: Section, session: Session): Promise<void> {
  await invoke('close_session', { id: session.id }).catch(() => {});
  disposeTerm(session.id);
  lastOutput.delete(session.id);
  pendingCommand.delete(session.id);
  workSpans.delete(session.id);
  atPrompt.delete(session.id);
  running.delete(session.id);
  clearAttention(session.id);
}

export async function closeSession(sectionId: string, sessionId: string): Promise<void> {
  const sec = get(sections).find((s) => s.id === sectionId);
  const session = sec?.sessions.find((s) => s.id === sessionId);
  if (!sec || !session) return;
  if (sec.sessions.length === 1) {
    await closeSection(sectionId);
    return;
  }
  await destroySession(sec, session);
  updateSection(sectionId, (s) => {
    const sessions = s.sessions.filter((x) => x.id !== sessionId);
    const layout = removeLeaf(s.layout, sessionId);
    const ids = leafIds(layout);
    return {
      ...s,
      sessions,
      layout,
      maximizedSessionId: s.maximizedSessionId === sessionId ? null : s.maximizedSessionId,
      activeSessionId: s.activeSessionId === sessionId ? ids.at(-1) ?? null : s.activeSessionId,
    };
  });
}

export async function closeSection(sectionId: string): Promise<void> {
  const sec = get(sections).find((s) => s.id === sectionId);
  if (!sec) return;
  for (const s of sec.sessions) await destroySession(sec, s);
  const list = get(sections);
  const idx = list.findIndex((s) => s.id === sectionId);
  sections.set(list.filter((s) => s.id !== sectionId));
  if (get(activeSectionId) === sectionId) {
    const rest = get(sections);
    const next = rest[Math.min(idx, rest.length - 1)];
    activeSectionId.set(next?.id ?? null);
    if (!next) {
      launcherModule.set(sec.moduleId);
      showLauncher.set(true);
    }
  }
}

export function handlePtyExit(payload: { sessionId: string }): void {
  updateSession(payload.sessionId, (s) => ({ ...s, exited: true }));
  pendingCommand.delete(payload.sessionId);
}

// ───────────────────────────── guardar y reabrir pestañas ─────────────────────────────

const WORKSPACE_KEY = 'tm.workspace';

/** Agente en marcha; también cuenta el que aún no ha arrancado porque el shell no está listo. */
function runningCli(session: Session): string | null {
  return cliOf(session, get(aiBySession), Date.now()) ?? (pendingCommand.has(session.id) ? session.agent : null);
}

function snapshot(sec: Section): SavedSpace {
  return {
    id: sec.id,
    shellId: sec.shellId,
    project: sec.project,
    moduleId: sec.moduleId,
    layout: sec.layout,
    activeSessionId: sec.activeSessionId,
    maximizedSessionId: sec.maximizedSessionId,
    panes: sec.sessions.map((s) => ({
      id: s.id,
      cwd: s.cwd,
      title: s.title,
      titled: s.titled,
      task: s.task,
      agent: runningCli(s),
      resume: s.resume,
    })),
  };
}

/** false hasta terminar de restaurar: guardar antes borraría lo que falta por abrir */
let saving = false;
let lastSaved = '';

export function saveWorkspace(): void {
  if (!saving) return;
  const json = JSON.stringify({ spaces: get(sections).map(snapshot), active: get(activeSectionId) });
  if (json === lastSaved) return;
  try {
    localStorage.setItem(WORKSPACE_KEY, json);
    lastSaved = json;
  } catch {
    /* storage lleno o deshabilitado */
  }
}

async function resumePane(pane: SavedPane, taken: Set<string>): Promise<string | null> {
  if (pane.agent === 'claude' && pane.resume) {
    const exists = await invoke<boolean>('claude_session_exists', { id: pane.resume }).catch(() => true);
    // abierto pero sin ningún mensaje: Claude Code no guarda esas conversaciones
    if (exists === false) return resumeCommand({ ...pane, resume: null, task: '', titled: false }, taken);
  }
  return resumeCommand(pane, taken);
}

/** Vuelve a abrir una pestaña guardada: mismos paneles y carpetas, y cada agente en su conversación. */
async function openSpace(space: SavedSpace, taken: Set<string>): Promise<Section> {
  const shell = resolveShell(space.shellId);
  if (!shell) throw new Error('no shell available');
  const ids = new Map<string, string>();
  const sessions: Session[] = [];
  try {
    for (const pane of space.panes) {
      const session = await spawn(shell.id, pane.cwd || get(cwdHome), {
        command: (await resumePane(pane, taken)) ?? undefined,
        agent: pane.agent,
        title: pane.agent ? pane.title : undefined,
        task: pane.agent ? pane.task : '',
        resume: pane.agent ? pane.resume : null,
      });
      ids.set(pane.id, session.id);
      sessions.push({ ...session, titled: Boolean(pane.agent) && pane.titled });
    }
  } catch (e) {
    for (const s of sessions) await invoke('close_session', { id: s.id }).catch(() => {});
    throw e;
  }
  return {
    id: space.id,
    shellId: shell.id,
    shellName: shell.name,
    project: space.project || basename(space.panes[0].cwd) || shell.name,
    sessions,
    layout: restoreLayout(space, ids),
    activeSessionId: ids.get(space.activeSessionId ?? '') ?? sessions[0].id,
    maximizedSessionId: ids.get(space.maximizedSessionId ?? '') ?? null,
    moduleId: get(modules).some((m) => m.id === space.moduleId) ? space.moduleId : null,
  };
}

/** Al arrancar: reabre lo que había al cerrar la app. Devuelve false si no había nada. */
export async function restoreWorkspace(): Promise<boolean> {
  const saved = parseWorkspace(loadJson<unknown>(WORKSPACE_KEY, null));
  // si solo se recargó la ventana, los shells de antes siguen vivos: no duplicarlos
  await invoke('close_all_sessions').catch(() => {});
  const taken = new Set<string>();
  for (const space of saved.spaces) {
    try {
      const section = await openSpace(space, taken);
      sections.update((v) => [...v, section]);
    } catch (e) {
      console.error('restore failed:', e);
      addArchived(space); // que no se pierda: se puede reintentar desde Archivados
    }
  }
  const list = get(sections);
  activeSectionId.set((list.find((s) => s.id === saved.active) ?? list[0])?.id ?? null);
  saving = true;
  saveWorkspace();
  sections.subscribe(saveWorkspace);
  activeSectionId.subscribe(saveWorkspace);
  return list.length > 0;
}

// ───────────────────────────── archivados ─────────────────────────────

function addArchived(space: SavedSpace, name = ''): void {
  const main = space.panes.find((p) => p.id === space.activeSessionId) ?? space.panes[0];
  const agent = main.agent ?? space.panes.find((p) => p.agent)?.agent ?? null;
  const project = basename(main.cwd) || space.project;
  archivedItems.update((items) =>
    [
      {
        id: space.id,
        title: main.title || name || (agent ? agentLabel(agent) : project),
        project,
        cwd: main.cwd,
        agent,
        closedAt: Date.now(),
        moduleId: space.moduleId,
        space,
      },
      ...items,
    ].slice(0, 500)
  );
}

/** Archiva la pestaña entera, o solo un panel: se cierra y queda guardado para reabrirlo. */
export async function archive(sectionId: string, sessionId?: string): Promise<void> {
  const sec = get(sections).find((s) => s.id === sectionId);
  if (!sec) return;
  const pane = sec.sessions.length > 1 ? sec.sessions.find((s) => s.id === sessionId) : undefined;
  if (pane) {
    const space = snapshot({
      ...sec,
      id: crypto.randomUUID(),
      sessions: [pane],
      layout: leaf(pane.id),
      activeSessionId: pane.id,
      maximizedSessionId: null,
    });
    addArchived(space, pane.command);
    await closeSession(sectionId, pane.id);
    return;
  }
  addArchived(snapshot(sec), sec.sessions.find((s) => s.id === sec.activeSessionId)?.command);
  await closeSection(sectionId);
}

export async function unarchive(item: ArchivedItem): Promise<void> {
  if (!get(archivedItems).includes(item)) return;
  deleteArchived(item);
  if (!item.space) {
    // archivado por una versión anterior: solo se sabe la carpeta
    await createSection({ cwd: item.cwd, moduleId: item.moduleId ?? null });
    return;
  }
  try {
    const section = await openSpace(item.space, new Set());
    sections.update((v) => [...v, section]);
    setActiveSection(section.id);
  } catch (e) {
    console.error('unarchive failed:', e);
    archivedItems.update((items) => [item, ...items]);
  }
}

export function deleteArchived(item: ArchivedItem): void {
  archivedItems.update((items) => items.filter((i) => i !== item));
}

// ───────────────────────────── actividad / uso ─────────────────────────────

/** Watcher de procesos: qué CLI corre en cada sesión y, si se sabe, en qué conversación. */
export function setAiStatus(cli: Record<string, string>, resume: Record<string, string> = {}): void {
  aiBySession.set(cli);
  for (const [id, conversation] of Object.entries(resume)) {
    const session = findSession(id)?.session;
    if (session && session.resume !== conversation) updateSession(id, (s) => ({ ...s, resume: conversation }));
  }
}

/** Cada chunk de salida del PTY: base del estado Working/Waiting. */
export function markActivity(sessionId: string): void {
  const at = Date.now();
  lastOutput.set(sessionId, at);
  workSpans.set(sessionId, extendSpan(workSpans.get(sessionId), at, IDLE_MS));
}

/** Sesión que el usuario está viendo ahora mismo (ninguna si la ventana no tiene el foco). */
function watchedSession(): string | null {
  if (!document.hasFocus() || get(showLauncher)) return null;
  return get(activeSession)?.id ?? null;
}

/** Al volver a la ventana, lo que está a la vista deja de estar pendiente. */
export function windowFocused(): void {
  const id = watchedSession();
  if (id) clearAttention(id);
}

/** El agente paró: marca la sesión y avisa, salvo que ya la estés mirando. */
function agentFinished(session: Session, cli: string): void {
  if (!isRealWork(workSpans.get(session.id)) || session.id === watchedSession()) return;
  attention.update((a) => ({ ...a, [session.id]: true }));
  if (!get(notifyEnabled)) return;
  const label = agentLabel(cli);
  const moduleId = findSession(session.id)?.sec.moduleId;
  const place = get(modules).find((m) => m.id === moduleId)?.name ?? basename(session.cwd);
  const body = [session.titled ? session.title : '', place].filter(Boolean).join(' · ');
  invoke('notify', { sessionId: session.id, title: say('{agent} finished', { agent: label }), body }).catch((e) =>
    console.warn('notify failed:', e)
  );
}

/** Clic en un aviso: lleva a su sesión, si sigue abierta. */
export function focusFromNotification(sessionId: string): void {
  const found = findSession(sessionId);
  if (found) focusSession(found.sec.id, sessionId);
}

let prevStatus = new Map<string, AgentStatus>();
let prevCli = new Map<string, string>();

/** Reloj de 1s: refresca estados, acumula uso local y marca "attention". */
export function tick(): void {
  const at = Date.now();
  now.set(at);
  saveWorkspace();
  const rows = get(agents);
  const today = dayKey(at);
  const working = rows.filter((r) => r.status === 'working');
  const started = rows.filter((r) => prevCli.get(r.session.id) !== r.cli);

  if (working.length || started.length) {
    usageLog.update((log) => {
      const next = { ...log };
      const bump = (cli: string, field: 'seconds' | 'sessions') => {
        const entry = next[cli] ?? { seconds: {}, sessions: {} };
        const bucket = { ...entry[field], [today]: (entry[field][today] ?? 0) + 1 };
        next[cli] = { ...entry, [field]: bucket };
      };
      working.forEach((r) => bump(r.cli, 'seconds'));
      started.forEach((r) => bump(r.cli, 'sessions'));
      return next;
    });
  }

  const nextStatus = new Map<string, AgentStatus>();
  for (const r of rows) {
    nextStatus.set(r.session.id, r.status);
    if (prevStatus.get(r.session.id) === 'working' && r.status !== 'working') agentFinished(r.session, r.cli);
  }
  // agentes de una sola pasada (`claude -p`): el proceso termina sin pasar por "waiting"
  for (const [id, status] of prevStatus) {
    if (status !== 'working' || nextStatus.has(id)) continue;
    const found = findSession(id);
    if (found) agentFinished(found.session, prevCli.get(id) ?? '');
  }
  prevStatus = nextStatus;
  prevCli = new Map(rows.map((r) => [r.session.id, r.cli]));
}

// ───────────────────────────── terminal ↔ stores ─────────────────────────────

export function toggleTools(): void {
  toolsOpen.update((v) => !v);
}

export function toggleSidebar(): void {
  sidebarOpen.update((v) => !v);
}

export function openLauncher(moduleId: string | null = get(activeSection)?.moduleId ?? null, dir = ''): void {
  launcherModule.set(moduleId);
  launcherDir.set(dir);
  showLauncher.set(true);
}

// ───────────────────────────── módulos de trabajo ─────────────────────────────

/** Crea un módulo (con la pestaña indicada dentro, si hay) y deja su nombre en edición. */
export function createModule(sectionId?: string): void {
  const sec = get(sections).find((s) => s.id === sectionId);
  const from = sec?.sessions.find((s) => s.id === sec.activeSessionId);
  const id = crypto.randomUUID();
  modules.update((list) => [
    ...list,
    { id, name: say('New module'), color: nextColor(list), cwd: from?.cwd || get(cwd), collapsed: false },
  ]);
  if (sec) assignModule(sec.id, id);
  sidebarOpen.set(true);
  editingModule.set(id);
}

export function updateModule(id: string, patch: Partial<Omit<WorkModule, 'id'>>): void {
  modules.update((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));
}

export function renameModule(id: string, name: string): void {
  modules.update((list) => list.map((m) => (m.id === id ? { ...m, name: cleanName(name, m.name) } : m)));
  editingModule.update((cur) => (cur === id ? null : cur));
}

/** Borra solo la clasificación: sus pestañas siguen abiertas. */
export function deleteModule(id: string): void {
  sections.update((list) => list.map((s) => (s.moduleId === id ? { ...s, moduleId: null } : s)));
  modules.update((list) => list.filter((m) => m.id !== id));
  launcherModule.update((cur) => (cur === id ? null : cur));
}

export function assignModule(sectionId: string, moduleId: string | null): void {
  updateSection(sectionId, (s) => ({ ...s, moduleId }));
}

export async function openTerminalIn(mod: WorkModule): Promise<void> {
  await newTerminal({ cwd: mod.cwd, moduleId: mod.id });
}

/**
 * Panel de archivos → terminal: inyecta cd en la sesión activa. Solo si el shell está libre:
 * con un agente o un programa en marcha, el texto le llegaría a él.
 */
export async function navigateTo(path: string): Promise<void> {
  if (get(showLauncher)) {
    launcherDir.set(path);
    return;
  }
  const sec = get(activeSection);
  const session = get(activeSession);
  if (!sec?.activeSessionId || !session || session.exited) return;
  if (running.has(session.id) || cliOf(session, get(aiBySession), Date.now())) return;
  setSessionCwd(sec.activeSessionId, path);
  const cmd = shellFamily(sec.shellId) === 'cmd' ? `cd /d "${path}"\r` : `cd "${path}"\r`;
  await invoke('write_session', { id: sec.activeSessionId, data: cmd }).catch(() => {});
}

/** Línea tecleada: detecta `cd` (fallback sin OSC 7) y titula la sesión con el primer prompt al agente. */
export function handleInputLine(sessionId: string, line: string): void {
  const found = findSession(sessionId);
  if (!found) return;
  const nextPath = resolveCdPath(found.session.cwd || get(cwdHome), line, get(cwdHome));
  if (nextPath) {
    setSessionCwd(sessionId, nextPath);
    return;
  }
  const cli = cliOf(found.session, get(aiBySession), Date.now());
  if (!cli || derivePromptTitle(line, '') === '') return;
  updateSession(sessionId, (s) => ({
    ...s,
    task: line.trim().slice(0, 120),
    ...(s.titled ? {} : { title: titleFromPrompt(line), titled: true }),
  }));
}
