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
  prefetchMemoryAlphabetContent,
  prefetchMemoryAlphabetPage,
  prefetchMemoryLanguagePage,
  prefetchMemoryRooms,
  prefetchMemoryRoomsPage,
  prefetchMindMapsPage,
  prefetchOnboardingPage,
  prefetchPatternVersePage,
  prefetchPlansSurface,
  prefetchPricingPage,
  prefetchPublicBookingPage,
  prefetchPublicProblemsPage,
  prefetchScratchPad,
  prefetchWorkspace,
  type LearnBootTarget,
} from '@/shell/prefetchRouteChunks';
import { readSignedInHint } from '@/store/auth/signedInHint';

// Chrome that AppFrame mounts beside the route (sidebar, tab strip, sync hooks),
// plus the Scene Book leaf. main.tsx calls prefetchLearnBoot
// before React's first render, so catalog and workspace start immediately;
// signed-in chrome and sync wait for idle so they do not contend with the leaf.
const prefetchAppTabStrip = memoizedImport(() => import('@/shell/chrome/tabs/AppTabStrip'));
const prefetchProductSyncHooks = memoizedImport(() => import('@/shell/ProductSyncHooks'));
const prefetchAppearanceSyncHooks = memoizedImport(() => import('@/shell/AppearanceSyncHooks'));
const prefetchSceneBookPage = memoizedImport(
  () => import('@/surfaces/learning/learn/scenes/SceneBookPage'),
);

type LearnBootPreload = () => Promise<unknown>;

let idleChromeScheduled = false;

export function learnBootRoutePreloads(
  target: LearnBootTarget,
): readonly LearnBootPreload[] | null {
  if (target === 'problems') return [prefetchPublicProblemsPage];
  if (target === 'pattern-verse') return [prefetchPatternVersePage];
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
  if (target === 'memory-language') return [prefetchMemoryLanguagePage];
  if (target === 'memory-alphabet') {
    return [prefetchMemoryAlphabetPage, prefetchMemoryAlphabetContent];
  }
  if (target === 'memory-rooms') {
    return [prefetchCatalogProvider, prefetchMemoryRoomsPage, prefetchMemoryRooms];
  }
  if (target === 'mind-maps') return [prefetchMindMapsPage];
  if (target === 'map') return [prefetchCatalogProvider, prefetchLearnMapPage];
  if (target === 'dojo') return [prefetchCatalogProvider, prefetchDojoRouteRoot];
  if (target === 'certifications') {
    return [prefetchCatalogProvider, prefetchCertificationsPage];
  }
  return null;
}

/** Warm every chunk needed before the hub body can paint. */
export function prefetchLearnBoot(target: LearnBootTarget = 'learn') {
  // Eager imports race Vitest environment teardown; lazy() still works via
  // the shared promise helpers when a route actually mounts.
  if (import.meta.env.MODE === 'test') return;
  if (target === 'scenes') {
    // Scene Book has its own gate and never mounts the catalog or Studio.
    void prefetchSceneBookPage();
    return;
  }
  // Most public deep links do not mount Workspace. Starting its full graph on
  // a cold load fills the HTTP/1.1 queue ahead of the route leaf and delays the
  // first useful image by several seconds under mobile throttling. Memory Rooms,
  // Onboarding, map, Dojo, and certifications need the catalog provider;
  // Problems, BigO City, Mind Maps, Pricing, and booking are leaf-only.
  const routePreloads = learnBootRoutePreloads(target);
  if (routePreloads) {
    for (const preload of routePreloads) void preload();
    return;
  }
  void prefetchCatalogProvider();
  void prefetchWorkspace();
  // The studio hub lazy-loads the dashboard; start that chunk alongside the
  // workspace so cold `/learn` does not wait for the hub to mount first.
  if (target === 'learn') void prefetchLearnDashboard();
  if (target === 'plans') void prefetchPlansSurface();
  if (target === 'workspace') warmStudioDeepLinkItem();
  // StudioRoute calls this from its render body (so the chunks start before
  // Suspense), so without the guard every studio re-render queued another
  // idle callback.
  if (idleChromeScheduled) return;
  idleChromeScheduled = true;
  scheduleIdleLearnChrome(() => {
    // The rail and the tab strip are signed-in chrome (App.tsx gates them on the
    // verified viewer); a guest never mounts either, so only warm them when the
    // last verified session was an account.
    if (readSignedInHint()) {
      void prefetchAppTabStrip();
    }
    void prefetchProductSyncHooks();
    void prefetchAppearanceSyncHooks();
  });
}

let warmedStudioItemId: string | null = null;

/**
 * A pasted studio link names its item before the hub can render it. Warm that
 * item now so the problem book chunk downloads beside Workspace and the
 * catalog rather than after the hub's first render.
 */
function warmStudioDeepLinkItem(): void {
  if (typeof location === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const itemId = params.get('item')?.trim();
  if (!itemId || itemId === warmedStudioItemId) return;
  warmedStudioItemId = itemId;
  const knownProblem = params.get('focus') === 'problem';
  void import('@/surfaces/learning/learn/studio/prefetchStudioSurfaces')
    .then((surfaces) => surfaces.prefetchStudioDeepLinkItem(itemId, knownProblem))
    .catch(() => undefined);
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
