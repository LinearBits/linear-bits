import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readItemEdgeCases, setItemEdgeCasesBody } from '@/store/persistence/notes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { trimToNull } from '@/lib/utils/trimToNull';

export const EDGE_CASE_LABELS = [
  'Empty input (length 0)',
  'Single element',
  'All elements equal / duplicates',
  'Already in the target order',
  'Reverse / worst-case order',
  'Negative, zero, or very large values',
  'Minimum & maximum bounds',
  'No valid answer exists',
] as const;

type EdgeCaseLabel = (typeof EDGE_CASE_LABELS)[number];

const EDGE_CASE_SET = new Set<string>(EDGE_CASE_LABELS);
const EDGE_CASE_CHANGED_EVENT = 'linear-pad:edge-cases-changed';

function isEdgeCaseMap(value: unknown): value is Record<string, boolean> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === 'boolean')
  );
}

function normalizeEdgeCaseLabel(label: string): EdgeCaseLabel | null {
  const normalized = label.trim();
  return EDGE_CASE_SET.has(normalized) ? (normalized as EdgeCaseLabel) : null;
}

function normalizeEdgeCases(value: Record<string, boolean>): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const label of EDGE_CASE_LABELS) {
    if (value[label] === true) next[label] = true;
  }
  return next;
}

function load(itemId: string): Record<string, boolean> {
  return normalizeEdgeCases(readItemEdgeCases(itemId, {}, isEdgeCaseMap));
}

function sameBoolMap(a: Record<string, boolean>, b: Record<string, boolean>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => a[k] === b[k]);
}

/**
 * Parsed checklists for the items a mounted `useEdgeCases` reads. The hook's
 * snapshot runs on every render and every notification, and parsing storage there
 * cost a getItem, a JSON.parse and a normalize per reader per call. An entry is
 * re-read only after a write this module can observe marks it stale, keeps its
 * identity when the checklist did not change (useSyncExternalStore compares
 * snapshots by reference), and is dropped with the last reader of its item.
 */
interface EdgeCasesState {
  readonly snapshots: Map<string, Record<string, boolean>>;
  readonly staleSnapshots: Set<string>;
  readonly readers: Map<string, number>;
  readonly itemListeners: Map<string, Set<() => void>>;
  listening: boolean;
  onStorage: (event: StorageEvent) => void;
  onLocalChange: (event: Event) => void;
}

const KEY_PREFIX = STORAGE_KEYS.EDGE_CASES('');
const EDGE_CASES_TOKEN = createRuntimeToken<EdgeCasesState>('store/practice/edgeCases');

function markStale(state: EdgeCasesState, ids: Iterable<string>): void {
  for (const id of ids) if (state.snapshots.has(id)) state.staleSnapshots.add(id);
}

function notify(state: EdgeCasesState, id?: string): void {
  if (id !== undefined) {
    const set = state.itemListeners.get(id);
    if (set) for (const l of [...set]) l();
  } else {
    for (const set of [...state.itemListeners.values()]) {
      for (const l of [...set]) l();
    }
  }
}

function stateOf(runtime: AppRuntime): EdgeCasesState {
  return runtime.get(EDGE_CASES_TOKEN, (rt) => {
    const state: EdgeCasesState = {
      snapshots: new Map(),
      staleSnapshots: new Set(),
      readers: new Map(),
      itemListeners: new Map(),
      listening: false,
      onStorage(event: StorageEvent) {
        if (event.key === STORAGE_KEYS.LEARNER_NOTES) {
          markStale(state, state.snapshots.keys());
          notify(state);
          return;
        }
        if (event.key !== null && !event.key.startsWith(KEY_PREFIX)) return;
        if (event.key === null) {
          markStale(state, state.snapshots.keys());
          notify(state);
        } else {
          const changedId = event.key.slice(KEY_PREFIX.length);
          markStale(state, [changedId]);
          notify(state, changedId);
        }
      },
      onLocalChange(event: Event) {
        const changedId = (event as CustomEvent<string>).detail;
        if (typeof changedId !== 'string') return;
        markStale(state, [changedId]);
        notify(state, changedId);
      },
    };
    rt.onAccountReset(() => {
      markStale(state, state.snapshots.keys());
      notify(state);
    });
    return state;
  });
}

function snapshot(runtime: AppRuntime, id: string): Record<string, boolean> {
  const state = stateOf(runtime);
  const cached = state.snapshots.get(id);
  if (cached && !state.staleSnapshots.has(id)) return cached;
  state.staleSnapshots.delete(id);
  const fresh = load(id);
  if (cached && sameBoolMap(cached, fresh)) return cached;
  state.snapshots.set(id, fresh);
  return fresh;
}

function subscribeItem(runtime: AppRuntime, id: string, listener: () => void): () => void {
  const state = stateOf(runtime);
  if (!state.listening && typeof window !== 'undefined') {
    window.addEventListener('storage', state.onStorage);
    window.addEventListener(EDGE_CASE_CHANGED_EVENT, state.onLocalChange);
    state.listening = true;
  }
  let set = state.itemListeners.get(id);
  if (!set) {
    set = new Set();
    state.itemListeners.set(id, set);
  }
  set.add(listener);
  state.readers.set(id, (state.readers.get(id) ?? 0) + 1);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) state.itemListeners.delete(id);
    const left = (state.readers.get(id) ?? 1) - 1;
    if (left > 0) {
      state.readers.set(id, left);
      return;
    }
    state.readers.delete(id);
    state.snapshots.delete(id);
    state.staleSnapshots.delete(id);
    if (state.readers.size === 0 && state.listening && typeof window !== 'undefined') {
      window.removeEventListener('storage', state.onStorage);
      window.removeEventListener(EDGE_CASE_CHANGED_EVENT, state.onLocalChange);
      state.listening = false;
    }
  };
}

export function getEdgeCases(itemId: string): Record<string, boolean> {
  return load(itemId);
}

function setEdgeCases(
  itemId: string,
  next: Record<string, boolean>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const id = trimToNull(itemId);
  if (!id) return;
  // The notes store owns the per-item key: one write feeds both the checklist
  // reader and the sync blob.
  setItemEdgeCasesBody(id, JSON.stringify(normalizeEdgeCases(next)));
  if (runtime) {
    const state = stateOf(runtime);
    markStale(state, [id]);
    notify(state, id);
  }
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent<string>(EDGE_CASE_CHANGED_EVENT, { detail: id }));
  }
}

export function toggleEdgeCase(
  itemId: string,
  label: string,
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, boolean> {
  const edgeCaseLabel = normalizeEdgeCaseLabel(label);
  // Straight from storage, not the snapshot: another tab's toggle may not have
  // announced itself yet, and building on a stale list would drop its check.
  const prev = load(itemId);
  if (!edgeCaseLabel) return prev;
  const next = { ...prev, [edgeCaseLabel]: !prev[edgeCaseLabel] };
  setEdgeCases(itemId, next, runtime);
  return next;
}

export function useEdgeCases(itemId: string): [Record<string, boolean>, (label: string) => void] {
  const runtime = useAppRuntime();
  const id = itemId.trim();
  const subscribe = useCallback(
    (listener: () => void) => subscribeItem(runtime, id, listener),
    [runtime, id],
  );
  const getSnapshot = useCallback(() => snapshot(runtime, id), [runtime, id]);
  const done = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const toggle = useCallback(
    (label: string) => toggleEdgeCase(itemId, label, runtime),
    [itemId, runtime],
  );
  return [done, toggle];
}
