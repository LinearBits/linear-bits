/**
 * Loaded app-entity card faces, shared by every card on every board in the
 * tab: two cards for the same lesson load it once. A card subscribes with
 * `useAppEntity`; `refreshAppEntity` drops the cached face and loads it again.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import { useAuthOptional } from '@/platform/session/authContext';
import { getCatalogGeneration, subscribeCatalog } from '@/content/catalogStore';
import { appEntityAdapter } from './appEntityRegistry';
import type { AppEntityLoaded, AppEntityType } from './appEntityTypes';

export type AppEntityState =
  | { status: 'loading' }
  | { status: 'ready'; entity: AppEntityLoaded }
  /** The id no longer names an entity (renamed, unpublished, removed). */
  | { status: 'missing' }
  /** The load failed (offline, chunk error); a refresh tries again. */
  | { status: 'error' };

const LOADING: AppEntityState = { status: 'loading' };
const MISSING: AppEntityState = { status: 'missing' };
const ERROR: AppEntityState = { status: 'error' };

interface AppEntityStore {
  states: Map<string, AppEntityState>;
  inflight: Map<string, Promise<void>>;
  reloadQueued: Set<string>;
  builtAt: Map<string, number>;
  listeners: Set<() => void>;
  viewer: string | null;
  generation: number;
}

const APP_ENTITY_STORE_TOKEN = createRuntimeToken<AppEntityStore>('career/app-entity-store');
const keyOf = (type: string, id: string) => `${type}:${id}`;

function emit(store: AppEntityStore): void {
  for (const listener of store.listeners) listener();
}

function clearStore(store: AppEntityStore): void {
  store.generation += 1;
  store.states.clear();
  store.inflight.clear();
  store.reloadQueued.clear();
  store.builtAt.clear();
  emit(store);
}

function storeOf(runtime: AppRuntime): AppEntityStore {
  return runtime.get(APP_ENTITY_STORE_TOKEN, (rt) => {
    const store: AppEntityStore = {
      states: new Map(),
      inflight: new Map(),
      reloadQueued: new Set(),
      builtAt: new Map(),
      listeners: new Set(),
      viewer: null,
      generation: 0,
    };
    const clear = () => clearStore(store);
    registerAccountSessionReset(() => {
      store.viewer = null;
      clear();
    });
    registerContentAudienceCacheClearer(clear, rt);
    rt.onAccountReset(() => {
      store.viewer = null;
      clear();
    });
    return store;
  });
}

function loadAppEntity(
  runtime: AppRuntime,
  type: AppEntityType | string,
  id: string,
  again = false,
): Promise<void> {
  const store = storeOf(runtime);
  const key = keyOf(type, id);
  const running = store.inflight.get(key);
  if (running) {
    // A reload asked for mid-load runs once after it: that load may have read the old state.
    if (again && !store.reloadQueued.has(key)) {
      store.reloadQueued.add(key);
      void running.then(() => {
        if (store.reloadQueued.delete(key) && store.states.has(key)) {
          void loadAppEntity(runtime, type, id, true);
        }
      });
    }
    return running;
  }
  const current = store.states.get(key);
  const catalogGen = getCatalogGeneration(runtime);
  const stale =
    current !== undefined && current !== LOADING && store.builtAt.get(key) !== catalogGen;
  if (!again && !stale && current && current !== LOADING) return Promise.resolve();
  const adapter = appEntityAdapter(type);
  if (!adapter || !id) {
    store.states.set(key, MISSING);
    store.builtAt.set(key, catalogGen);
    emit(store);
    return Promise.resolve();
  }
  const inPlace = (again || stale) && current?.status === 'ready';
  if (!inPlace) store.states.set(key, LOADING);
  const started = store.generation;
  const task = adapter
    .load(id, runtime)
    .then(
      (entity) => {
        if (started !== store.generation) return;
        store.states.set(key, entity ? { status: 'ready', entity } : MISSING);
        store.builtAt.set(key, catalogGen);
      },
      () => {
        if (started !== store.generation) return;
        if (!inPlace) store.states.set(key, ERROR);
        store.builtAt.set(key, catalogGen);
      },
    )
    .finally(() => {
      if (store.inflight.get(key) === task) store.inflight.delete(key);
      emit(store);
      // The catalog moved while this load read the old one.
      if (
        started === store.generation &&
        store.states.has(key) &&
        catalogGen !== getCatalogGeneration(runtime)
      ) {
        void loadAppEntity(runtime, type, id);
      }
    });
  store.inflight.set(key, task);
  return task;
}

/** Forget the cached face and load it again (the card's Refresh action). */
export function refreshAppEntity(
  type: AppEntityType | string,
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const store = storeOf(runtime);
  const key = keyOf(type, id);
  if (!store.inflight.has(key)) store.states.delete(key);
  return loadAppEntity(runtime, type, id);
}

export function peekAppEntity(
  type: AppEntityType | string,
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): AppEntityState {
  return storeOf(runtime).states.get(keyOf(type, id)) ?? LOADING;
}

/** The signed-in identity the cached faces are for ('' when signed out). */
function setAppEntityViewer(store: AppEntityStore, next: string): void {
  if (store.viewer === next) return;
  const first = store.viewer === null;
  store.viewer = next;
  if (first) return;
  clearStore(store);
}

/**
 * The entity's face, loading it once `enabled` (a card off the visible board
 * waits until it comes into view; a face already loaded shows at once).
 */
export function useAppEntity(
  type: AppEntityType | string,
  id: string,
  enabled = true,
): AppEntityState {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  // Unknown while sign-in is still resolving: loading then would fetch the
  // faces once signed out and again for the account a moment later.
  const signedIn = auth?.loading ? null : (auth?.profile?.id ?? '');
  // Before the load below: a different viewer's faces go first.
  useEffect(() => {
    if (signedIn !== null) setAppEntityViewer(storeOf(runtime), signedIn);
  }, [runtime, signedIn]);
  // A new live catalog re-checks faces built against the old one.
  const catalogGen = useSyncExternalStore(
    subscribeCatalog,
    getCatalogGeneration,
    getCatalogGeneration,
  );
  useEffect(() => {
    if (signedIn !== null && enabled && type && id) void loadAppEntity(runtime, type, id);
  }, [runtime, type, id, enabled, signedIn, catalogGen]);
  // A face built from this device's own state (Dojo progress) follows it.
  useEffect(() => {
    const watch = type && id && enabled && signedIn !== null ? appEntityAdapter(type)?.watch : null;
    if (!watch) return;
    return watch(() => {
      if (storeOf(runtime).states.has(keyOf(type, id))) void loadAppEntity(runtime, type, id, true);
    });
  }, [runtime, type, id, enabled, signedIn]);
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  // Until the effect above forgets them, faces cached for someone else never paint.
  const read = useCallback(() => {
    const store = storeOf(runtime);
    return signedIn === null || (store.viewer !== null && store.viewer !== signedIn)
      ? LOADING
      : peekAppEntity(type, id, runtime);
  }, [runtime, signedIn, type, id]);
  return useSyncExternalStore(subscribe, read, () => LOADING);
}

export function resetAppEntityCacheForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  store.viewer = null;
  clearStore(store);
}
