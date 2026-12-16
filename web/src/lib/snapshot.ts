// The last good /api/dashboard, kept in IndexedDB. If the server cannot be
// reached on a cold load, the page opens on it (and says it is offline)
// instead of an error. Two slots: when a new publication arrives, the one
// it replaces is kept as `previous`.
import { parseDate } from './format';
import { isSandbox } from './storage';
import type { Dashboard } from './types';

const DB = 'high-signal-reader';
const STORE = 'snapshots';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB failed'));
  });
}

function readSlot(key: string): Promise<unknown> {
  return open().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    request.onsuccess = () => { db.close(); resolve(request.result || null); };
    request.onerror = () => { db.close(); reject(request.error); };
  }));
}

export function validDashboard(payload: unknown): payload is Dashboard {
  const value = payload as Dashboard | null;
  return Boolean(value && typeof value === 'object' &&
    typeof value.publication_id === 'string' && value.publication_id &&
    Array.isArray(value.articles) && value.stats && value.sources &&
    parseDate(value.generated_at));
}

export function lastSnapshot(): Promise<Dashboard | null> {
  if (isSandbox()) return Promise.resolve(null);
  return readSlot('current').then((payload) => {
    if (validDashboard(payload)) return payload;
    return readSlot('previous').then((previous) => (validDashboard(previous) ? previous : null));
  }).catch(() => null);
}

export function saveSnapshot(payload: Dashboard): Promise<void> {
  if (!validDashboard(payload) || isSandbox()) return Promise.resolve();
  return readSlot('current').catch(() => null).then((current) => open().then((db) =>
    new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const snapshots = transaction.objectStore(STORE);
      if (validDashboard(current) && current.publication_id !== payload.publication_id) {
        snapshots.put(current, 'previous');
      }
      snapshots.put(payload, 'current');
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = transaction.onerror;
    })));
}
