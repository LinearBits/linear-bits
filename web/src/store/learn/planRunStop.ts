type StopListener = () => void;
const STOP_PLAN_RUN_EVENT = 'linear-pad:stop-plan-run';

/**
 * Navigation cannot reach `usePlan()`. PlanProvider subscribes here so
 * leaving the studio can exit run mode without importing the shell.
 */
export function requestStopPlanRun(): void {
  if (typeof window === 'undefined' || typeof Event !== 'function') return;
  window.dispatchEvent(new Event(STOP_PLAN_RUN_EVENT));
}

export function subscribeStopPlanRun(listener: StopListener): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(STOP_PLAN_RUN_EVENT, handler);
  return () => {
    window.removeEventListener(STOP_PLAN_RUN_EVENT, handler);
  };
}
