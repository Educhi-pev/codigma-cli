import { get, writable } from 'svelte/store';

type Option = { id: string; name: string };
type Request = { options: Option[]; preferred: string; resolve: (id: string | null) => void };

/** Selector de shell abierto (Windows: CMD, PowerShell…), o null. */
export const shellPicker = writable<Request | null>(null);

const KEY = 'tm.lastShell';

export const lastShell = (): string | undefined => localStorage.getItem(KEY) ?? undefined;

/** Pregunta qué shell abrir. Devuelve null si se cancela. */
export function pickShell(options: Option[], preferred = lastShell() ?? options[0].id): Promise<string | null> {
  answerShell(null);
  return new Promise((resolve) => shellPicker.set({ options, preferred, resolve }));
}

export function answerShell(id: string | null): void {
  const req = get(shellPicker);
  if (!req) return;
  shellPicker.set(null);
  if (id) localStorage.setItem(KEY, id);
  req.resolve(id);
}
