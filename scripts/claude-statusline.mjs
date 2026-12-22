// Status line de Claude Code: guarda el límite del plan para que Codigma CLI muestre
// cuánto queda, y lo enseña también al pie de Claude Code.
// Se activa en ~/.claude/settings.json:
//   "statusLine": { "type": "command", "command": "node ~/.claude/terminal-statusline.mjs" }
import { renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
const data = JSON.parse(raw);
const limits = data.rate_limits;

if (limits) {
  // escribir y renombrar: varias sesiones a la vez no dejan el archivo a medias
  const file = join(homedir(), '.claude', 'terminal-usage.json');
  const tmp = `${file}.${process.pid}`;
  try {
    writeFileSync(tmp, JSON.stringify({ at: Math.floor(Date.now() / 1000), rate_limits: limits }));
    renameSync(tmp, file);
  } catch {
    /* otra sesión lo está escribiendo */
  }
}

const left = (w) => (w ? `${Math.max(0, Math.round(100 - w.used_percentage))}%` : null);
const parts = [data.model?.display_name];
if (left(limits?.five_hour)) parts.push(`5h: ${left(limits.five_hour)} left`);
if (left(limits?.seven_day)) parts.push(`week: ${left(limits.seven_day)} left`);
console.log(parts.filter(Boolean).join(' · '));
