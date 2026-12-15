import { useSyncExternalStore } from 'react';
import type { Catalog } from './catalog';

const bootCatalog: Catalog = {
  courses: [],
  topics: [],
  items: [],
  requiredItems: [],
  // Empty until a real catalog is installed — never advertise a phantom item id.
  firstItemId: '',
  getItem: () => undefined,
  getTopic: () => undefined,
  getCourse: () => undefined,
  breadcrumb: () => ({}),
  adjacent: () => ({ total: 0 }),
  curriculumAdjacent: () => ({ total: 0 }),
};

let liveCatalog: Catalog = bootCatalog;
let liveCatalogSource: 'static' | 'api' = 'static';
let liveCatalogReady = false;
let catalogGeneration = 0;
const listeners = new Set<() => void>();

function notifySubscribers() {
  for (const listener of listeners) listener();
}

/** Install the first catalog during lazy module evaluation without a synchronous React update. */
export function initializeLiveCatalog(catalog: Catalog, source: 'static' | 'api' = 'static'): void {
  if (liveCatalogReady) return;
  liveCatalog = catalog;
  liveCatalogSource = source;
  liveCatalogReady = true;
  const generation = ++catalogGeneration;
  queueMicrotask(() => {
    if (catalogGeneration === generation) notifySubscribers();
  });
}

export function setLiveCatalog(
  catalog: Catalog,
  source: 'static' | 'api' = liveCatalogSource,
): void {
  if (liveCatalog === catalog && liveCatalogSource === source && liveCatalogReady) return;
  liveCatalog = catalog;
  liveCatalogSource = source;
  liveCatalogReady = true;
  catalogGeneration += 1;
  notifySubscribers();
}

export const catalog: Catalog = new Proxy({} as Catalog, {
  get(_target, property, receiver) {
    const value = Reflect.get(liveCatalog, property, receiver);
    return typeof value === 'function' ? value.bind(liveCatalog) : value;
  },
  has(_target, property) {
    return Reflect.has(liveCatalog, property);
  },
  ownKeys() {
    return Reflect.ownKeys(liveCatalog);
  },
  getOwnPropertyDescriptor(_target, property) {
    return Reflect.getOwnPropertyDescriptor(liveCatalog, property);
  },
});

export function getLiveCatalog(): Catalog {
  return liveCatalog;
}

/**
 * The snapshot behind any catalog reference, for use as a cache key.
 *
 * The module `catalog` proxy keeps ONE identity for the app's lifetime while
 * its target is swapped when the API catalog lands. A WeakMap keyed on the
 * proxy therefore serves boot-catalog results forever — an empty topic grid
 * that never recovers once the real catalog arrives. Every Catalog-keyed
 * cache must key on this instead of the reference it was handed.
 */
export function catalogCacheKey(ref: Catalog): Catalog {
  return ref === catalog ? liveCatalog : ref;
}

export function getLiveCatalogSource(): 'static' | 'api' {
  return liveCatalogSource;
}

export function isLiveCatalogReady(): boolean {
  return liveCatalogReady;
}

/** @internal test-only — remount tests must not inherit a prior API catalog. */
export function resetLiveCatalogForTests(): void {
  liveCatalog = bootCatalog;
  liveCatalogSource = 'static';
  liveCatalogReady = false;
  catalogGeneration = 0;
}

export function getCatalogGeneration(): number {
  return catalogGeneration;
}

export function subscribeCatalog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLiveCatalog(): Catalog {
  useSyncExternalStore(subscribeCatalog, getCatalogGeneration, getCatalogGeneration);
  return getLiveCatalog();
}

/** Granular selector for a single item by id. Only re-renders if that item's reference changes. */
export function useCatalogItem(id: string): ReturnType<Catalog['getItem']> {
  const getSnapshot = () => (id ? liveCatalog.getItem(id) : undefined);
  return useSyncExternalStore(subscribeCatalog, getSnapshot, getSnapshot);
}
