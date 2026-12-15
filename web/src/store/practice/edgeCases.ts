import { useCallback, useSyncExternalStore } from 'react';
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
const snapshots = new Map<string, Record<string, boolean>>();
const staleSnapshots = new Set<string>();
const readers = new Map<string, number>();

function snapshot(id: string): Record<string, boolean> {
  const cached = snapshots.get(id);
  if (cached && !staleSnapshots.has(id)) return cached;
  staleSnapshots.delete(id);
  const fresh = load(id);
  if (cached && sameBoolMap(cached, fresh)) return cached;
  snapshots.set(id, fresh);
  return fresh;
}

function markStale(ids: Iterable<string>): void {
  for (const id of ids) if (snapshots.has(id)) staleSnapshots.add(id);
}

const itemListeners = new Map<string, Set<() => void>>();

function subscribeItem(id: string, listener: () => void): () => void {
  let set = itemListeners.get(id);
  if (!set) {
    set = new Set();
    itemListeners.set(id, set);
  }
  set.add(listener);
  readers.set(id, (readers.get(id) ?? 0) + 1);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) itemListeners.delete(id);
    const left = (readers.get(id) ?? 1) - 1;
    if (left > 0) {
      readers.set(id, left);
      return;
    }
    readers.delete(id);
    snapshots.delete(id);
    staleSnapshots.delete(id);
  };
}

function notify(id?: string): void {
  if (id !== undefined) {
    itemListeners.get(id)?.forEach((l) => l());
  } else {
    itemListeners.forEach((set) => set.forEach((l) => l()));
  }
}

// Cross-tab updates: another tab toggling an edge case fires a storage event;
// re-notify so subscribed hooks re-read (a null key means storage.clear()). A sync
// pull announces the per-item keys it rewrites the same way. Sign-out removes
// them without an event, but account cleanup then removes the notes blob, which
// does announce: re-read on the next render, as before, without waking anyone.
const KEY_PREFIX = STORAGE_KEYS.EDGE_CASES('');
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.LEARNER_NOTES) {
      markStale(snapshots.keys());
      notify();
      return;
    }
    if (event.key !== null && !event.key.startsWith(KEY_PREFIX)) return;
    if (event.key === null) {
      markStale(snapshots.keys());
      notify();
    } else {
      const changedId = event.key.slice(KEY_PREFIX.length);
      markStale([changedId]);
      notify(changedId);
    }
  });
}

export function getEdgeCases(itemId: string): Record<string, boolean> {
  return load(itemId);
}

function setEdgeCases(itemId: string, next: Record<string, boolean>): void {
  const id = trimToNull(itemId);
  if (!id) return;
  // The notes store owns the per-item key: one write feeds both the checklist
  // reader and the sync blob.
  setItemEdgeCasesBody(id, JSON.stringify(normalizeEdgeCases(next)));
  markStale([id]);
  notify(id);
}

export function toggleEdgeCase(itemId: string, label: string): Record<string, boolean> {
  const edgeCaseLabel = normalizeEdgeCaseLabel(label);
  // Straight from storage, not the snapshot: another tab's toggle may not have
  // announced itself yet, and building on a stale list would drop its check.
  const prev = load(itemId);
  if (!edgeCaseLabel) return prev;
  const next = { ...prev, [edgeCaseLabel]: !prev[edgeCaseLabel] };
  setEdgeCases(itemId, next);
  return next;
}

export function useEdgeCases(itemId: string): [Record<string, boolean>, (label: string) => void] {
  const id = itemId.trim();
  const subscribe = useCallback((listener: () => void) => subscribeItem(id, listener), [id]);
  const getSnapshot = useCallback(() => snapshot(id), [id]);
  const done = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const toggle = useCallback((label: string) => toggleEdgeCase(itemId, label), [itemId]);
  return [done, toggle];
}
