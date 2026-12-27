/**
 * Shell-owned lazy surface chunks + combined studio prefetch.
 *
 * Platform may warm API bodies; only shell may import Lesson/Checkpoint surfaces
 * (platform ⇏ shell boundary). Plugin chunks warm via {@link prefetchPlugin}.
 */

import { prefetchPlugin } from '@/core/prefetchPlugin';
import { isNotebookLessonIdHint, itemKindHint } from '@/content/itemKindHint';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { OFFLINE_LESSON_IDS } from '@/content/_generated/offlineLessonIds';
import { loadOfflineSnapshot } from '@/content/loadOfflineSnapshot';
import {
  prefetchProblemSourceAvailability,
  problemSourceLookupId,
} from '@/lib/run/problemSourceAvailability';
import type { ItemKind } from '@/content/types';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  prefetchStudioHoverBody,
  prefetchStudioItem as prefetchStudioBody,
} from '@/platform/api/contentBodyCache';
import {
  prefetchStudioItemById as prefetchStudioBodyById,
  registerStudioSurfaceWarmer,
  warmProblemStatement,
} from '@/store/learn/prefetchStudioBodies';
import { notebookLessonViewImport } from '@/surfaces/learning/learn/studio/notebook/notebookLessonViewImport';

type LessonSurfaceMod = typeof import('@/surfaces/learning/learn/studio/LessonSurface');
type CheckpointSurfaceMod = typeof import('@/surfaces/learning/learn/studio/CheckpointSurface');
type StudioProblemCanvasMod =
  typeof import('@/surfaces/learning/panels/problem/StudioProblemCanvas');
type StudioProblemBookMod = typeof import('@/surfaces/learning/panels/problem/StudioProblemBook');

/**
 * One in-flight chunk per surface. A failed import is forgotten so the next
 * warm retries; tests skip warming so lazy factories resolve on their own.
 */
function memoImport<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  let loaded: T | undefined;
  return {
    warm(): Promise<T> | undefined {
      if (import.meta.env.MODE === 'test') return undefined;
      if (!pending) {
        pending = load();
        pending.then(
          (module) => {
            loaded = module;
          },
          () => {
            pending = undefined;
          },
        );
      }
      return pending;
    },
    /** The module once it is in memory, so its component can render without suspending. */
    peek: (): T | undefined => loaded,
    reset(): void {
      pending = undefined;
      loaded = undefined;
    },
  };
}

const lessonSurface = memoImport<LessonSurfaceMod>(
  () => import('@/surfaces/learning/learn/studio/LessonSurface'),
);
const checkpointSurface = memoImport<CheckpointSurfaceMod>(
  () => import('@/surfaces/learning/learn/studio/CheckpointSurface'),
);
const studioProblemCanvas = memoImport<StudioProblemCanvasMod>(() =>
  Promise.all([
    import('@/styles/ensureWorkspaceCss').then((module) => module.ensureCanvasFlowCssLoaded()),
    import('@/surfaces/learning/panels/problem/StudioProblemCanvas'),
  ]).then(([, canvas]) => canvas),
);
const studioProblemBook = memoImport<StudioProblemBookMod>(
  () => import('@/surfaces/learning/panels/problem/StudioProblemBook'),
);
const notebookLessonView = memoImport(notebookLessonViewImport);

export function prefetchLessonSurface(): Promise<LessonSurfaceMod> | undefined {
  return lessonSurface.warm();
}

export function prefetchCheckpointSurface(): Promise<CheckpointSurfaceMod> | undefined {
  return checkpointSurface.warm();
}

/** The surface chunks HubCanvasBody renders; `peek` lets a warmed one skip its fallback. */
export const lessonSurfaceImport = Object.assign(
  (): Promise<LessonSurfaceMod> =>
    prefetchLessonSurface() ?? import('@/surfaces/learning/learn/studio/LessonSurface'),
  { peek: lessonSurface.peek },
);

export const checkpointSurfaceImport = Object.assign(
  (): Promise<CheckpointSurfaceMod> =>
    prefetchCheckpointSurface() ?? import('@/surfaces/learning/learn/studio/CheckpointSurface'),
  { peek: checkpointSurface.peek },
);

/** Warm canvas CSS + problem canvas + panel registry outside the lazy factory. */
export function prefetchStudioProblemCanvas(): Promise<StudioProblemCanvasMod> | undefined {
  return studioProblemCanvas.warm();
}

export const studioProblemCanvasImport = Object.assign(
  (): Promise<StudioProblemCanvasMod> =>
    prefetchStudioProblemCanvas() ??
    import('@/surfaces/learning/panels/problem/StudioProblemCanvas'),
  { peek: studioProblemCanvas.peek },
);

/** Warm the Run stage: the canvas, then the runner panel and its editor inside it. */
export function prefetchRunStage(): void {
  void prefetchStudioProblemCanvas()
    ?.then((module) => module.preloadRunPanel())
    .catch(() => undefined);
}

/** Warm the two-column Understand page so it can paint before the animation plugin. */
function prefetchStudioProblemBook(): Promise<StudioProblemBookMod> | undefined {
  return studioProblemBook.warm();
}

export const studioProblemBookImport = Object.assign(
  (): Promise<StudioProblemBookMod> =>
    prefetchStudioProblemBook() ?? import('@/surfaces/learning/panels/problem/StudioProblemBook'),
  { peek: studioProblemBook.peek },
);

/**
 * The notebook skin's chunk beside its lesson. Loaded only once the lesson
 * rendered, it painted the standard book first and restyled it a beat later.
 */
function prefetchNotebookLessonView(): void {
  void notebookLessonView.warm();
}

function warmSurfaceForKind(kind: ItemKind | undefined, itemId?: string): void {
  if (kind === 'reading') {
    void prefetchLessonSurface();
    if (itemId && isNotebookLessonIdHint(itemId) && isNotebookSkinLesson(itemId)) {
      prefetchNotebookLessonView();
    }
  } else if (kind === 'quiz') void prefetchCheckpointSurface();
  else if (kind === 'problem') {
    // The book is what opens; the canvas only mounts once the learner leaves
    // Understand. Started together, the canvas graph (React Flow, panel
    // registry) queued ahead of the book on a cold or HTTP/1.1 load. A deep
    // link that opens on Run still requests the canvas straight from its lazy.
    void prefetchStudioProblemBook()
      ?.then(() => prefetchStudioProblemCanvas())
      .catch(() => undefined);
  }
}

export function installStudioSurfaceWarmer(runtime: AppRuntime): void {
  registerStudioSurfaceWarmer(warmSurfaceForKind, runtime, () => {
    void prefetchStudioProblemBook()?.catch(() => undefined);
  });
}

type Prefetchable = { id: string; kind: ItemKind; pluginId?: string } | null | undefined;

/** Prefetch body + surface/plugin chunk for a catalog item the learner is about to open. */
export function prefetchStudioItem(item: Prefetchable): void {
  if (!item) return;

  if (OFFLINE_LESSON_IDS.includes(item.id)) {
    void loadOfflineSnapshot();
    warmSurfaceForKind(item.kind, item.id);
    return;
  }

  if (item.kind !== 'problem') {
    prefetchStudioBody(item);
    warmSurfaceForKind(item.kind, item.id);
    return;
  }
  prefetchProblemSourceAvailability(problemSourceLookupId(item));
  warmProblemStatement(item.id);
  // problemContentIdForItem lives in content/catalog.ts (~83 KB) — this was a static
  // top-level import, forcing that module into every visitor's eager boot graph
  // (including pure marketing pageviews) just for a prefetch *hint*. Dynamic import
  // instead; catalog.ts is virtually always already loaded by the time a learner is
  // about to open a problem (the item list itself needs it), so in practice this
  // resolves from the already-evaluated module, not a fresh fetch.
  warmSurfaceForKind(item.kind);
  void import('@/content/catalog')
    .then(({ problemContentIdForItem }) => {
      const resolved = { ...item, pluginId: problemContentIdForItem(item) };
      prefetchStudioBody(resolved);
      prefetchPlugin(resolved.pluginId || resolved.id);
    })
    .catch(() => undefined);
}

/**
 * Problem hover warms the statement and the page every problem opens in; plugin
 * chunks and full bodies wait for open.
 */
export function prefetchStudioHoverItem(item: Prefetchable): void {
  if (!item) return;
  if (OFFLINE_LESSON_IDS.includes(item.id)) {
    prefetchStudioItem(item);
    return;
  }
  if (item.kind !== 'problem') {
    prefetchStudioHoverBody(item);
    warmSurfaceForKind(item.kind);
    return;
  }
  void prefetchStudioProblemBook()?.catch(() => undefined);
  warmProblemStatement(item.id);
  void import('@/content/catalog')
    .then(({ problemContentIdForItem }) => {
      prefetchStudioHoverBody({ ...item, pluginId: problemContentIdForItem(item) });
    })
    .catch(() => undefined);
}

/** Prefetch by id — store warms body + plugin + registered surface chunks. */
export function prefetchStudioItemById(
  itemId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  prefetchStudioBodyById(itemId, runtime);
}

/**
 * Boot warm for a pasted studio link, before the catalog can classify it. The
 * id names the kind (itemKindHint is pinned against every catalog item), so the
 * page's own chunk starts beside Workspace instead of after the hub renders;
 * the catalog-aware warm still runs once the catalog lands.
 */
export function prefetchStudioDeepLinkItem(
  itemId: string,
  knownProblem = false,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  warmSurfaceForKind(knownProblem ? 'problem' : itemKindHint(itemId), itemId);
  prefetchStudioItemById(itemId, runtime);
}
