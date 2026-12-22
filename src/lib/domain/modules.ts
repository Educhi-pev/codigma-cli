/** Módulo de trabajo: agrupa pestañas (agentes y terminales) bajo un nombre propio. */
export type WorkModule = {
  id: string;
  name: string;
  color: string;
  /** carpeta donde se abren sus terminales nuevas */
  cwd: string;
  collapsed: boolean;
};

export const MODULE_COLORS = ['#6ea8ff', '#4ade80', '#e3b341', '#c084fc', '#f87171', '#22d3ee', '#fb923c', '#f472b6'];

/** Primer color sin usar; si están todos, rota. */
export function nextColor(modules: WorkModule[]): string {
  const used = new Set(modules.map((m) => m.color));
  return MODULE_COLORS.find((c) => !used.has(c)) ?? MODULE_COLORS[modules.length % MODULE_COLORS.length];
}

/** Nombre limpio; si queda vacío se conserva el anterior. */
export function cleanName(input: string, previous: string): string {
  return input.replace(/\s+/g, ' ').trim().slice(0, 40) || previous;
}

/** Quita secuencias de escape (flechas, foco, pegado) de lo tecleado para no ensuciar títulos. */
export function stripInputEscapes(data: string): string {
  // eslint-disable-next-line no-control-regex
  return data.replace(/\x1b(?:\[[0-9;?<]*[ -/]*[@-~]|O.|\][^\x07\x1b]*(?:\x07|\x1b\\))/g, '');
}
