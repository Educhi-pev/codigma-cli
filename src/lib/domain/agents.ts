// Agentes lanzables desde el launcher ("What should we build?") con prompt,
// modelo y modo de permisos. Solo se incluyen CLIs cuyos flags están documentados.

export type PermissionMode = 'ask' | 'auto' | 'full';

export type AgentSpec = {
  id: string;
  models: { id: string; label: string }[];
  /** argv completo (el primer elemento es el ejecutable) */
  argv: (prompt: string, model: string, mode: PermissionMode) => string[];
};

export const PERMISSION_LABELS: Record<PermissionMode, string> = {
  ask: 'Ask first',
  auto: 'Auto-edit',
  full: 'Full access',
};

const DEFAULT_MODEL = { id: 'default', label: 'Default model' };

export const AGENT_SPECS: AgentSpec[] = [
  {
    id: 'claude',
    models: [
      DEFAULT_MODEL,
      { id: 'opus', label: 'Opus' },
      { id: 'sonnet', label: 'Sonnet' },
      { id: 'haiku', label: 'Haiku' },
    ],
    argv: (prompt, model, mode) => [
      'claude',
      ...(model !== 'default' ? ['--model', model] : []),
      ...(mode === 'auto' ? ['--permission-mode', 'acceptEdits'] : []),
      ...(mode === 'full' ? ['--dangerously-skip-permissions'] : []),
      ...(prompt ? [prompt] : []),
    ],
  },
  {
    id: 'codex',
    models: [DEFAULT_MODEL],
    argv: (prompt, model, mode) => [
      'codex',
      ...(model !== 'default' ? ['-m', model] : []),
      ...(mode === 'auto' ? ['--full-auto'] : []),
      ...(mode === 'full' ? ['--dangerously-bypass-approvals-and-sandbox'] : []),
      ...(prompt ? [prompt] : []),
    ],
  },
  {
    id: 'gemini',
    models: [DEFAULT_MODEL],
    argv: (prompt, model, mode) => [
      'gemini',
      ...(model !== 'default' ? ['-m', model] : []),
      ...(mode === 'auto' ? ['--approval-mode', 'auto_edit'] : []),
      ...(mode === 'full' ? ['--yolo'] : []),
      ...(prompt ? ['-i', prompt] : []),
    ],
  },
];

export type ShellFamily = 'powershell' | 'cmd' | 'posix' | 'fish';

export function shellFamily(shellId: string): ShellFamily {
  const id = shellId.toLowerCase();
  if (id === 'powershell' || id === 'pwsh') return 'powershell';
  if (id === 'cmd') return 'cmd';
  if (id === 'fish') return 'fish';
  return 'posix';
}

/**
 * Cita un argumento para el shell dado. Las comillas dobles se normalizan a simples en Windows.
 * El comando se teclea en el shell, así que un salto de línea literal lo ejecutaría a medias:
 * se reconstruye con una expresión de una sola línea (cmd no tiene cómo: pasa a espacio).
 */
export function quoteArg(family: ShellFamily, value: string): string {
  const lines = value.split(/\r\n|\r|\n/);
  if (lines.length > 1 && family !== 'cmd') {
    const quoted = lines.map((l) => (l ? quoteLine(family, l, true) : "''"));
    if (family === 'powershell') return `(${quoted.join(',')} -join [char]10)`;
    if (family === 'fish') return quoted.join('\\n');
    return `"$(printf '%s\\n' ${quoted.join(' ')})"`;
  }
  return quoteLine(family, lines.filter(Boolean).join(' '));
}

function quoteLine(family: ShellFamily, s: string, always = false): string {
  if (!always && /^[\w./:=@%+-]+$/.test(s)) return s;
  switch (family) {
    case 'powershell':
      return `'${s.replace(/"/g, "'").replace(/'/g, "''")}'`;
    case 'cmd':
      return `"${s.replace(/"/g, "'")}"`;
    case 'fish':
      return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    default:
      return `'${s.replace(/'/g, `'\\''`)}'`;
  }
}

export function buildCommand(argv: string[], family: ShellFamily): string {
  return argv.map((a, i) => (i === 0 ? a : quoteArg(family, a))).join(' ');
}

/** Título "Title Case" corto para el sidebar a partir del prompt (como "Git Commit And Push"). */
export function titleFromPrompt(prompt: string, maxWords = 5): string {
  const words = prompt
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const stop = new Set(['de', 'la', 'el', 'los', 'las', 'y', 'a', 'en', 'the', 'a', 'an', 'of', 'to', 'please', 'por', 'favor', 'todos', 'all']);
  const picked = words.filter((w, i) => i === 0 || !stop.has(w.toLowerCase())).slice(0, maxWords);
  return picked.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}
