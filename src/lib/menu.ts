import { writable } from 'svelte/store';

export type MenuTarget = { kind: 'section'; sectionId: string } | { kind: 'module'; moduleId: string };

/** Menú contextual de módulos (clic derecho en pestañas, agentes y módulos). */
export const moduleMenu = writable<{ x: number; y: number; target: MenuTarget } | null>(null);

export function openModuleMenu(e: MouseEvent, target: MenuTarget): void {
  e.preventDefault();
  e.stopPropagation();
  moduleMenu.set({ x: e.clientX, y: e.clientY, target });
}
