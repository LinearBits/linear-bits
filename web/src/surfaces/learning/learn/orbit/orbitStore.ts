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
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

interface OrbitStoreState {
  entries: Map<string, OrbitEntry>;
  listeners: Map<string, Set<() => void>>;
  inflight: Map<string, { audience: number; gen: number; promise: Promise<void> }>;
  /**
   * Bumped by every published patch. A read that started before a local write
   * carries an older snapshot than the one on screen, so its answer is dropped.
   */
  writeGen: Map<string, number>;
}

const ORBIT_STORE_TOKEN = createRuntimeToken<OrbitStoreState>('learning/orbit-store');

/**
 * Snapshots retained for entities nobody is looking at any more. OrbitButton
 * mounts on every problem, lesson, room and plan, so an unbounded map grew by
 * one full snapshot (electrons + a page of comments) per entity visited.
 */
const ORBIT_CACHE_MAX = 64;

function resetOrbitSessionCache(state: OrbitStoreState): void {
  state.entries.clear();
  state.inflight.clear();
  state.writeGen.clear();
  for (const set of state.listeners.values()) {
    set.forEach((listener) => listener());
  }
}

function storeOf(runtime: AppRuntime): OrbitStoreState {
  return runtime.get(ORBIT_STORE_TOKEN, (rt) => {
    const state: OrbitStoreState = {
      entries: new Map<string, OrbitEntry>(),
      listeners: new Map<string, Set<() => void>>(),
      inflight: new Map<string, { audience: number; gen: number; promise: Promise<void> }>(),
      writeGen: new Map<string, number>(),
    };
    const reset = () => resetOrbitSessionCache(state);
    registerAccountSessionReset(reset);
    rt.onAccountReset(reset);
    return state;
  });
}

function emit(state: OrbitStoreState, key: string): void {
  state.listeners.get(key)?.forEach((listener) => listener());
}

function evictIdleEntries(state: OrbitStoreState): void {
  if (state.entries.size <= ORBIT_CACHE_MAX) return;
  for (const key of state.entries.keys()) {
    if (state.entries.size <= ORBIT_CACHE_MAX) return;
    if (state.listeners.get(key)?.size || state.inflight.has(key)) continue;
    state.entries.delete(key);
  }
}

function setEntry(state: OrbitStoreState, key: string, patch: Partial<OrbitEntry>): void {
  // Delete-then-set keeps insertion order as recency, so eviction drops the
  // entity touched longest ago.
  const next = { ...(state.entries.get(key) ?? IDLE), ...patch };
  state.entries.delete(key);
  state.entries.set(key, next);
  evictIdleEntries(state);
  emit(state, key);
}

export function orbitEntry(
  runtime: AppRuntime,
  entityType: OrbitEntityType,
  entityId: string,
): OrbitEntry {
  return storeOf(runtime).entries.get(orbitEntityKey(entityType, entityId)) ?? IDLE;
}

export function subscribeOrbit(
  runtime: AppRuntime,
  entityType: OrbitEntityType,
  entityId: string,
  listener: () => void,
): () => void {
  const state = storeOf(runtime);
  const key = orbitEntityKey(entityType, entityId);
  let set = state.listeners.get(key);
  if (!set) {
    set = new Set();
    state.listeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) state.listeners.delete(key);
  };
}

const idleEntry = (): OrbitEntry => IDLE;

export function useOrbitEntry(entityType: OrbitEntityType, entityId: string): OrbitEntry {
  const runtime = useAppRuntime();
  // Stable per entity: a fresh subscribe function makes React unsubscribe and
  // resubscribe on every render, and this hook sits under every orbit trigger.
  const subscribe = useCallback(
    (listener: () => void) => subscribeOrbit(runtime, entityType, entityId, listener),
    [runtime, entityType, entityId],
  );
  const snapshot = useCallback(
    () => orbitEntry(runtime, entityType, entityId),
    [runtime, entityType, entityId],
  );
  return useSyncExternalStore(subscribe, snapshot, idleEntry);
}

/**
 * Read the orbit unless a fresh one for this viewer is already here. Concurrent
 * callers for the same viewer share one request. A failure keeps that viewer's
 * snapshot. A different viewer never inherits it, including when their own read
 * fails or the previous read is still in flight.
 */
export function loadOrbit(
  runtime: AppRuntime,
  entityType: OrbitEntityType,
  entityId: string,
  opts: { audience?: number; force?: boolean } = {},
): Promise<void> {
  const state = storeOf(runtime);
  const key = orbitEntityKey(entityType, entityId);
  const audience = opts.audience ?? 0;
  const current = state.entries.get(key) ?? IDLE;
  const fresh =
    current.status === 'ready' &&
    current.audience === audience &&
    Date.now() - current.fetchedAt < ORBIT_FRESH_MS;
  if (fresh && !opts.force) return Promise.resolve();
  const gen = state.writeGen.get(key) ?? 0;
  const pending = state.inflight.get(key);
  // A forced read after a write (e.g. reconciling a failed one) must not share
  // a read that started before it: that answer is dropped.
  if (pending?.audience === audience && (!opts.force || pending.gen === gen)) {
    return pending.promise;
  }

  const sameViewer = current.audience === audience;
  setEntry(
    state,
    key,
    sameViewer
      ? { status: 'loading' }
      : { status: 'loading', snapshot: null, fetchedAt: 0, audience },
  );
  const stillCurrent = () => (state.entries.get(key) ?? IDLE).audience === audience;
  const request: Promise<void> = fetchOrbit(entityType, entityId)
    .then((result) => {
      if (!stillCurrent()) return;
      if ((state.writeGen.get(key) ?? 0) !== gen) {
        // Keep the patched snapshot; fetchedAt stays old so the next load re-reads.
        if (state.inflight.get(key)?.promise === request) setEntry(state, key, { status: 'ready' });
        return;
      }
      if (result.ok && result.data) {
        setEntry(state, key, {
          snapshot: result.data,
          status: 'ready',
          fetchedAt: Date.now(),
          audience,
        });
        return;
      }
      const status: OrbitStatus = !result.ok && result.status === 503 ? 'paused' : 'error';
      setEntry(state, key, { status, audience });
    })
    .catch(() => {
      if (!stillCurrent()) return;
      if ((state.writeGen.get(key) ?? 0) !== gen) {
        if (state.inflight.get(key)?.promise === request) setEntry(state, key, { status: 'ready' });
        return;
      }
      setEntry(state, key, { status: 'error', audience });
    })
    .finally(() => {
      if (state.inflight.get(key)?.promise === request) state.inflight.delete(key);
    });
  state.inflight.set(key, { audience, gen, promise: request });
  return request;
}

/** Apply a local change to a cached snapshot (optimistic writes, appended pages). */
export function patchOrbit(
  runtime: AppRuntime,
  entityType: OrbitEntityType,
  entityId: string,
  update: (snapshot: OrbitSnapshot) => OrbitSnapshot,
  opts?: { audience?: number },
): void {
  const state = storeOf(runtime);
  const key = orbitEntityKey(entityType, entityId);
  const current = state.entries.get(key);
  if (!current?.snapshot) return;
  if (opts?.audience !== undefined && current.audience !== opts.audience) return;
  const next = update(current.snapshot);
  // An updater that hands the same snapshot back has nothing to publish.
  if (next === current.snapshot) return;
  state.writeGen.set(key, (state.writeGen.get(key) ?? 0) + 1);
  setEntry(state, key, { snapshot: next });
}

export function resetOrbitStoreForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = storeOf(runtime);
  state.entries.clear();
  state.listeners.clear();
  state.inflight.clear();
  state.writeGen.clear();
}
