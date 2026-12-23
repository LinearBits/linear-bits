import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Catalog } from './catalog';

export const EMPTY_BOOT_CATALOG: Catalog = Object.freeze({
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
});

export interface CatalogStoreRecord {
  catalog: Catalog;
  source: 'static' | 'api';
  ready: boolean;
  generation: number;
  readonly listeners: Set<() => void>;
}

export const CATALOG_STORE_TOKEN = createRuntimeToken<CatalogStoreRecord>('content/catalogStore');

function recordOf(runtime: AppRuntime): CatalogStoreRecord {
  return runtime.get(CATALOG_STORE_TOKEN, () => ({
    catalog: EMPTY_BOOT_CATALOG,
    source: 'static',
    ready: false,
    generation: 0,
    listeners: new Set(),
  }));
}

function notifySubscribers(record: CatalogStoreRecord): void {
  for (const listener of [...record.listeners]) listener();
}

/** Install the first catalog on `runtime` without a synchronous React update. */
export function initializeLiveCatalog(
  catalog: Catalog,
  source: 'static' | 'api' = 'static',
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  if (record.ready) return;
  record.catalog = catalog;
  record.source = source;
  record.ready = true;
  const generation = ++record.generation;
  queueMicrotask(() => {
    if (record.generation === generation) notifySubscribers(record);
  });
}

export function setLiveCatalog(
  catalog: Catalog,
  source?: 'static' | 'api',
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  const nextSource = source ?? record.source;
  if (record.catalog === catalog && record.source === nextSource && record.ready) return;
  record.catalog = catalog;
  record.source = nextSource;
  record.ready = true;
  record.generation += 1;
  notifySubscribers(record);
}

export function getLiveCatalog(runtime?: AppRuntime): Catalog {
  return runtime ? recordOf(runtime).catalog : EMPTY_BOOT_CATALOG;
}

/**
 * Identity helper kept for callers that cache per-catalog snapshots.
 * Because `catalogStore` no longer exposes a long-lived Proxy, every catalog
 * reference is already its own snapshot key.
 */
export function catalogCacheKey(ref: Catalog): Catalog {
  return ref;
}

export function getLiveCatalogSource(runtime?: AppRuntime): 'static' | 'api' {
  return runtime ? recordOf(runtime).source : 'static';
}

export function isLiveCatalogReady(runtime?: AppRuntime): boolean {
  return runtime ? recordOf(runtime).ready : false;
}

/** @internal test-only — remount tests must not inherit a prior API catalog. */
export function resetLiveCatalogForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  record.catalog = EMPTY_BOOT_CATALOG;
  record.source = 'static';
  record.ready = false;
  record.generation = 0;
}

export function getCatalogGeneration(runtime?: AppRuntime): number {
  return runtime ? recordOf(runtime).generation : 0;
}

export function subscribeCatalog(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => undefined;
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

export function useLiveCatalog(): Catalog {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeCatalog(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => recordOf(runtime).catalog, [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Granular selector for a single item by id. Only re-renders if that item's reference changes. */
export function useCatalogItem(id: string): ReturnType<Catalog['getItem']> {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeCatalog(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (id ? recordOf(runtime).catalog.getItem(id) : undefined),
    [id, runtime],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
