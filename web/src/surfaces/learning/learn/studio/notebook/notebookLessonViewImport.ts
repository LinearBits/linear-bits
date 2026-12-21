import { memoizedImport } from '@/shell/memoizedImport';

/**
 * One request for the notebook lesson chunk, shared by LessonSurface's lazy
 * and the open-time warm-up in prefetchStudioSurfaces. A leaf on purpose:
 * LessonSurface importing the prefetch module would close a dynamic-import
 * cycle (it lazy-loads LessonSurface).
 */
export const notebookLessonViewImport = memoizedImport(() => import('./NotebookLessonView'));
