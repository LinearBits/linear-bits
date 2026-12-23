/**
 * Boot-path prefetch orchestration for the Learning Studio.
 *
 * Composition-root only: this module reaches into chrome surfaces to warm their
 * chunks, so anything that *is* chrome must import `./prefetchRouteChunks`
 * instead — importing this file from chrome would close an import cycle
 * (chrome → prefetch → chrome).
 */

import {
  memoizedImport,
  prefetchCatalogProvider,
  prefetchCertificationsPage,
  prefetchDojoRouteRoot,
  prefetchLearnDashboard,
  prefetchLearnMapPage,
  prefetchMemoryHubPage,
  prefetchOnboardingPage,
  prefetchPlansSurface,
  prefetchPricingPage,
  prefetchPublicBookingPage,
  prefetchScratchPad,
  prefetchStudioGallery,
  prefetchWorkspace,
  type LearnBootTarget,
} from '@/shell/prefetchRouteChunks';
import { prefetchAppHeader, prefetchLearningHubCanvas } from '@/shell/prefetchFrameChunks';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { prefetchJobsRoute } from './jobsChunks';

// Chrome that AppFrame mounts beside the route (sidebar, sync hooks),
// plus the Scene Book leaf. main.tsx calls prefetchLearnBoot
// before React's first render, so catalog and workspace start immediately;
// signed-in chrome and sync wait for idle so they do not contend with the leaf.
const prefetchProductSyncHooks = memoizedImport(() => import('@/shell/ProductSyncHooks'));
const prefetchAppearanceSyncHooks = memoizedImport(() => import('@/shell/AppearanceSyncHooks'));

export function prefetchErpRoute(pathname = window.location.pathname): Promise<unknown> {
  return import('@erp/ErpApp').then((m) => m.preloadErpRoute(pathname));
}

type LearnBootPreload = () => Promise<unknown>;

interface PrefetchLearnChunksState {
  idleChromeScheduled: boolean;
  warmedDeepLinkKey: string | null;
}

const PREFETCH_LEARN_CHUNKS_TOKEN = createRuntimeToken<PrefetchLearnChunksState>(
  'shell/prefetchLearnChunks',
);

function prefetchLearnState(runtime: AppRuntime = currentAppRuntime()): PrefetchLearnChunksState {
  return runtime.get(PREFETCH_LEARN_CHUNKS_TOKEN, () => ({
    idleChromeScheduled: false,
    warmedDeepLinkKey: null,
  }));
}

export function learnBootRoutePreloads(
  target: LearnBootTarget,
): readonly LearnBootPreload[] | null {
  if (target === 'jobs') return [() => prefetchJobsRoute()];
  if (target === 'erp') return [() => prefetchErpRoute()];
  if (target === 'pricing') return [prefetchPricingPage];
  if (target === 'booking') return [prefetchPublicBookingPage];
  if (target === 'onboarding') {
    const checkoutReturned =
      new URLSearchParams(globalThis.location?.search).get('billing') === 'success';
    return checkoutReturned
      ? [prefetchOnboardingPage]
      : [prefetchOnboardingPage, prefetchCatalogProvider, prefetchWorkspace];
  }
  if (target === 'scratch') return [prefetchCatalogProvider, prefetchScratchPad];
  if (target === 'learn-memory') {
    return [prefetchCatalogProvider, prefetchMemoryHubPage, prefetchAppHeader];
  }
  if (target === 'map') return [prefetchCatalogProvider, prefetchLearnMapPage, prefetchAppHeader];
  if (target === 'dojo') return [prefetchCatalogProvider, prefetchDojoRouteRoot];
  if (target === 'certifications') {
    return [prefetchCatalogProvider, prefetchCertificationsPage];
  }
  return null;
}

/** Warm every chunk needed before the hub body can paint; settles when they are in. */
export function prefetchLearnBoot(
  target: LearnBootTarget = 'learn',
  runtime: AppRuntime = currentAppRuntime(),
): Promise<unknown> {
  // Eager imports race Vitest environment teardown; lazy() still works via
  // the shared promise helpers when a route actually mounts.
  if (import.meta.env.MODE === 'test') return Promise.resolve();
  // Most public deep links do not mount Workspace. Starting its full graph on
  // a cold load fills the HTTP/1.1 queue ahead of the route leaf and delays the
  // first useful image by several seconds under mobile throttling. Memory Rooms,
  // Onboarding, map, Dojo, and certifications need the catalog provider;
  // Problems, BigO City, Mind Maps, Pricing, and booking are leaf-only.
  const routePreloads = learnBootRoutePreloads(target);
  if (routePreloads) return Promise.allSettled(routePreloads.map((preload) => preload()));
  const state = prefetchLearnState(runtime);
  // Workspace mounts the hub stage, which mounts the page; start all three so
  // the page does not wait for each parent to arrive and render first.
  const chunks: Promise<unknown>[] = [
    prefetchCatalogProvider(),
    prefetchWorkspace(),
    prefetchLearningHubCanvas(),
    prefetchAppHeader(),
  ];
  if (target === 'learn') chunks.push(prefetchLearnDashboard());
  if (target === 'plans') chunks.push(prefetchPlansSurface());
  if (target === 'workspace' && !warmStudioDeepLinkItem(state))
    chunks.push(prefetchStudioGallery());
  const ready = Promise.allSettled(chunks);
  // StudioRoute calls this from its render body (so the chunks start before
  // Suspense), so without the guard every studio re-render queued another
  // idle callback.
  if (!state.idleChromeScheduled) {
    state.idleChromeScheduled = true;
    void ready.then(() =>
      scheduleIdleLearnChrome(() => {
        void prefetchProductSyncHooks();
        void prefetchAppearanceSyncHooks();
      }),
    );
  }
  return ready;
}

/**
 * A pasted studio link names its item before the hub can render it. Warm that
 * item now so the problem book chunk downloads beside Workspace and the
 * catalog rather than after the hub's first render. False when the link names
 * no item, so the hub opens the library.
 */
function warmStudioDeepLinkItem(state: PrefetchLearnChunksState): boolean {
  if (typeof location === 'undefined') return false;
  const params = new URLSearchParams(location.search);
  const itemId = params.get('item')?.trim() || '';
  const similarId = params.get('similar')?.trim() || '';
  if (!itemId && !similarId) return false;
  const nextKey = `${itemId}\0${similarId}`;
  if (nextKey === state.warmedDeepLinkKey) return true;
  const [prevItem = '', prevSimilar = ''] = (state.warmedDeepLinkKey ?? '').split('\0');
  state.warmedDeepLinkKey = nextKey;
  if (itemId && itemId !== prevItem) {
    const knownProblem = params.get('focus') === 'problem';
    void import('@/surfaces/learning/learn/studio/prefetchStudioSurfaces')
      .then((surfaces) => surfaces.prefetchStudioDeepLinkItem(itemId, knownProblem))
      .catch(() => undefined);
  }
  if (similarId && similarId !== prevSimilar) {
    // Dynamic imports keep the dialog and 128 KB index off non-similar boots;
    // evaluating the dialog module also kicks off its default CodeSplit chunk.
    void import('@/shell/memoryLanguageChunks')
      .then((chunks) => chunks.loadProblemSimilarDialog())
      .catch(() => undefined);
    void import('@/content/similarProblems')
      .then((similar) => similar.ensureSimilarProblemsIndex())
      .catch(() => undefined);
  }
  return true;
}

function scheduleIdleLearnChrome(task: () => void): void {
  const idle = (globalThis as { requestIdleCallback?: typeof requestIdleCallback })
    .requestIdleCallback;
  if (typeof idle === 'function') {
    idle(task, { timeout: 2500 });
    return;
  }
  setTimeout(task, 1);
}
