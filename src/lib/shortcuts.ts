import { derived, writable } from 'svelte/store';
import { persisted } from './persisted.ts';
import {
  ACTIONS,
  activeBindings,
  formatCombo,
  type ActionId,
  type ShortcutMode,
  type ShortcutSettings,
} from './domain/shortcuts.ts';

export const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent);

export const shortcutSettings = persisted<ShortcutSettings>('tm.shortcuts', { mode: 'codigma', custom: null });
export const settingsOpen = writable(false);

export const bindings = derived(shortcutSettings, ($s) => activeBindings($s, IS_MAC));

/** Primer atajo de cada acción, listo para mostrar (vacío si no tiene). */
export const hints = derived(bindings, ($b) => {
  const out = {} as Record<ActionId, string>;
  for (const { id } of ACTIONS) out[id] = $b[id]?.[0] ? formatCombo($b[id]![0], IS_MAC) : '';
  return out;
});

/** Texto de un tooltip con su atajo, si lo tiene. */
export const withHint = (label: string, hint: string): string => (hint ? `${label} (${hint})` : label);

/** Custom parte de los atajos que estaban en uso la primera vez que se elige. */
export function setShortcutMode(mode: ShortcutMode): void {
  shortcutSettings.update((s) => ({
    mode,
    custom: mode === 'custom' && !s.custom ? { ...activeBindings(s, IS_MAC) } : s.custom,
  }));
}
