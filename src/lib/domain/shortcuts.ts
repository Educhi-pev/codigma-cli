// Atajos configurables. Una combinación se escribe "ctrl+alt+shift+cmd+tecla", siempre en
// ese orden; `#` como tecla vale por cualquier dígito del 1 al 9 ("cmd+#" → ir a la pestaña N).

export type PresetId = 'codigma' | 'ghostty' | 'kitty';
export type ShortcutMode = PresetId | 'custom';

export const ACTIONS = [
  { id: 'newTerminal', label: 'New terminal tab', group: 'Tabs' },
  { id: 'newSession', label: 'New agent session', group: 'Tabs' },
  { id: 'closeTab', label: 'Close tab', group: 'Tabs' },
  { id: 'nextTab', label: 'Next tab', group: 'Tabs' },
  { id: 'prevTab', label: 'Previous tab', group: 'Tabs' },
  { id: 'goToTab', label: 'Go to tab 1–9', group: 'Tabs', digit: true },
  { id: 'splitRight', label: 'Split right', group: 'Panes' },
  { id: 'splitDown', label: 'Split down', group: 'Panes' },
  { id: 'closePane', label: 'Close pane', group: 'Panes' },
  { id: 'zoomPane', label: 'Maximize / restore pane', group: 'Panes' },
  { id: 'nextPane', label: 'Next pane', group: 'Panes' },
  { id: 'prevPane', label: 'Previous pane', group: 'Panes' },
  { id: 'paneLeft', label: 'Focus pane on the left', group: 'Panes' },
  { id: 'paneRight', label: 'Focus pane on the right', group: 'Panes' },
  { id: 'paneUp', label: 'Focus pane above', group: 'Panes' },
  { id: 'paneDown', label: 'Focus pane below', group: 'Panes' },
  { id: 'goToPane', label: 'Go to pane 1–9', group: 'Panes', digit: true },
  { id: 'toggleSidebar', label: 'Show / hide sidebar', group: 'View' },
  { id: 'toggleFiles', label: 'Show / hide files', group: 'View' },
  { id: 'openSettings', label: 'Settings', group: 'View' },
] as const;

export type ActionId = (typeof ACTIONS)[number]['id'];
export type Bindings = Partial<Record<ActionId, string[]>>;
export type ShortcutSettings = { mode: ShortcutMode; custom: Bindings | null };

const isDigitAction = (id: ActionId): boolean => ACTIONS.some((a) => a.id === id && 'digit' in a);

const PRESETS: Record<PresetId, { mac: Bindings; other: Bindings }> = {
  // Los de siempre de la app: en macOS valen tanto ⌘ como Ctrl
  codigma: {
    mac: {
      newTerminal: ['cmd+t', 'shift+cmd+t', 'ctrl+shift+t'],
      newSession: ['shift+cmd+n', 'ctrl+shift+n'],
      nextTab: ['ctrl+tab'],
      prevTab: ['ctrl+shift+tab'],
      goToTab: ['cmd+#'],
      splitRight: ['shift+cmd+d', 'ctrl+shift+d'],
      splitDown: ['shift+cmd+e', 'ctrl+shift+e'],
      closePane: ['shift+cmd+w', 'ctrl+shift+w'],
      zoomPane: ['shift+cmd+enter'],
      paneLeft: ['alt+cmd+left'],
      paneRight: ['alt+cmd+right'],
      paneUp: ['alt+cmd+up'],
      paneDown: ['alt+cmd+down'],
      toggleSidebar: ['shift+cmd+s', 'ctrl+shift+s'],
      toggleFiles: ['cmd+b', 'ctrl+b'],
      openSettings: ['cmd+,'],
    },
    other: {
      newTerminal: ['ctrl+shift+t'],
      newSession: ['ctrl+shift+n'],
      nextTab: ['ctrl+tab'],
      prevTab: ['ctrl+shift+tab'],
      splitRight: ['ctrl+shift+d'],
      splitDown: ['ctrl+shift+e'],
      closePane: ['ctrl+shift+w'],
      zoomPane: ['ctrl+shift+enter'],
      paneLeft: ['ctrl+alt+left'],
      paneRight: ['ctrl+alt+right'],
      paneUp: ['ctrl+alt+up'],
      paneDown: ['ctrl+alt+down'],
      toggleSidebar: ['ctrl+shift+s'],
      toggleFiles: ['ctrl+b'],
      openSettings: ['ctrl+,'],
    },
  },
  // Keybinds.init en ghostty/src/config/Config.zig. No hay Ghostty para Windows: usa los de Linux
  ghostty: {
    mac: {
      newTerminal: ['cmd+t'],
      newSession: ['cmd+n'],
      closeTab: ['alt+cmd+w'],
      nextTab: ['shift+cmd+]', 'ctrl+tab'],
      prevTab: ['shift+cmd+[', 'ctrl+shift+tab'],
      goToTab: ['cmd+#'],
      splitRight: ['cmd+d'],
      splitDown: ['shift+cmd+d'],
      closePane: ['cmd+w'],
      zoomPane: ['shift+cmd+enter'],
      nextPane: ['cmd+]'],
      prevPane: ['cmd+['],
      paneLeft: ['alt+cmd+left'],
      paneRight: ['alt+cmd+right'],
      paneUp: ['alt+cmd+up'],
      paneDown: ['alt+cmd+down'],
      toggleSidebar: ['shift+cmd+s'],
      toggleFiles: ['cmd+b'],
      openSettings: ['cmd+,'],
    },
    other: {
      newTerminal: ['ctrl+shift+t'],
      newSession: ['ctrl+shift+n'],
      closeTab: ['ctrl+shift+w'],
      nextTab: ['ctrl+tab', 'ctrl+shift+right', 'ctrl+pagedown'],
      prevTab: ['ctrl+shift+tab', 'ctrl+shift+left', 'ctrl+pageup'],
      goToTab: ['alt+#'],
      splitRight: ['ctrl+shift+o'],
      splitDown: ['ctrl+shift+e'],
      zoomPane: ['ctrl+shift+enter'],
      nextPane: ['ctrl+cmd+]'],
      prevPane: ['ctrl+cmd+['],
      paneLeft: ['ctrl+alt+left'],
      paneRight: ['ctrl+alt+right'],
      paneUp: ['ctrl+alt+up'],
      paneDown: ['ctrl+alt+down'],
      toggleSidebar: ['ctrl+shift+s'],
      toggleFiles: ['ctrl+shift+b'],
      openSettings: ['ctrl+,'],
    },
  },
  // kitty/options/definition.py. Lo que Kitty llama "window" aquí es un panel
  kitty: {
    mac: {
      newTerminal: ['cmd+t', 'ctrl+shift+t'],
      newSession: ['cmd+n', 'ctrl+shift+n'],
      closeTab: ['cmd+w', 'ctrl+shift+q'],
      nextTab: ['shift+cmd+]', 'ctrl+shift+right', 'ctrl+tab'],
      prevTab: ['shift+cmd+[', 'ctrl+shift+left', 'ctrl+shift+tab'],
      splitRight: ['cmd+enter', 'ctrl+shift+enter'],
      splitDown: ['ctrl+shift+e'],
      closePane: ['shift+cmd+d', 'ctrl+shift+w'],
      zoomPane: ['ctrl+shift+l'],
      nextPane: ['ctrl+shift+]'],
      prevPane: ['ctrl+shift+['],
      goToPane: ['cmd+#', 'ctrl+shift+#'],
      toggleSidebar: ['shift+cmd+s'],
      toggleFiles: ['cmd+b'],
      openSettings: ['cmd+,'],
    },
    other: {
      newTerminal: ['ctrl+shift+t'],
      newSession: ['ctrl+shift+n'],
      closeTab: ['ctrl+shift+q'],
      nextTab: ['ctrl+shift+right', 'ctrl+tab'],
      prevTab: ['ctrl+shift+left', 'ctrl+shift+tab'],
      splitRight: ['ctrl+shift+enter'],
      splitDown: ['ctrl+shift+e'],
      closePane: ['ctrl+shift+w'],
      zoomPane: ['ctrl+shift+l'],
      nextPane: ['ctrl+shift+]'],
      prevPane: ['ctrl+shift+['],
      goToPane: ['ctrl+shift+#'],
      toggleSidebar: ['ctrl+shift+s'],
      toggleFiles: ['ctrl+shift+b'],
      openSettings: ['ctrl+shift+f2'],
    },
  },
};

export function presetBindings(id: PresetId, mac: boolean): Bindings {
  return PRESETS[id][mac ? 'mac' : 'other'];
}

/** Atajos en vigor; una configuración guardada que no se entienda vuelve a los de siempre. */
export function activeBindings(s: ShortcutSettings, mac: boolean): Bindings {
  if (s.mode === 'custom' && s.custom) return s.custom;
  return presetBindings(s.mode in PRESETS ? (s.mode as PresetId) : 'codigma', mac);
}

type KeyInfo = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>;

const NAMED: Record<string, string> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ' ': 'space',
};

const PUNCTUATION: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Minus: '-',
  Equal: '=',
};

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'Dead', 'Process']);

/**
 * Nombres posibles de la tecla, del más al menos fiable: lo que escribe y su posición física.
 * La posición hace falta porque Shift o Alt cambian el carácter ("[" → "{", "d" → "∂") y
 * porque en un teclado español "[" ni siquiera tiene tecla propia.
 */
function keyNames(e: KeyInfo): string[] {
  const digit = /^Digit([0-9])$/.exec(e.code)?.[1];
  if (digit) return [digit];
  const names: string[] = [];
  if (e.key.length === 1 && e.key > ' ' && e.key <= '~') names.push(e.key.toLowerCase());
  else if (e.key.length > 1 && !MODIFIER_KEYS.has(e.key)) return [NAMED[e.key] ?? e.key.toLowerCase()];
  else if (e.key === ' ') return ['space'];
  const letter = /^Key([A-Z])$/.exec(e.code)?.[1];
  const physical = letter?.toLowerCase() ?? PUNCTUATION[e.code];
  // si la tecla ya escribe una letra, manda la letra (Dvorak, AZERTY)
  if (physical && !/^[a-z]$/.test(names[0] ?? '') && !names.includes(physical)) names.push(physical);
  return names;
}

function modifiers(e: KeyInfo): string {
  return [e.ctrlKey && 'ctrl+', e.altKey && 'alt+', e.shiftKey && 'shift+', e.metaKey && 'cmd+'].filter(Boolean).join('');
}

/** Combinaciones que puede significar esta pulsación, por orden de preferencia. */
export function eventCombos(e: KeyInfo): string[] {
  const mods = modifiers(e);
  return keyNames(e).map((k) => mods + k);
}

export function matchShortcut(e: KeyInfo, bindings: Bindings): { action: ActionId; digit: number } | null {
  for (const combo of eventCombos(e)) {
    const digit = Number(/(?:^|\+)([1-9])$/.exec(combo)?.[1] ?? 0);
    const wildcard = digit ? combo.slice(0, -1) + '#' : null;
    for (const { id } of ACTIONS) {
      const keys = bindings[id];
      if (keys?.includes(combo)) return { action: id, digit };
      if (wildcard && keys?.includes(wildcard)) return { action: id, digit };
    }
  }
  return null;
}

export type Recorded = { combo: string } | { error: string; keys?: string } | null;

/** Lee una pulsación al grabar un atajo. `null`: todavía solo hay modificadores. */
export function recordCombo(e: KeyInfo, action: ActionId, mac: boolean): Recorded {
  // con Shift o Alt un signo cambia de carácter: se guarda su tecla física, como en los presets
  const names = keyNames(e);
  const key = e.shiftKey || e.altKey ? names.at(-1) : names[0];
  if (!key) return null;
  if (isDigitAction(action)) {
    if (!/^[1-9]$/.test(key)) return { error: 'Press a modifier and any number from 1 to 9' };
    if (!e.ctrlKey && !e.altKey && !e.metaKey) return { error: 'Add Ctrl, Alt or ⌘' };
    return { combo: modifiers(e) + '#' };
  }
  const combo = modifiers(e) + key;
  if (!e.ctrlKey && !e.altKey && !e.metaKey && !/^f\d+$/.test(key)) {
    return { error: mac ? 'Add ⌘, ⌃ or ⌥' : 'Add Ctrl or Alt' };
  }
  const reserved = mac
    ? ['cmd+c', 'cmd+v', 'cmd+x', 'cmd+a', 'cmd+z', 'cmd+q', 'cmd+h', 'ctrl+c']
    : ['ctrl+c', 'ctrl+v', 'alt+f4'];
  if (reserved.includes(combo)) return { error: '{keys} is reserved', keys: formatCombo(combo, mac) };
  return { combo };
}

/** Asigna una combinación; si la tenía otra acción, se la quita y dice cuál era. */
export function assign(bindings: Bindings, action: ActionId, combo: string | null): { bindings: Bindings; stolen: ActionId | null } {
  const next: Bindings = {};
  let stolen: ActionId | null = null;
  for (const { id } of ACTIONS) {
    if (id === action) {
      next[id] = combo ? [combo] : [];
      continue;
    }
    const keys = bindings[id] ?? [];
    next[id] = keys.filter((k) => !combo || !overlaps(k, combo));
    if (next[id]!.length < keys.length) stolen = id;
  }
  return { bindings: next, stolen };
}

function overlaps(a: string, b: string): boolean {
  if (a === b) return true;
  const digits = (s: string) => s.replace(/(^|\+)[1-9]$/, '$1#');
  return (a.endsWith('#') || b.endsWith('#')) && digits(a) === digits(b);
}

const SYMBOLS: Record<string, string> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  enter: '↵',
  tab: 'Tab',
  pageup: 'PgUp',
  pagedown: 'PgDn',
  '#': '1–9',
};

export function formatCombo(combo: string, mac: boolean): string {
  const at = combo.lastIndexOf('+', combo.length - 2);
  const key = combo.slice(at + 1);
  const mods = at < 0 ? [] : combo.slice(0, at).split('+');
  const name = SYMBOLS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
  if (mac) return mods.map((m) => ({ ctrl: '⌃', alt: '⌥', shift: '⇧', cmd: '⌘' })[m] ?? m).join('') + name;
  return [...mods.map((m) => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', cmd: 'Super' })[m] ?? m), name].join('+');
}
