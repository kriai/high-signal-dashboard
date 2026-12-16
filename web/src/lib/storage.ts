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

// The lab's pages show the real reader and its components, but keep their
// reading state in memory, so trying them never changes what the real page
// remembers. Only the theme still reaches localStorage: the lab and the
// reader share it on purpose.
let memory: Map<string, string> | null = null;

export function useMemoryStorage(): void {
  memory = new Map();
}

export function isSandbox(): boolean {
  return memory !== null;
}

function getItem(key: string): string | null {
  if (memory && key !== KEYS.theme) return memory.has(key) ? memory.get(key)! : null;
  return localStorage.getItem(key);
}

function setItem(key: string, value: string): void {
  if (memory && key !== KEYS.theme) memory.set(key, value);
  else localStorage.setItem(key, value);
}

export function readSession(key: string): string | null {
  if (memory) return memory.has('session:' + key) ? memory.get('session:' + key)! : null;
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function writeSession(key: string, value: string): void {
  if (memory) { memory.set('session:' + key, value); return; }
  try { sessionStorage.setItem(key, value); } catch { /* blocked */ }
}

export function readPref(key: string, fallback: string): string {
  try {
    const value = getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: string): void {
  try { setItem(key, value); } catch { /* private mode */ }
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(getItem(key) as string) as T | null;
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try { setItem(key, JSON.stringify(value)); } catch { /* full */ }
}
