/**
 * One cached orbit per entity, shared by the header badge and the open panel.
 *
 * The snapshot is a network read, and the trigger renders on every problem, so
 * this cache is what keeps "open the same problem twice" at one request. It is
 * deliberately not a persisted sync store: an orbit is other people's state
 * and has no offline tier — a signed-out or offline learner sees the last
 * fetched atom or none, never a locally invented one.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { orbitEntityKey, type OrbitEntityType } from '@/lib/orbit/reactions';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { fetchOrbit, type OrbitSnapshot } from '@/platform';

type OrbitStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  /** The `orbit` release flag is off: the server answered 503. */
  | 'paused'
  /** Network or server failure. */
  | 'error';

export interface OrbitEntry {
  readonly snapshot: OrbitSnapshot | null;
  readonly status: OrbitStatus;
  readonly fetchedAt: number;
  /** Identity generation the snapshot was read under (`mine` is per viewer). */
  readonly audience: number;
}

export const ORBIT_FRESH_MS = 60_000;

const IDLE: OrbitEntry = Object.freeze({
  snapshot: null,
  status: 'idle',
  fetchedAt: 0,
  audience: -1,
});

const entries = new Map<string, OrbitEntry>();
const listeners = new Map<string, Set<() => void>>();
const inflight = new Map<string, { audience: number; gen: number; promise: Promise<void> }>();
/**
 * Bumped by every published patch. A read that started before a local write
 * carries an older snapshot than the one on screen, so its answer is dropped.
 */
const writeGen = new Map<string, number>();

/**
 * Snapshots retained for entities nobody is looking at any more. OrbitButton
 * mounts on every problem, lesson, room and plan, so an unbounded map grew by
 * one full snapshot (electrons + a page of comments) per entity visited.
 */
const ORBIT_CACHE_MAX = 64;

function resetOrbitSessionCache(): void {
  entries.clear();
  inflight.clear();
  writeGen.clear();
  for (const set of listeners.values()) {
    set.forEach((listener) => listener());
  }
}

registerAccountSessionReset(resetOrbitSessionCache);

function emit(key: string): void {
  listeners.get(key)?.forEach((listener) => listener());
}

function evictIdleEntries(): void {
  if (entries.size <= ORBIT_CACHE_MAX) return;
  for (const key of entries.keys()) {
    if (entries.size <= ORBIT_CACHE_MAX) return;
    if (listeners.get(key)?.size || inflight.has(key)) continue;
    entries.delete(key);
  }
}

function setEntry(key: string, patch: Partial<OrbitEntry>): void {
  // Delete-then-set keeps insertion order as recency, so eviction drops the
  // entity touched longest ago.
  const next = { ...(entries.get(key) ?? IDLE), ...patch };
  entries.delete(key);
  entries.set(key, next);
  evictIdleEntries();
  emit(key);
}

export function orbitEntry(entityType: OrbitEntityType, entityId: string): OrbitEntry {
  return entries.get(orbitEntityKey(entityType, entityId)) ?? IDLE;
}

export function subscribeOrbit(
  entityType: OrbitEntityType,
  entityId: string,
  listener: () => void,
): () => void {
  const key = orbitEntityKey(entityType, entityId);
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(key);
  };
}

const idleEntry = (): OrbitEntry => IDLE;

export function useOrbitEntry(entityType: OrbitEntityType, entityId: string): OrbitEntry {
  // Stable per entity: a fresh subscribe function makes React unsubscribe and
  // resubscribe on every render, and this hook sits under every orbit trigger.
  const subscribe = useCallback(
    (listener: () => void) => subscribeOrbit(entityType, entityId, listener),
    [entityType, entityId],
  );
  const snapshot = useCallback(() => orbitEntry(entityType, entityId), [entityType, entityId]);
  return useSyncExternalStore(subscribe, snapshot, idleEntry);
}

/**
 * Read the orbit unless a fresh one for this viewer is already here. Concurrent
 * callers for the same viewer share one request. A failure keeps that viewer's
 * snapshot. A different viewer never inherits it, including when their own read
 * fails or the previous read is still in flight.
 */
export function loadOrbit(
  entityType: OrbitEntityType,
  entityId: string,
  opts: { audience?: number; force?: boolean } = {},
): Promise<void> {
  const key = orbitEntityKey(entityType, entityId);
  const audience = opts.audience ?? 0;
  const current = entries.get(key) ?? IDLE;
  const fresh =
    current.status === 'ready' &&
    current.audience === audience &&
    Date.now() - current.fetchedAt < ORBIT_FRESH_MS;
  if (fresh && !opts.force) return Promise.resolve();
  const gen = writeGen.get(key) ?? 0;
  const pending = inflight.get(key);
  // A forced read after a write (e.g. reconciling a failed one) must not share
  // a read that started before it: that answer is dropped.
  if (pending?.audience === audience && (!opts.force || pending.gen === gen)) {
    return pending.promise;
  }

  const sameViewer = current.audience === audience;
  setEntry(
    key,
    sameViewer
      ? { status: 'loading' }
      : { status: 'loading', snapshot: null, fetchedAt: 0, audience },
  );
  const stillCurrent = () => (entries.get(key) ?? IDLE).audience === audience;
  const request: Promise<void> = fetchOrbit(entityType, entityId)
    .then((result) => {
      if (!stillCurrent()) return;
      if ((writeGen.get(key) ?? 0) !== gen) {
        // Keep the patched snapshot; fetchedAt stays old so the next load re-reads.
        if (inflight.get(key)?.promise === request) setEntry(key, { status: 'ready' });
        return;
      }
      if (result.ok && result.data) {
        setEntry(key, { snapshot: result.data, status: 'ready', fetchedAt: Date.now(), audience });
        return;
      }
      const status: OrbitStatus = !result.ok && result.status === 503 ? 'paused' : 'error';
      setEntry(key, { status, audience });
    })
    .catch(() => {
      if (!stillCurrent()) return;
      if ((writeGen.get(key) ?? 0) !== gen) {
        if (inflight.get(key)?.promise === request) setEntry(key, { status: 'ready' });
        return;
      }
      setEntry(key, { status: 'error', audience });
    })
    .finally(() => {
      if (inflight.get(key)?.promise === request) inflight.delete(key);
    });
  inflight.set(key, { audience, gen, promise: request });
  return request;
}

/** Apply a local change to a cached snapshot (optimistic writes, appended pages). */
export function patchOrbit(
  entityType: OrbitEntityType,
  entityId: string,
  update: (snapshot: OrbitSnapshot) => OrbitSnapshot,
  opts?: { audience?: number },
): void {
  const key = orbitEntityKey(entityType, entityId);
  const current = entries.get(key);
  if (!current?.snapshot) return;
  if (opts?.audience !== undefined && current.audience !== opts.audience) return;
  const next = update(current.snapshot);
  // An updater that hands the same snapshot back has nothing to publish.
  if (next === current.snapshot) return;
  writeGen.set(key, (writeGen.get(key) ?? 0) + 1);
  setEntry(key, { snapshot: next });
}

export function resetOrbitStoreForTests(): void {
  entries.clear();
  listeners.clear();
  inflight.clear();
  writeGen.clear();
}
