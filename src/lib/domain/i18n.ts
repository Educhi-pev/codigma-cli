// Textos de la interfaz. La clave es el propio texto en inglés: así el código se lee solo
// y, si faltara una traducción, se vería el inglés. domain.test.ts comprueba que no falte.

export const LANGUAGES = [
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'English' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['id'];
export type Vars = Record<string, string | number>;

export const ES: Record<string, string> = {
  // sidebar
  'Hide sidebar': 'Ocultar barra lateral',
  'Show sidebar': 'Mostrar barra lateral',
  'Sidebar width': 'Ancho de la barra lateral',
  Settings: 'Ajustes',
  Notifications: 'Notificaciones',
  'Notify when an agent finishes: on': 'Avisar cuando un agente termine: activado',
  'Notify when an agent finishes: off': 'Avisar cuando un agente termine: desactivado',
  'New session': 'Nueva sesión',
  'New work module': 'Nuevo módulo de trabajo',
  'Search agents': 'Buscar agentes',
  Clear: 'Borrar',
  All: 'Todos',
  Waiting: 'En espera',
  Working: 'Activo',
  Exited: 'Terminado',
  Running: 'En marcha',
  'No agents running': 'No hay agentes en marcha',
  'Start Claude Code, Codex, Gemini… in any tab': 'Abre Claude Code, Codex, Gemini… en cualquier pestaña',
  'No matches': 'Sin coincidencias',
  'Finished — waiting for you': 'Terminó: te está esperando',
  'Move to module or archive': 'Mover a un módulo o archivar',
  'Close session': 'Cerrar sesión',
  'Close terminal': 'Cerrar terminal',
  'Module name': 'Nombre del módulo',
  'New agent here': 'Nuevo agente aquí',
  'New terminal here': 'Nueva terminal aquí',
  'Rename, color, delete': 'Renombrar, color, eliminar',
  'Module options': 'Opciones del módulo',
  'Move agents here with their layers button, or right-click a tab':
    'Trae agentes con su botón de capas, o con clic derecho en una pestaña',
  'Start an agent': 'Abrir un agente',
  'Start {name}': 'Abrir {name}',
  Archived: 'Archivados',
  'Close archived': 'Cerrar archivados',
  'Right-click a tab or an agent to move it here': 'Clic derecho en una pestaña o un agente para traerlo aquí',
  '{n} panes': '{n} paneles',
  '{time} ago': 'hace {time}',
  Agent: 'Agente',
  'New module': 'Nuevo módulo',
  '{agent} finished': '{agent} terminó',

  // pestañas, paneles y ventana
  'Close space': 'Cerrar pestaña',
  'New space': 'Nueva pestaña',
  'New terminal': 'Nueva terminal',
  'Split right': 'Dividir a la derecha',
  'Split down': 'Dividir abajo',
  Files: 'Archivos',
  Maximize: 'Maximizar',
  Restore: 'Restaurar',
  Minimize: 'Minimizar',
  Close: 'Cerrar',
  'Close pane': 'Cerrar panel',
  'Drag to resize · double-click to reset': 'Arrastra para ajustar · doble clic para restablecer',
  'Window controls': 'Controles de la ventana',
  'process exited': 'proceso terminado',
  'Open terminal with': 'Abrir terminal con',
  Cancel: 'Cancelar',
  'No shell was found on this system.': 'No se encontró ningún shell en este equipo.',
  'Startup error: {error}': 'Error al iniciar: {error}',

  // menú contextual
  'Close menu': 'Cerrar menú',
  'Move to module': 'Mover a módulo',
  'Remove from module': 'Sacar del módulo',
  'Move to archived': 'Mover a archivados',
  'Move pane to archived': 'Mover panel a archivados',
  'Closes it and keeps it in Archived': 'Lo cierra y lo guarda en Archivados',
  'Remove from archived': 'Sacar de archivados',
  'Delete permanently': 'Eliminar definitivamente',
  Rename: 'Renombrar',
  'Color {color}': 'Color {color}',
  'Delete module': 'Eliminar módulo',
  'Its tabs stay open': 'Sus pestañas siguen abiertas',

  // launcher
  'Opens in this module': 'Se abre en este módulo',
  'Open terminal': 'Abrir terminal',
  'Paste a folder path…': 'Pega la ruta de una carpeta…',
  'What should we build?': '¿Qué construimos?',
  'What should we build in {project}?': '¿Qué construimos en {project}?',
  Remove: 'Quitar',
  'Could not paste: {error}': 'No se pudo pegar: {error}',
  'Switch agent (Tab)': 'Cambiar de agente (Tab)',
  'Default model': 'Modelo por defecto',
  'Custom model id…': 'Id de otro modelo…',
  'Ask first': 'Preguntar antes',
  'Auto-edit': 'Editar sin preguntar',
  'Full access': 'Acceso total',
  'Start (Enter) · New line (Shift+Enter)': 'Empezar (Enter) · Línea nueva (Shift+Enter)',
  "{name} is not in your PATH — the command will fail until it's installed.":
    '{name} no está en tu PATH: el comando fallará hasta que lo instales.',

  // uso
  Installed: 'Instalado',
  'Not installed': 'No instalado',
  'tokens this week': 'tokens esta semana',
  '{n} today': '{n} hoy',
  '+ {n} from cache': '+ {n} de caché',
  '{n}% left': 'queda {n} %',
  Week: 'Semana',
  reset: 'reiniciado',
  'resets in {time}': 'se reinicia en {time}',
  'Remaining limit not reported by this CLI': 'Esta CLI no informa del límite restante',
  'agent time this week': 'de agente esta semana',
  '1 session': '1 sesión',
  '{n} sessions': '{n} sesiones',
  'Could not read token usage': 'No se pudo leer el uso de tokens',
  'This CLI does not record tokens locally': 'Esta CLI no guarda los tokens en este equipo',
  '{n} running now': '{n} en marcha',
  '{time} of agent time': '{time} de agente',
  'This device only': 'Solo este equipo',

  // editor y vista de documentos
  Editor: 'Editor',
  'Editor width': 'Ancho del editor',
  Unsaved: 'Sin guardar',
  'Close {name}': 'Cerrar {name}',
  'File display mode': 'Forma de ver el archivo',
  'See how it looks': 'Ver cómo queda',
  'See and edit the code': 'Ver y escribir el código',
  Preview: 'Vista',
  Code: 'Código',
  Save: 'Guardar',
  'Restore size': 'Restaurar tamaño',
  'Expand editor': 'Ampliar editor',
  'Close editor': 'Cerrar editor',
  'Save changes to {names}?': '¿Guardar los cambios de {names}?',
  Discard: 'Descartar',
  'Another program changed this file while you were editing it.': 'Otro programa cambió este archivo mientras lo editabas.',
  'Use the one on disk': 'Usar la del disco',
  'Save mine': 'Guardar la mía',
  'This file no longer exists on disk.': 'Este archivo ya no existe en el disco.',
  'Create it again': 'Volver a crearlo',
  'Could not open the preview: {error}': 'No se pudo abrir la vista: {error}',
  'Loading…': 'Cargando…',
  'Open with another program': 'Abrir con otro programa',
  'Document preview': 'Vista del documento',
  'Could not load the image: {name}': 'No se pudo cargar la imagen: {name}',
  'Could not save: {error}': 'No se pudo guardar: {error}',
  'Could not reload: {error}': 'No se pudo recargar: {error}',

  // explorador
  'Explorer width': 'Ancho del explorador',
  Explorer: 'Explorador',
  'Close explorer': 'Cerrar explorador',
  'Search files…': 'Buscar archivos…',
  'Results in': 'Resultados en',
  'No results for “{query}”': 'Sin resultados para “{query}”',
  'Go up one level': 'Subir un nivel',
  Path: 'Ruta',
  'Parent folders': 'Carpetas superiores',
  'Empty folder': 'Carpeta vacía',
  'Terminal in {path}': 'Terminal en {path}',
  'no active session': 'sin sesión activa',

  // ajustes
  Language: 'Idioma',
  'Keyboard shortcuts': 'Atajos de teclado',
  Custom: 'Personalizado',
  'Press the new shortcut, or Esc to cancel': 'Pulsa el nuevo atajo, o Esc para cancelar',
  'Click a shortcut to change it': 'Haz clic en un atajo para cambiarlo',
  'Choose Custom to set your own': 'Elige Personalizado para poner los tuyos',
  'Remove shortcut': 'Quitar atajo',
  'Remove shortcut: {name}': 'Quitar atajo: {name}',
  'Change shortcut: {name}': 'Cambiar atajo: {name}',
  'Press keys…': 'Pulsa las teclas…',
  Set: 'Asignar',
  '{keys} was removed from “{name}”': '{keys} ya no está en “{name}”',
  'Press a modifier and any number from 1 to 9': 'Pulsa un modificador y un número del 1 al 9',
  'Add Ctrl, Alt or ⌘': 'Añade Ctrl, Alt o ⌘',
  'Add ⌘, ⌃ or ⌥': 'Añade ⌘, ⌃ o ⌥',
  'Add Ctrl or Alt': 'Añade Ctrl o Alt',
  '{keys} is reserved': '{keys} está reservado',
  Tabs: 'Pestañas',
  Panes: 'Paneles',
  View: 'Vista',
  'New terminal tab': 'Nueva pestaña con terminal',
  'New agent session': 'Nueva sesión de agente',
  'Close tab': 'Cerrar pestaña',
  'Next tab': 'Pestaña siguiente',
  'Previous tab': 'Pestaña anterior',
  'Go to tab 1–9': 'Ir a la pestaña 1–9',
  'Maximize / restore pane': 'Maximizar / restaurar panel',
  'Next pane': 'Panel siguiente',
  'Previous pane': 'Panel anterior',
  'Focus pane on the left': 'Ir al panel de la izquierda',
  'Focus pane on the right': 'Ir al panel de la derecha',
  'Focus pane above': 'Ir al panel de arriba',
  'Focus pane below': 'Ir al panel de abajo',
  'Go to pane 1–9': 'Ir al panel 1–9',
  'Show / hide sidebar': 'Mostrar / ocultar barra lateral',
  'Show / hide files': 'Mostrar / ocultar archivos',
};

/** Errores que escribe el backend, siempre en español. */
const BACKEND_ES: Record<string, string> = {
  'Not a file': 'No es un archivo',
  'Too large to open here (maximum {n} MB)': 'Es demasiado grande para abrirlo aquí (máximo {n} MB)',
  'Not UTF-8 text: editing it here could damage it': 'No es texto UTF-8: editarlo aquí podría dañarlo',
  '{path} does not exist': '{path} no existe',
};
Object.assign(ES, BACKEND_ES);

/** Buscador del editor (CodeMirror ya trae el inglés). */
export const EDITOR_ES: Record<string, string> = {
  Find: 'Buscar',
  Replace: 'Reemplazar',
  next: 'siguiente',
  previous: 'anterior',
  all: 'todos',
  'match case': 'mayúsculas',
  'by word': 'palabra completa',
  regexp: 'regexp',
  replace: 'reemplazar',
  'replace all': 'reemplazar todo',
  close: 'cerrar',
  'current match': 'coincidencia actual',
  'on line': 'en la línea',
  'replaced $ matches': '$ coincidencias reemplazadas',
  'replaced match on line $': 'coincidencia reemplazada en la línea $',
  'Go to line': 'Ir a la línea',
  go: 'ir',
};

export function translate(lang: Lang, text: string, vars: Vars = {}): string {
  const found = lang === 'es' && Object.hasOwn(ES, text) ? ES[text] : text;
  return found.replace(/\{(\w+)\}/g, (all, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : all));
}

/** Primer idioma del sistema que esté disponible; si no hay ninguno, inglés. */
export function detectLang(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const id = tag.toLowerCase().split('-')[0];
    const hit = LANGUAGES.find((l) => l.id === id);
    if (hit) return hit.id;
  }
  return 'en';
}

/** Reconoce un error del backend para poder traducirlo; los del sistema se dejan igual. */
export function backendError(raw: string): { text: string; vars: Vars } {
  for (const [text, es] of Object.entries(BACKEND_ES)) {
    const names = [...es.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const pattern = es
      .split(/\{\w+\}/)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('(.+)');
    const hit = new RegExp(`^${pattern}$`).exec(raw);
    if (hit) return { text, vars: Object.fromEntries(names.map((n, i) => [n, hit[i + 1]])) };
  }
  return { text: raw, vars: {} };
}
