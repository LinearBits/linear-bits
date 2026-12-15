/**
 * Loaded app-entity card faces, shared by every card on every board in the
 * tab: two cards for the same lesson load it once. A card subscribes with
 * `useAppEntity`; `refreshAppEntity` drops the cached face and loads it again.
 */
import { useEffect, useSyncExternalStore } from 'react';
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

const states = new Map<string, AppEntityState>();
const inflight = new Map<string, Promise<void>>();
const reloadQueued = new Set<string>();
/**
 * The live-catalog generation each face was built against. Lessons, courses,
 * dojos and scenes read the catalog: a face loaded off the boot catalog said
 * "no longer exists" (or left a scene ungated) until each card was refreshed.
 */
const builtAt = new Map<string, number>();
const listeners = new Set<() => void>();
/**
 * Faces carry the viewer's own progress and access, so they belong to one
 * signed-in identity: another one (a sign-out in this tab) starts empty, and a
 * load that was on its way for the previous one is dropped when it lands.
 */
let viewer: string | null = null;
let generation = 0;

const keyOf = (type: string, id: string) => `${type}:${id}`;

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Start loading `type:id` unless it is cached or already on its way. `again`
 * reloads a cached face in place: it stays up until the new one lands, and a
 * failed reload keeps it.
 */
function loadAppEntity(type: AppEntityType | string, id: string, again = false): Promise<void> {
  const key = keyOf(type, id);
  const running = inflight.get(key);
  if (running) {
    // A reload asked for mid-load runs once after it: that load may have read the old state.
    if (again && !reloadQueued.has(key)) {
      reloadQueued.add(key);
      void running.then(() => {
        if (reloadQueued.delete(key) && states.has(key)) void loadAppEntity(type, id, true);
      });
    }
    return running;
  }
  const current = states.get(key);
  const catalogGen = getCatalogGeneration();
  const stale = current !== undefined && current !== LOADING && builtAt.get(key) !== catalogGen;
  if (!again && !stale && current && current !== LOADING) return Promise.resolve();
  const adapter = appEntityAdapter(type);
  if (!adapter || !id) {
    states.set(key, MISSING);
    builtAt.set(key, catalogGen);
    emit();
    return Promise.resolve();
  }
  const inPlace = (again || stale) && current?.status === 'ready';
  if (!inPlace) states.set(key, LOADING);
  const started = generation;
  const task = adapter
    .load(id)
    .then(
      (entity) => {
        if (started !== generation) return;
        states.set(key, entity ? { status: 'ready', entity } : MISSING);
        builtAt.set(key, catalogGen);
      },
      () => {
        if (started !== generation) return;
        if (!inPlace) states.set(key, ERROR);
        builtAt.set(key, catalogGen);
      },
    )
    .finally(() => {
      if (inflight.get(key) === task) inflight.delete(key);
      emit();
      // The catalog moved while this load read the old one.
      if (started === generation && states.has(key) && catalogGen !== getCatalogGeneration()) {
        void loadAppEntity(type, id);
      }
    });
  inflight.set(key, task);
  return task;
}

/** Forget the cached face and load it again (the card's Refresh action). */
export function refreshAppEntity(type: AppEntityType | string, id: string): Promise<void> {
  const key = keyOf(type, id);
  if (!inflight.has(key)) states.delete(key);
  return loadAppEntity(type, id);
}

export function peekAppEntity(type: AppEntityType | string, id: string): AppEntityState {
  return states.get(keyOf(type, id)) ?? LOADING;
}

function clearAppEntityCache(): void {
  generation += 1;
  states.clear();
  inflight.clear();
  reloadQueued.clear();
  builtAt.clear();
  emit();
}

registerAccountSessionReset(() => {
  viewer = null;
  clearAppEntityCache();
});
registerContentAudienceCacheClearer(clearAppEntityCache);

/** The signed-in identity the cached faces are for ('' when signed out). */
function setAppEntityViewer(next: string): void {
  if (viewer === next) return;
  const first = viewer === null;
  viewer = next;
  if (first) return;
  clearAppEntityCache();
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
  const auth = useAuthOptional();
  // Unknown while sign-in is still resolving: loading then would fetch the
  // faces once signed out and again for the account a moment later.
  const signedIn = auth?.loading ? null : (auth?.profile?.id ?? '');
  // Before the load below: a different viewer's faces go first.
  useEffect(() => {
    if (signedIn !== null) setAppEntityViewer(signedIn);
  }, [signedIn]);
  // A new live catalog re-checks faces built against the old one.
  const catalogGen = useSyncExternalStore(
    subscribeCatalog,
    getCatalogGeneration,
    getCatalogGeneration,
  );
  useEffect(() => {
    if (signedIn !== null && enabled && type && id) void loadAppEntity(type, id);
  }, [type, id, enabled, signedIn, catalogGen]);
  // A face built from this device's own state (Dojo progress) follows it.
  useEffect(() => {
    const watch = type && id && enabled && signedIn !== null ? appEntityAdapter(type)?.watch : null;
    if (!watch) return;
    return watch(() => {
      if (states.has(keyOf(type, id))) void loadAppEntity(type, id, true);
    });
  }, [type, id, enabled, signedIn]);
  // Until the effect above forgets them, faces cached for someone else never paint.
  const read = () =>
    signedIn === null || (viewer !== null && viewer !== signedIn)
      ? LOADING
      : peekAppEntity(type, id);
  return useSyncExternalStore(subscribe, read, () => LOADING);
}

export function resetAppEntityCacheForTests(): void {
  viewer = null;
  generation += 1;
  states.clear();
  inflight.clear();
  reloadQueued.clear();
  builtAt.clear();
  emit();
}
