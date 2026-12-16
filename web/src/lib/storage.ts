// Everything the reader keeps in the browser, under one set of keys. The
// React reader started these afresh (Dec 2026); nothing reads the old
// dashboard's hs.* keys except the theme, which /lab shares.

export const KEYS = {
  theme: 'hs.theme',
  read: 'hs2.read',
  hidden: 'hs2.hidden',
  pinned: 'hs2.pinned',
  view: 'hs2.view',
  minScore: 'hs2.minScore',
  lastVisit: 'hs2.lastVisit',
  visitBaseline: 'hs2.visitBaseline', // sessionStorage
  summaries: 'hs2.summaries',
  sourceToolJob: 'hs2.sourceToolJob',
} as const;

export function readPref(key: string, fallback: string): string {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) as string) as T | null;
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full */ }
}
