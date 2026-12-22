export type Eol = '\n' | '\r\n';

/** Fin de línea dominante, para guardar el archivo como estaba. */
export function detectEol(text: string): Eol {
  const crlf = text.split('\r\n').length - 1;
  const lf = text.split('\n').length - 1 - crlf;
  return crlf > lf ? '\r\n' : '\n';
}

/** Sangría del archivo: tabulador o los espacios de la primera línea sangrada. */
export function detectIndent(text: string): string {
  const m = text.match(/^(\t| {2,8})(?=[^\s*])/m);
  if (!m) return '  ';
  return m[1] === '\t' ? '\t' : ' '.repeat(m[1].length >= 4 ? 4 : 2);
}

const IMAGES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

/** Tipo MIME si es una imagen que se puede mostrar (el SVG se edita como texto). */
export function imageType(path: string): string | null {
  return IMAGES[path.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

/** Nombre con el que buscar el resaltado: cubre los que CodeMirror no reconoce. */
export function languageName(name: string): string {
  const n = name.toLowerCase();
  if (/^\.env(\.|$)/.test(n) || n.endsWith('.env') || n === '.editorconfig' || n === '.npmrc') return 'x.properties';
  if (/\.(svelte|astro)$/.test(n)) return 'x.html';
  if (/\.(jsonc|json5)$/.test(n)) return 'x.json';
  if (/^\.(bashrc|zshrc|profile|bash_profile)$/.test(n)) return 'x.sh';
  return name;
}
