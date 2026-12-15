type NotebookLessonViewModule = typeof import('./NotebookLessonView');

let pending: Promise<NotebookLessonViewModule> | undefined;

/**
 * One request for the notebook lesson chunk, shared by LessonSurface's lazy
 * and the open-time warm-up in prefetchStudioSurfaces. A leaf on purpose:
 * LessonSurface importing the prefetch module would close a dynamic-import
 * cycle (it lazy-loads LessonSurface). A failed load is forgotten so the next
 * caller retries.
 */
export function notebookLessonViewImport(): Promise<NotebookLessonViewModule> {
  if (!pending) {
    pending = import('./NotebookLessonView');
    pending.catch(() => {
      pending = undefined;
    });
  }
  return pending;
}
