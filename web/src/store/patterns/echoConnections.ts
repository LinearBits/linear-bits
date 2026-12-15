/**
 * Discovered connections — the per-learner progress layer of Code Echoes.
 *
 * Each time a learner opens the matches for an echo group, that group's key is
 * recorded as "discovered", so the panel can celebrate progress ("7 of 10
 * patterns connected") and mark newly-found links. A persistent singleton
 * ({@link createSyncStore}) — one exploration state per learner, cross-tab and
 * across sessions, exactly like the other prefs/progress stores.
 */
import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface EchoConnectionsState {
  v: 1;
  /** group key (`concept:swap` / `shape:…`) → ISO timestamp first discovered. */
  discovered: Record<string, string>;
}

const DEFAULTS: EchoConnectionsState = { v: 1, discovered: {} };

function load(): EchoConnectionsState {
  const raw = readStorageJson<unknown>(STORAGE_KEYS.ECHO_CONNECTIONS, null);
  if (!raw || typeof raw !== 'object') return DEFAULTS;
  const r = raw as Partial<EchoConnectionsState>;
  if (r.v !== 1 || !r.discovered || typeof r.discovered !== 'object') return DEFAULTS;
  const discovered: Record<string, string> = {};
  for (const [key, at] of Object.entries(r.discovered)) {
    if (typeof key === 'string' && typeof at === 'string') discovered[key] = at;
  }
  return { v: 1, discovered };
}

const store = createSyncStore<EchoConnectionsState>(STORAGE_KEYS.ECHO_CONNECTIONS, load);

/** Record a group as discovered (idempotent — a repeat is a no-op, no re-render). */
export function recordEchoDiscovery(groupKey: string, at?: string): void {
  const cur = store.get();
  if (cur.discovered[groupKey]) return;
  const stamp = at ?? isoNow();
  store.update((s) => ({ ...s, discovered: { ...s.discovered, [groupKey]: stamp } }));
}

function isoNow(): string {
  try {
    return new Date().toISOString();
  } catch {
    return '';
  }
}

export function useEchoConnections(): EchoConnectionsState {
  return store.use();
}

/** Current state without subscribing — for one-shot reads (e.g. mount checks). */
export function getEchoConnections(): EchoConnectionsState {
  return store.get();
}

export function isEchoDiscovered(state: EchoConnectionsState, groupKey: string): boolean {
  return Boolean(state.discovered[groupKey]);
}

/** Count of distinct groups discovered so far. */
export function echoDiscoveredCount(state: EchoConnectionsState): number {
  return Object.keys(state.discovered).length;
}
