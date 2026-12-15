import { useSyncExternalStore } from 'react';

/**
 * A one-shot "open this course in the Catalog editor" request. Other Content
 * Studio tabs set it, then switch to Catalog; the editor takes it once its tree
 * has loaded. A store rather than a URL param, so the editor stays router-free.
 */
let pendingCourseId: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function requestCatalogCourseFocus(courseId: string): void {
  pendingCourseId = courseId;
  emit();
}

export function clearCatalogCourseFocus(): void {
  if (pendingCourseId === null) return;
  pendingCourseId = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCatalogCourseFocus(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => pendingCourseId,
    () => null,
  );
}
