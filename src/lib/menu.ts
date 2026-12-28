import { writable } from 'svelte/store';
import type { ArchivedItem } from './stores.js';

export type MenuTarget =
  /** pestaña; con `sessionId`, uno de sus paneles */
  | { kind: 'section'; sectionId: string; sessionId?: string }
  | { kind: 'module'; moduleId: string }
  | { kind: 'archived'; item: ArchivedItem };

/** Menú contextual (clic derecho en pestañas, paneles, agentes, módulos y archivados). */
export const contextMenu = writable<{ x: number; y: number; target: MenuTarget } | null>(null);

/** Lista de archivados abierta en el sidebar. */
export const archivedOpen = writable(false);

export function openMenu(e: MouseEvent, target: MenuTarget): void {
  e.preventDefault();
  e.stopPropagation();
  contextMenu.set({ x: e.clientX, y: e.clientY, target });
}
