import { parentDir } from './path.ts';

export type DocKind = 'markdown' | 'svg';

/** Archivos de texto que, además del código, tienen una vista de cómo quedan. */
export function docKind(path: string): DocKind | null {
  if (/\.(md|markdown|mdown)$/i.test(path)) return 'markdown';
  return /\.svg$/i.test(path) ? 'svg' : null;
}

/** Ruta en disco de un enlace o imagen relativos al documento; `null` si es una URL o un ancla. */
export function resolveDocPath(docPath: string, href: string): string | null {
  if (/^([a-z][a-z\d+.-]*:|#)/i.test(href)) return null;
  let rel = href.replace(/[?#].*$/, '');
  try {
    rel = decodeURIComponent(rel);
  } catch {
    /* un % suelto en el nombre: se usa tal cual */
  }
  let dir = parentDir(docPath);
  const sep = dir.includes('\\') ? '\\' : '/';
  const parts = rel.split(/[\\/]+/).filter((p) => p && p !== '.');
  if (!parts.length) return null;
  for (const part of parts) {
    if (part === '..') dir = parentDir(dir);
    else dir += (/[\\/]$/.test(dir) ? '' : sep) + part;
  }
  return dir;
}

/** Ancla de un título, como en GitHub: `## Cómo usar` → `cómo-usar`. */
export function slugify(text: string): string {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}
