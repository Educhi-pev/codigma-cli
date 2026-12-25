import { writable, type Writable } from 'svelte/store';

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage lleno o deshabilitado */
  }
}

/** Store que se guarda en localStorage con cada cambio. */
export function persisted<T>(key: string, fallback: T): Writable<T> {
  const store = writable<T>(loadJson(key, fallback));
  store.subscribe((v) => saveJson(key, v));
  return store;
}
