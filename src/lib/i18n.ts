import { derived, get } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';
import { persisted } from './persisted.ts';
import { backendError, detectLang, translate, type Lang, type Vars } from './domain/i18n.ts';

const system = typeof navigator === 'undefined' ? [] : navigator.languages;

/** Idioma de la interfaz: el del sistema hasta que se elige otro en Ajustes. */
export const language = persisted<Lang>('tm.language', detectLang(system));

/** Traductor para componentes: `$tr('Close')` se actualiza al cambiar de idioma. */
export const tr = derived(language, ($lang) => (text: string, vars?: Vars) => translate($lang, text, vars));

/** Lo mismo fuera de los componentes. */
export const say = (text: string, vars?: Vars): string => get(tr)(text, vars);

export function sayError(e: unknown): string {
  const { text, vars } = backendError(String(e));
  return say(text, vars);
}

language.subscribe((lang) => {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  // barra de menús de macOS
  Promise.resolve()
    .then(() => invoke('set_menu_language', { lang }))
    .catch(() => {});
});
