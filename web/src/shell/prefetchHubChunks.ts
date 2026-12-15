type DashboardMod = typeof import('@/surfaces/learning/learn/dashboard/LearnDashboard');
type PlansMod = typeof import('@/surfaces/learning/learn/plans/PlansPage');

let dashboardPromise: Promise<DashboardMod> | undefined;
let plansPromise: Promise<PlansMod> | undefined;

export function prefetchLearnDashboard() {
  if (!dashboardPromise) {
    dashboardPromise = import('@/surfaces/learning/learn/dashboard/LearnDashboard');
    dashboardPromise.catch(() => {
      dashboardPromise = undefined;
    });
  }
  return dashboardPromise;
}

export function prefetchPlansSurface() {
  if (!plansPromise) {
    plansPromise = import('@/surfaces/learning/learn/plans/PlansPage');
    plansPromise.catch(() => {
      plansPromise = undefined;
    });
  }
  return plansPromise;
}

export { prefetchMemoryRooms } from './memoryLanguageChunks';
