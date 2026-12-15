type StopListener = () => void;
const stopListeners = new Set<StopListener>();

/**
 * Navigation cannot reach `usePlan()`. PlanProvider subscribes here so
 * leaving the studio can exit run mode without importing the shell.
 */
export function requestStopPlanRun(): void {
  for (const listener of [...stopListeners]) listener();
}

export function subscribeStopPlanRun(listener: StopListener): () => void {
  stopListeners.add(listener);
  return () => {
    stopListeners.delete(listener);
  };
}
