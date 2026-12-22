/** Extract the final segment of a Windows or POSIX path. */
export function basename(path: string): string {
  const clean = path.replace(/[\\/]+$/, '');
  const parts = clean.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

/** Format a path replacing the user's home prefix with `~/` (matching the video header). */
export function displayPath(path: string, homeDir: string): string {
  if (!path) return '';
  if (!homeDir) return path.replace(/\\/g, '/');

  const normPath = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const normHome = homeDir.replace(/\\/g, '/').replace(/\/+$/, '');
  const isWindowsHome = /^[a-zA-Z]:/.test(normHome);
  const matches = isWindowsHome
    ? normPath.toLowerCase() === normHome.toLowerCase() ||
      normPath.toLowerCase().startsWith(normHome.toLowerCase() + '/')
    : normPath === normHome || normPath.startsWith(normHome + '/');

  if (!matches) return normPath;
  const rest = normPath.slice(normHome.length);
  return rest ? `~${rest}` : '~';
}

/** Resolve a `cd <arg>` input line into the next working directory, or null if not a directory change. */
export function resolveCdPath(currentCwd: string, line: string, homeDir: string): string | null {
  const m = line.trim().match(/^cd\s+(.+)$/i);
  if (!m) return null;

  const arg = (m[1] ?? '').trim().replace(/^["']|["']$/g, '');
  if (!arg || arg === '.') return null;

  const winAbs = /^[a-zA-Z]:[\\/]/.test(arg);
  const unixAbs = arg.startsWith('/');
  if (winAbs) return arg.replace(/\//g, '\\');
  if (unixAbs) return arg;

  if (arg === '~' || arg.startsWith('~/') || arg.startsWith('~\\')) {
    if (!homeDir) return null;
    const sep = homeDir.includes('\\') ? '\\' : '/';
    const suffix = arg.length > 1 ? arg.slice(1).replace(/[\\/]/g, sep) : '';
    return homeDir.replace(/[\\/]+$/, '') + suffix;
  }

  if (arg === '..') {
    const parent = currentCwd.replace(/[\\/][^\\/]+$/, '');
    return parent || currentCwd;
  }

  const sep = currentCwd.includes('\\') ? '\\' : '/';
  const base = currentCwd.endsWith('\\') || currentCwd.endsWith('/') ? currentCwd : currentCwd + sep;
  return base + arg.replace(/[\\/]/g, sep);
}

const OSC7_RE = /\x1b\]7;file:\/\/[^/]*(\/[^\x07\x1b]+)(?:\x07|\x1b\\)/g;

/** Parse the latest OSC 7 working-directory URI emitted by a shell in a PTY output chunk. */
export function parseOsc7Path(chunk: string): string | null {
  let lastRaw: string | null = null;
  for (const match of chunk.matchAll(OSC7_RE)) {
    if (match[1]) lastRaw = match[1];
  }
  if (!lastRaw) return null;

  try {
    const decoded = decodeURIComponent(lastRaw);
    // Windows URIs look like `/C:/Users/...`
    if (/^\/[a-zA-Z]:/.test(decoded)) {
      return decoded.slice(1).replace(/\//g, '\\');
    }
    return decoded;
  } catch {
    return null;
  }
}
