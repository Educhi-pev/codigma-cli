// Foto de las pestañas abiertas: lo que se guarda para volver a abrirlas tal como
// estaban, tanto al reiniciar la app como al sacar algo de Archivados.
import { insertBeside, leaf, leafIds, type LayoutNode } from './layout.ts';

export type SavedPane = {
  id: string;
  cwd: string;
  title: string;
  titled: boolean;
  task: string;
  /** CLI de agente que estaba en marcha */
  agent: string | null;
  /** id de su conversación, si se conoce */
  resume: string | null;
};

export type SavedSpace = {
  id: string;
  shellId: string;
  project: string;
  moduleId: string | null;
  layout: LayoutNode | null;
  activeSessionId: string | null;
  maximizedSessionId: string | null;
  panes: SavedPane[];
};

export type SavedWorkspace = { spaces: SavedSpace[]; active: string | null };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Cambia los ids de las hojas; las que no estén en `ids` se descartan. */
export function relabel(node: unknown, ids: Map<string, string>): LayoutNode | null {
  const n = obj(node);
  if (n.type === 'leaf') {
    const id = ids.get(str(n.id));
    return id ? leaf(id) : null;
  }
  if (n.type !== 'split') return null;
  const children: LayoutNode[] = [];
  const weights: number[] = [];
  arr(n.children).forEach((c, i) => {
    const next = relabel(c, ids);
    if (!next) return;
    const w = arr(n.weights)[i];
    children.push(next);
    weights.push(typeof w === 'number' && w > 0 ? w : 1);
  });
  if (children.length < 2) return children[0] ?? null;
  const sum = weights.reduce((a, b) => a + b, 0);
  return { type: 'split', dir: n.dir === 'col' ? 'col' : 'row', children, weights: weights.map((w) => w / sum) };
}

/** Mismo layout con otros ids de sesión; ningún panel se queda fuera aunque el layout esté dañado. */
export function restoreLayout(space: SavedSpace, ids: Map<string, string>): LayoutNode | null {
  let layout = relabel(space.layout, ids);
  for (const id of ids.values()) {
    const placed = leafIds(layout);
    if (!placed.includes(id)) layout = insertBeside(layout, placed.at(-1) ?? id, id, 'right');
  }
  return layout;
}

function parseSpace(raw: unknown): SavedSpace | null {
  const s = obj(raw);
  const panes = arr(s.panes)
    .map(obj)
    .filter((p) => str(p.id))
    .map((p) => ({
      id: str(p.id),
      cwd: str(p.cwd),
      title: str(p.title),
      titled: p.titled === true,
      task: str(p.task),
      agent: strOrNull(p.agent),
      resume: strOrNull(p.resume),
    }));
  if (!str(s.id) || !panes.length) return null;
  return {
    id: str(s.id),
    shellId: str(s.shellId),
    project: str(s.project),
    moduleId: strOrNull(s.moduleId),
    layout: (s.layout as LayoutNode) ?? null,
    activeSessionId: strOrNull(s.activeSessionId),
    maximizedSessionId: strOrNull(s.maximizedSessionId),
    panes,
  };
}

/** Lee lo guardado sin fiarse de su forma: puede ser de otra versión o estar a medias. */
export function parseWorkspace(raw: unknown): SavedWorkspace {
  const w = obj(raw);
  const seen = new Set<string>();
  const spaces = arr(w.spaces)
    .map(parseSpace)
    .filter((s): s is SavedSpace => s !== null && !seen.has(s.id) && Boolean(seen.add(s.id)));
  return { spaces, active: strOrNull(w.active) };
}

const CONTINUE: Record<string, string> = {
  claude: 'claude --continue',
  codex: 'codex resume --last',
  gemini: 'gemini --resume',
  opencode: 'opencode --continue',
  copilot: 'copilot --continue',
  aider: 'aider --restore-chat-history',
};

/** CLIs que, al reanudar sin id, dejan elegir la conversación de una lista. */
const PICK: Record<string, string> = { claude: 'claude --resume', codex: 'codex resume' };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Comando que devuelve al agente a su conversación.
 * `taken` recuerda qué carpetas ya reanudaron "la última": dos paneles no deben abrir la misma.
 */
export function resumeCommand(pane: SavedPane, taken: Set<string>): string | null {
  const { agent, resume } = pane;
  // el nombre acaba tecleado en un shell: solo palabras simples
  if (!agent || !/^[a-z]+$/.test(agent)) return null;
  if (agent === 'claude' && resume && UUID.test(resume)) return `claude --resume ${resume}`;
  // no se le llegó a pedir nada: "la última" sería la conversación de otra sesión
  if (!pane.task && !pane.titled) return agent;
  const last = CONTINUE[agent];
  if (!last) return agent;
  const key = `${agent}\n${pane.cwd}`;
  if (taken.has(key)) return PICK[agent] ?? agent;
  taken.add(key);
  return last;
}
