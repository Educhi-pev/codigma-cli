const SHELL_NOISE = new Set([
  'ls',
  'dir',
  'pwd',
  'cd',
  'clear',
  'cls',
  'exit',
  'git status',
  'git diff',
  'git log',
]);

/** Derive a short sidebar/pane title from an interactive prompt when it looks like a task description. */
export function derivePromptTitle(inputLine: string, fallbackTitle: string): string {
  const clean = inputLine.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 6) return fallbackTitle;
  const lower = clean.toLowerCase();
  if (SHELL_NOISE.has(lower) || lower.startsWith('cd ')) return fallbackTitle;
  if (!clean.includes(' ')) return fallbackTitle;

  const capitalized = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (capitalized.length <= 34) return capitalized;
  const cut = capitalized.slice(0, 31);
  const lastSpace = cut.lastIndexOf(' ');
  const trimmed = lastSpace > 18 ? cut.slice(0, lastSpace) : cut.trimEnd();
  return trimmed + '...';
}

/** Format an elapsed millisecond duration into compact `10s`, `2m`, or `1h` strings. */
export function formatElapsed(startedAt: number, now: number): string {
  const s = Math.max(0, Math.round((now - startedAt) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h`;
}

/**
 * Título de ventana que publica el agente (OSC 0/2): describe la tarea en curso.
 * Devuelve '' si es genérico (nombre de la CLI, ruta o ejecutable).
 */
export function cleanAgentTitle(raw: string, generic: string[] = []): string {
  const title = raw
    .replace(/^[^\p{L}\p{N}]+/u, '') // spinner o asterisco inicial
    .replace(/^OC \| /, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (title.length < 3 || /^[a-z]:[\\/]|^[~/]|\.(exe|cmd|ps1)\b/i.test(title)) return '';
  const skip = ['claude', 'claude code', 'codex', 'opencode', 'gemini', 'terminal', 'powershell', 'windows powershell', ...generic];
  return skip.some((g) => g.toLowerCase() === title.toLowerCase()) ? '' : title.slice(0, 80);
}
