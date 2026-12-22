import { quoteArg, type ShellFamily } from './agents.ts';

/**
 * Texto a insertar para una lista de rutas pegadas o soltadas.
 * - En una CLI de AI: ruta literal (comillas dobles solo si hay espacios), que es
 *   como las reconocen para adjuntar imágenes.
 * - En un shell: citadas según sus reglas y con espacio final para seguir escribiendo.
 */
export function formatPaths(paths: string[], family: ShellFamily, inAgent: boolean): string {
  if (inAgent) return paths.map((p) => (/\s/.test(p) ? `"${p}"` : p)).join(' ');
  const windows = family === 'powershell' || family === 'cmd';
  const quoted = paths.map((p) => (windows && /^[\w.:\\/-]+$/.test(p) ? p : quoteArg(family, p)));
  return quoted.join(' ') + ' ';
}

export type PasteSource = 'files' | 'text' | 'image' | 'none';

/** Prioridad: archivos reales > texto (Excel/Word copian texto e imagen a la vez) > captura. */
export function pickPaste(filePaths: string[], text: string, images: number): PasteSource {
  if (filePaths.length) return 'files';
  if (text) return 'text';
  return images ? 'image' : 'none';
}
