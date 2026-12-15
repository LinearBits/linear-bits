/**
 * Route-chunk warmers — the leaf half of the boot prefetch seam.
 *
 * This module deliberately imports NOTHING from `@/shell/chrome` or any other
 * chrome surface, so chrome modules (nav, sidebar, global search) can warm route
 * chunks without creating an import cycle back into themselves. The chrome-chunk
 * warmers live one level up in `prefetchLearnChunks.ts`, which only the
 * composition roots (`main.tsx`, `App.tsx`, `routes.tsx`) import.
 *
 * Cold `/learn` and `/plans` used to waterfall: CatalogProvider → Workspace →
 * hub page. Starting these imports from one place (and reusing the same Promise
 * in lazy()) lets the browser fetch them in parallel.
 */

export {
  prefetchLearnDashboard,
  prefetchMemoryRooms,
  prefetchPlansSurface,
} from './prefetchHubChunks';
// Leaf-of-a-leaf: the scratch warmer lives beside its own feature because the
// hub-chunk warmer's dynamic imports reach the surfaces that call it.
export { prefetchScratchPad } from '@/surfaces/learning/learn/scratch/prefetchScratchPad';

import {
  BOOT_PREFETCH_PATHS,
  type RouteBootTarget,
} from '@/lib/navigation/routeManifest.generated';
import { memoizedImport } from './memoizedImport';

export { memoizedImport };
import { prefetchCatalogProvider, prefetchMemoryRoomsPage } from '@/shell/prefetchRoomChunks';

export { prefetchCatalogProvider, prefetchMemoryRoomsPage };

export const prefetchWorkspace = memoizedImport(() => import('@/shell/workspace/WorkspaceRoot'));
export const prefetchInterviewAccountGate = memoizedImport(
  () => import('@/surfaces/career/interview/InterviewAccountGate'),
);
const prefetchInterviewBoardStage = memoizedImport(
  () => import('@/surfaces/career/interview/board/InterviewBoardStage'),
);
export { prefetchMemoryLanguagePage } from './memoryLanguageChunks';
export const prefetchPublicProblemsPage = memoizedImport(
  () => import('@/surfaces/learning/learn/public-problems/PublicProblemsPage'),
);
export const prefetchLearnMapPage = memoizedImport(
  () => import('@/surfaces/learning/learn/map/LearnMapPage'),
);
export const prefetchDojoRouteRoot = memoizedImport(
  () => import('@/surfaces/learning/dojo/DojoRouteRoot'),
);
export const prefetchAnalyticsPage = memoizedImport(
  () => import('@/surfaces/learning/learn/analytics/AnalyticsPage'),
);
export const prefetchMindMapsPage = memoizedImport(
  () => import('@/surfaces/learning/learn/mind-maps/MindMapsPage'),
);
export const prefetchCertificationsPage = memoizedImport(
  () => import('@/surfaces/learning/learn/certifications/CertificationsPage'),
);
export const prefetchMemoryAlphabetPage = memoizedImport(
  () => import('@/surfaces/learning/learn/memory-alphabet/MemoryAlphabetPage'),
);
// Leaf-of-a-leaf like the scratch warmer: MemoryAlphabetPage reuses this
// promise for its lazy body, so it must not import this file back.
export { prefetchMemoryAlphabetContent } from '@/surfaces/learning/learn/memory-alphabet/prefetchMemoryAlphabetContent';
export const prefetchPatternVersePage = memoizedImport(
  () => import('@/surfaces/learning/learn/pattern-verse/PatternVersePage'),
);
export const prefetchPricingPage = memoizedImport(
  () => import('@/surfaces/commerce/billing/pages/PricingPage'),
);
export const prefetchOnboardingPage = memoizedImport(
  () => import('@/surfaces/account/onboarding/OnboardingPage'),
);
export const prefetchPublicBookingPage = memoizedImport(
  () => import('@/surfaces/career/calendly/PublicBookingPage'),
);

/**
 * Warm everything a workspace navigation needs that is not chrome. Callers that
 * already live inside chrome (nav items, sidebar) want exactly this: the chrome
 * chunks are by definition already loaded for them.
 */
export function prefetchWorkspaceRoute() {
  void prefetchCatalogProvider();
  void prefetchWorkspace();
}

export function prefetchInterviewRoute() {
  void prefetchCatalogProvider();
  void prefetchWorkspace();
  void prefetchInterviewAccountGate();
  void prefetchInterviewBoardStage();
}

/** A cold-load warm-up plan: a page's `prefetch.boot` in its `*.route.ts`. */
export type LearnBootTarget = RouteBootTarget;

/**
 * The warm-up plan for a cold load of `pathname`: the page declaring the
 * longest matching path wins, and nested pages (or `bootSubtree`) also match
 * the paths below them. Exact legacy aliases warm their page too.
 */
export function learnBootTargetFromPathname(pathname: string): LearnBootTarget | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  for (const entry of BOOT_PREFETCH_PATHS) {
    if (path === entry.path || (entry.subtree && path.startsWith(`${entry.path}/`))) {
      return entry.target;
    }
  }
  return null;
}
