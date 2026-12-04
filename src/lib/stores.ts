import { writable, get } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';

export type Shell = { id: string; name: string; short: string; path: string; args: string[] };
export type Session = { id: string; title: string; exited: boolean };
export type Section = {
  id: string;
  shellId: string;
  shellName: string;
  shellShort: string;
  sessions: Session[];
  activeSessionId: string | null;
  counter: number;
};

export const shells = writable<Shell[]>([]);
export const sections = writable<Section[]>([]);
export const activeSectionId = writable<string | null>(null);
export const toolsOpen = writable(false);
export const cwd = writable<string>('');
/** sessionId → id de la CLI de AI detectada en esa sesión (claude, codex, ...) */
export const aiBySession = writable<Record<string, string>>({});

export async function initShells(): Promise<Shell[]> {
  const list = await invoke<Shell[]>('list_shells');
  shells.set(list);
  return list;
}

async function spawnSession(shellId: string): Promise<string> {
  return await invoke<string>('create_session', { shell: shellId, cols: 100, rows: 30 });
}

export async function createSection(shellId?: string): Promise<void> {
  const list = get(shells);
  const shell = list.find((s) => s.id === shellId) ?? list[0];
  if (!shell) return;
  try {
    const id = await spawnSession(shell.id);
    const section: Section = {
      id: crypto.randomUUID(),
      shellId: shell.id,
      shellName: shell.name,
      shellShort: shell.short,
      sessions: [{ id, title: '1', exited: false }],
      activeSessionId: id,
      counter: 1,
    };
    sections.update((v) => [...v, section]);
    activeSectionId.set(section.id);
    // estado inicial del panel: home del usuario
    if (!get(cwd)) {
      const home = await invoke<string>('get_home').catch(() => '');
      if (home) cwd.set(home);
    }
  } catch (e) {
    console.error('create_section failed:', e);
  }
}

export async function addSession(sectionId: string): Promise<void> {
  const sec = get(sections).find((s) => s.id === sectionId);
  if (!sec) return;
  try {
    const id = await spawnSession(sec.shellId);
    const next = sec.counter + 1;
    sections.update((v) =>
      v.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              counter: next,
              sessions: [...s.sessions, { id, title: String(next), exited: false }],
              activeSessionId: id,
            }
          : s
      )
    );
  } catch (e) {
    console.error('add_session failed:', e);
  }
}

export function setActiveSection(id: string): void {
  activeSectionId.set(id);
}

export function setActiveSession(sectionId: string, sessionId: string): void {
  sections.update((v) =>
    v.map((s) => (s.id === sectionId ? { ...s, activeSessionId: sessionId } : s))
  );
}

export function cycleSection(dir: 1 | -1): void {
  const list = get(sections);
  if (list.length < 2) return;
  const idx = list.findIndex((s) => s.id === get(activeSectionId));
  const next = list[(idx + dir + list.length) % list.length];
  if (next) activeSectionId.set(next.id);
}

async function destroySession(sessionId: string): Promise<void> {
  await invoke('close_session', { id: sessionId }).catch(() => {});
}

export async function closeSession(sectionId: string, sessionId: string): Promise<void> {
  await destroySession(sessionId);
  const sec = get(sections).find((s) => s.id === sectionId);
  if (!sec) return;
  const remaining = sec.sessions.filter((s) => s.id !== sessionId);
  if (remaining.length === 0) {
    await closeSection(sectionId);
    return;
  }
  sections.update((v) =>
    v.map((s) => {
      if (s.id !== sectionId) return s;
      return {
        ...s,
        sessions: remaining,
        activeSessionId:
          s.activeSessionId === sessionId ? remaining[remaining.length - 1].id : s.activeSessionId,
      };
    })
  );
}

export async function closeSection(sectionId: string): Promise<void> {
  const sec = get(sections).find((s) => s.id === sectionId);
  if (!sec) return;
  for (const s of sec.sessions) await destroySession(s.id);
  sections.update((v) => v.filter((s) => s.id !== sectionId));
  if (get(activeSectionId) === sectionId) {
    const list = get(sections);
    activeSectionId.set(list.length ? list[0].id : null);
  }
}

export function handlePtyExit(payload: { sessionId: string }): void {
  sections.update((v) =>
    v.map((sec) => ({
      ...sec,
      sessions: sec.sessions.map((s) =>
        s.id === payload.sessionId ? { ...s, exited: true } : s
      ),
    }))
  );
}

export function toggleTools(): void {
  toolsOpen.update((v) => !v);
}

/** Panel → Terminal: inyecta cd en la sesión activa de la sección. */
export async function navigateTo(path: string): Promise<void> {
  cwd.set(path);
  const secId = get(activeSectionId);
  const sec = get(sections).find((s) => s.id === secId);
  if (!sec?.activeSessionId) return;
  const isCmd = sec.shellId === 'cmd';
  const cmd = isCmd ? `cd /d "${path}"\r` : `cd "${path}"\r`;
  await invoke('write_session', { id: sec.activeSessionId, data: cmd }).catch(() => {});
}

/** Terminal → Panel: recibe la línea completa tecleada por el usuario (sin \r). */
export function trackCdFromInput(line: string): void {
  const m = line.match(/^cd\s*(.*)$/i);
  if (!m) return;
  const arg = (m[1] ?? '').replace(/^["']|["']$/g, '');
  if (!arg) return; // "cd" solo muestra ubicación: no cambia nada
  const cur = get(cwd);
  let next: string;
  const winAbs = /^[a-zA-Z]:[\\/]/.test(arg);
  const unixAbs = arg.startsWith('/');
  if (winAbs || unixAbs) {
    next = arg.replace(/\//g, winAbs ? '\\' : '/');
  } else if (arg === '~' || arg.startsWith('~/') || arg.startsWith('~\\')) {
    const home = get(cwdHome);
    if (!home) return;
    next = home + (arg.length > 1 ? arg.slice(1).replace(/\//g, '\\') : '');
  } else if (arg === '.') {
    return;
  } else if (arg === '..') {
    next = cur.replace(/[\\/][^\\/]+$/, '') || cur;
  } else {
    const sep = cur.includes('\\') ? '\\' : '/';
    next = (cur.endsWith('\\') || cur.endsWith('/') ? cur : cur + sep) + arg.replace(/\//g, sep);
  }
  cwd.set(next);
}

// home cacheado para resolver "~"
export const cwdHome = writable<string>('');
export async function loadHome(): Promise<void> {
  const home = await invoke<string>('get_home').catch(() => '');
  if (home) {
    cwdHome.set(home);
    if (!get(cwd)) cwd.set(home);
  }
}
