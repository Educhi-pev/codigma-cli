/** Un agente "terminó" si trabajó al menos esto: descarta arranques, tecleo y redibujos al cambiar de ventana. */
export const MIN_WORK_MS = 5000;

export type WorkSpan = { start: number; last: number };

/** Extiende el tramo de trabajo con una salida nueva, o abre otro si hubo un silencio de `idleMs`. */
export function extendSpan(span: WorkSpan | undefined, at: number, idleMs: number): WorkSpan {
  return span && at - span.last < idleMs ? { start: span.start, last: at } : { start: at, last: at };
}

export function isRealWork(span: WorkSpan | undefined): boolean {
  return span !== undefined && span.last - span.start >= MIN_WORK_MS;
}
