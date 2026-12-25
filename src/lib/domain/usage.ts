import type { Vars } from './i18n.ts';

export type TokenBucket = { at: number; tokens: number; cached: number };
export type UsageLimit = { label: string; used: number; resetsAt: number };
export type TokenUsage = {
  supported: boolean;
  buckets: TokenBucket[];
  limits: UsageLimit[];
  limitsAt: number | null;
};

/** 950 → "950", 12 345 → "12.3K", 4 200 000 → "4.2M" */
export function formatTokens(n: number): string {
  const short = (v: number, unit: string) => `${v >= 100 ? Math.round(v) : Math.round(v * 10) / 10}${unit}`;
  if (n < 1000) return String(n);
  if (n < 999_500) return short(n / 1000, 'K');
  if (n < 999_500_000) return short(n / 1e6, 'M');
  return short(n / 1e9, 'B');
}

/** Porcentaje que queda; si la ventana ya se reinició, el dato guardado no aplica: 100 %. */
export function percentLeft(limit: UsageLimit, nowMs: number): number {
  if (limit.resetsAt * 1000 <= nowMs) return 100;
  return Math.min(100, Math.max(0, Math.round(100 - limit.used)));
}

export function formatReset(resetsAt: number, nowMs: number, say: (text: string, vars?: Vars) => string): string {
  const min = Math.ceil((resetsAt * 1000 - nowMs) / 60_000);
  if (min <= 0) return say('reset');
  if (min < 60) return say('resets in {time}', { time: `${min}m` });
  const h = Math.floor(min / 60);
  return say('resets in {time}', { time: h < 48 ? `${h}h ${min % 60}m` : `${Math.floor(h / 24)}d` });
}
