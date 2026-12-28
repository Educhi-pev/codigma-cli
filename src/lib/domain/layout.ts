// Árbol de layout de paneles: splits horizontales/verticales anidados.
// Las hojas son ids de sesión; los pesos de cada split son fracciones que suman 1.

export type Dir = 'row' | 'col';
export type Leaf = { type: 'leaf'; id: string };
export type Split = { type: 'split'; dir: Dir; children: LayoutNode[]; weights: number[] };
export type LayoutNode = Leaf | Split;
export type Zone = 'left' | 'right' | 'top' | 'bottom' | 'center';
export type Rect = { x: number; y: number; w: number; h: number };

export type PaneRect = { id: string; rect: Rect };
export type Divider = { path: number[]; index: number; dir: Dir; rect: Rect; parent: Rect };

export const MIN_FRACTION = 0.12;

export function leaf(id: string): Leaf {
  return { type: 'leaf', id };
}

export function leafIds(node: LayoutNode | null): string[] {
  if (!node) return [];
  if (node.type === 'leaf') return [node.id];
  return node.children.flatMap(leafIds);
}

function even(n: number): number[] {
  return Array.from({ length: n }, () => 1 / n);
}

function normalize(weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return even(weights.length);
  return weights.map((w) => w / sum);
}

function zoneDir(zone: Zone): Dir {
  return zone === 'left' || zone === 'right' ? 'row' : 'col';
}

function zoneBefore(zone: Zone): boolean {
  return zone === 'left' || zone === 'top';
}

/** Inserta `newId` junto a `targetId` en la zona indicada. Si el target no existe, lo añade a la derecha de la raíz. */
export function insertBeside(node: LayoutNode | null, targetId: string, newId: string, zone: Zone): LayoutNode {
  if (!node) return leaf(newId);
  if (zone === 'center') zone = 'right';
  const dir = zoneDir(zone);
  const before = zoneBefore(zone);

  const walk = (n: LayoutNode): LayoutNode | null => {
    if (n.type === 'leaf') {
      if (n.id !== targetId) return null;
      return {
        type: 'split',
        dir,
        children: before ? [leaf(newId), n] : [n, leaf(newId)],
        weights: [0.5, 0.5],
      };
    }
    const idx = n.children.findIndex((c) => c.type === 'leaf' && c.id === targetId);
    if (idx >= 0 && n.dir === dir) {
      const half = n.weights[idx] / 2;
      const children = [...n.children];
      const weights = [...n.weights];
      const at = before ? idx : idx + 1;
      weights[idx] = half;
      children.splice(at, 0, leaf(newId));
      weights.splice(at, 0, half);
      return { ...n, children, weights };
    }
    for (let i = 0; i < n.children.length; i++) {
      const next = walk(n.children[i]);
      if (next) {
        const children = [...n.children];
        children[i] = next;
        return { ...n, children };
      }
    }
    return null;
  };

  const result = walk(node);
  if (result) return result;
  // target desconocido: añadir al final de la raíz
  return insertBeside(node, leafIds(node).at(-1) ?? targetId, newId, zone);
}

/** Quita la hoja `id`, colapsando splits que queden con un solo hijo. */
export function removeLeaf(node: LayoutNode | null, id: string): LayoutNode | null {
  if (!node) return null;
  if (node.type === 'leaf') return node.id === id ? null : node;

  const children: LayoutNode[] = [];
  const weights: number[] = [];
  node.children.forEach((c, i) => {
    const next = removeLeaf(c, id);
    if (!next) return;
    // aplanar splits anidados con la misma dirección
    if (next.type === 'split' && next.dir === node.dir) {
      next.children.forEach((gc, j) => {
        children.push(gc);
        weights.push(node.weights[i] * next.weights[j]);
      });
    } else {
      children.push(next);
      weights.push(node.weights[i]);
    }
  });

  if (children.length === 0) return null;
  if (children.length === 1) return children[0];
  return { ...node, children, weights: normalize(weights) };
}

export function swapLeaves(node: LayoutNode, a: string, b: string): LayoutNode {
  if (node.type === 'leaf') {
    if (node.id === a) return leaf(b);
    if (node.id === b) return leaf(a);
    return node;
  }
  return { ...node, children: node.children.map((c) => swapLeaves(c, a, b)) };
}

/** Mueve el panel `src` junto a `target` (o lo intercambia si la zona es center). */
export function moveLeaf(node: LayoutNode, src: string, target: string, zone: Zone): LayoutNode {
  if (src === target) return node;
  if (zone === 'center') return swapLeaves(node, src, target);
  const without = removeLeaf(node, src);
  if (!without) return node;
  return insertBeside(without, target, src, zone);
}

/** Ajusta el par de hijos `index`/`index+1` del split en `path` en `delta` (fracción del padre). */
export function resizeAt(node: LayoutNode, path: number[], index: number, delta: number): LayoutNode {
  if (node.type === 'leaf') return node;
  if (path.length > 0) {
    const [head, ...rest] = path;
    const children = [...node.children];
    children[head] = resizeAt(children[head], rest, index, delta);
    return { ...node, children };
  }
  if (index < 0 || index >= node.weights.length - 1) return node;
  const a = node.weights[index];
  const b = node.weights[index + 1];
  const total = a + b;
  const min = Math.min(MIN_FRACTION, total / 2);
  const nextA = Math.max(min, Math.min(total - min, a + delta));
  const weights = [...node.weights];
  weights[index] = nextA;
  weights[index + 1] = total - nextA;
  return { ...node, weights };
}

/** Calcula rectángulos (fracciones 0..1) de cada panel y de cada divisor arrastrable. */
export function computeLayout(
  node: LayoutNode | null,
  rect: Rect = { x: 0, y: 0, w: 1, h: 1 },
  path: number[] = []
): { panes: PaneRect[]; dividers: Divider[] } {
  if (!node) return { panes: [], dividers: [] };
  if (node.type === 'leaf') return { panes: [{ id: node.id, rect }], dividers: [] };

  const panes: PaneRect[] = [];
  const dividers: Divider[] = [];
  let offset = 0;
  node.children.forEach((child, i) => {
    const w = node.weights[i];
    const childRect: Rect =
      node.dir === 'row'
        ? { x: rect.x + offset * rect.w, y: rect.y, w: w * rect.w, h: rect.h }
        : { x: rect.x, y: rect.y + offset * rect.h, w: rect.w, h: w * rect.h };
    const sub = computeLayout(child, childRect, [...path, i]);
    panes.push(...sub.panes);
    dividers.push(...sub.dividers);
    offset += w;
    if (i < node.children.length - 1) {
      dividers.push({
        path,
        index: i,
        dir: node.dir,
        parent: rect,
        rect:
          node.dir === 'row'
            ? { x: rect.x + offset * rect.w, y: rect.y, w: 0, h: rect.h }
            : { x: rect.x, y: rect.y + offset * rect.h, w: rect.w, h: 0 },
      });
    }
  });
  return { panes, dividers };
}

/** Zona de drop según la posición relativa (0..1) del puntero dentro del panel destino. */
export function dropZone(px: number, py: number): Zone {
  const edge = 0.25;
  const dists: [Zone, number][] = [
    ['left', px],
    ['right', 1 - px],
    ['top', py],
    ['bottom', 1 - py],
  ];
  dists.sort((a, b) => a[1] - b[1]);
  return dists[0][1] < edge ? dists[0][0] : 'center';
}

/** Panel contiguo en esa dirección; si hay varios, el que más borde comparte. */
export function neighbor(node: LayoutNode | null, id: string, zone: Exclude<Zone, 'center'>): string | null {
  const { panes } = computeLayout(node);
  const from = panes.find((p) => p.id === id)?.rect;
  if (!from) return null;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const overlap = (a: number, al: number, b: number, bl: number) => Math.min(a + al, b + bl) - Math.max(a, b);
  let best: string | null = null;
  let most = 1e-6;
  for (const { id: other, rect: r } of panes) {
    const touches =
      zone === 'left'
        ? near(r.x + r.w, from.x)
        : zone === 'right'
          ? near(from.x + from.w, r.x)
          : zone === 'top'
            ? near(r.y + r.h, from.y)
            : near(from.y + from.h, r.y);
    if (!touches) continue;
    const shared = zoneDir(zone) === 'row' ? overlap(from.y, from.h, r.y, r.h) : overlap(from.x, from.w, r.x, r.w);
    if (shared > most) {
      most = shared;
      best = other;
    }
  }
  return best;
}
