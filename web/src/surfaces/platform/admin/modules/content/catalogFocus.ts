import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/**
 * A one-shot "open this course in the Catalog editor" request. Other Content
 * Studio tabs set it, then switch to Catalog; the editor takes it once its tree
 * has loaded. A store rather than a URL param, so the editor stays router-free.
 */
interface CatalogFocusStore {
  pendingCourseId: string | null;
  listeners: Set<() => void>;
}

const CATALOG_FOCUS_TOKEN = createRuntimeToken<CatalogFocusStore>('admin/catalog-course-focus');

function storeOf(runtime: AppRuntime): CatalogFocusStore {
  return runtime.get(CATALOG_FOCUS_TOKEN, (rt) => {
    const store: CatalogFocusStore = { pendingCourseId: null, listeners: new Set() };
    rt.onAccountReset(() => {
      store.pendingCourseId = null;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function emit(store: CatalogFocusStore) {
  for (const listener of store.listeners) listener();
}

export function requestCatalogCourseFocus(runtime: AppRuntime, courseId: string): void {
  const store = storeOf(runtime);
  store.pendingCourseId = courseId;
  emit(store);
}

export function clearCatalogCourseFocus(runtime: AppRuntime): void {
  const store = storeOf(runtime);
  if (store.pendingCourseId === null) return;
  store.pendingCourseId = null;
  emit(store);
}

function subscribe(runtime: AppRuntime, listener: () => void) {
  const { listeners } = storeOf(runtime);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCatalogCourseFocus(): string | null {
  const runtime = useAppRuntime();
  const sub = useCallback((listener: () => void) => subscribe(runtime, listener), [runtime]);
  const getSnapshot = useCallback(() => storeOf(runtime).pendingCourseId, [runtime]);
  return useSyncExternalStore(sub, getSnapshot, () => null);
}
