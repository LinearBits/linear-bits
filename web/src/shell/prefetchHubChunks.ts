import { preloadableLazy } from './preloadableLazy';

/**
 * The hub's pages. The hub stage mounts them, so a cold load warms both
 * together (`prefetchLearnBoot`) rather than in turn.
 */
export const LearnDashboard = preloadableLazy(() =>
  import('@/surfaces/learning/learn/dashboard/LearnDashboard').then((m) => m.LearnDashboard),
);
export const PlansSurface = preloadableLazy(() =>
  import('@/surfaces/learning/learn/plans/PlansPage').then((m) => m.PlansSurface),
);
export const StudioGallery = preloadableLazy(() =>
  import('@/surfaces/learning/learn/studio/browser/StudioBrowser').then((m) => m.StudioGallery),
);

export const prefetchLearnDashboard = LearnDashboard.preload;
export const prefetchPlansSurface = PlansSurface.preload;
export const prefetchStudioGallery = StudioGallery.preload;
