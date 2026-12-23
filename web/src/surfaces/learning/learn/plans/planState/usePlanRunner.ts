import { useCallback, useEffect, useState } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import type { ActivePlanState } from '@/domain/learn/ports';
import { clampPlanRunnerIndex, restorePlanRunnerIndex } from '@/store/study/planActivePointer';
import { subscribeStopPlanRun } from '@/store/learn/planRunStop';
import type { PrepPlan } from '../data/prepPlansApi';
import { nextIncompleteIndex, nextReachableIndex } from '../planRunAdvance';

const clampIndex = clampPlanRunnerIndex;
const restoreIndex = restorePlanRunnerIndex;

export interface UsePlanRunnerOptions {
  activePlan: PrepPlan | null;
  planVisible: boolean;
  itemIds: string[];
  activePointer: { read: () => ActivePlanState | null };
  writePointer: (next: ActivePlanState) => void;
}

export function usePlanRunner({
  activePlan,
  planVisible,
  itemIds,
  activePointer,
  writePointer,
}: UsePlanRunnerOptions) {
  const [isRunning, setIsRunning] = useState(false);
  const [runnerIndex, setRunnerIndex] = useState(0);
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);

  const resetRunner = useCallback(() => {
    setIsRunning(false);
    setRunStartedAt(null);
    setRunnerIndex(0);
  }, []);

  const applyRunState = useCallback((running: boolean, index: number, itemCount: number) => {
    const nextRunning = running && itemCount > 0;
    setIsRunning(nextRunning);
    setRunStartedAt(nextRunning ? Date.now() : null);
    setRunnerIndex(restoreIndex(index, itemCount, nextRunning));
  }, []);

  const startRun = useCallback(
    (index = 0, planId?: string, itemCount?: number) => {
      const count = itemCount ?? itemIds.length;
      const next = clampIndex(index, count);
      setRunnerIndex(next);
      setIsRunning(count > 0);
      setRunStartedAt(count > 0 ? Date.now() : null);
      // Prefer the explicit planId — a caller that just awaited loadPlan() holds a
      // stale closure where activePlan hasn't committed yet, so relying on it here
      // would skip persisting the running flag (or persist the wrong plan).
      const id = planId ?? activePlan?.id ?? null;
      if (id) {
        writePointer({ planId: id, running: count > 0, index: next });
        if (count > 0) recordEngagement('plan_run_started', { section: 'plans', planId: id });
      }
    },
    [activePlan, itemIds.length, writePointer],
  );

  const resumeRun = useCallback(
    (plan?: PrepPlan, canOpen?: (itemId: string) => boolean) => {
      const target = plan ?? activePlan;
      if (!target) return 0;
      const count = plan ? plan.items.length : itemIds.length;
      const stored = activePointer.read();
      const storedIndex = stored?.planId === target.id ? stored.index : 0;
      // Index `count` is written only when the finish ritual stops the run.
      // Stopping on the last problem stores `count - 1` and reopens that problem.
      let index = storedIndex >= count ? 0 : clampIndex(storedIndex, count);
      if (canOpen && count > 0) {
        const ids = target.items.map((item) => item.itemId);
        const currentId = ids[index];
        if (!currentId || !canOpen(currentId)) {
          const unreachable = new Set(ids.filter((id) => !canOpen(id)));
          const done = new Set(
            target.items.filter((item) => item.completed).map((item) => item.itemId),
          );
          index =
            nextIncompleteIndex(ids, done, index - 1, unreachable) ??
            nextReachableIndex(ids, index - 1, unreachable) ??
            index;
        }
      }
      startRun(index, target.id, count);
      return index;
    },
    [activePlan, itemIds, startRun, activePointer],
  );

  const stopRun = useCallback(
    (finished = false) => {
      setIsRunning(false);
      setRunStartedAt(null);
      // Past the last item so a later resume starts over. The persist effect
      // keeps this sentinel; a plain stop keeps the problem the learner left.
      if (finished) setRunnerIndex(itemIds.length);
      if (finished && activePlan)
        recordEngagement('plan_run_finished', { section: 'plans', planId: activePlan.id });
    },
    [activePlan, itemIds.length],
  );

  useEffect(() => subscribeStopPlanRun(stopRun), [stopRun]);

  // Steps only move state; the clamp effect below persists the position once
  // per committed change instead of each step writing and the effect rewriting.
  const nextItem = useCallback(() => {
    setRunnerIndex((prev) => Math.min(prev + 1, Math.max(itemIds.length - 1, 0)));
  }, [itemIds.length]);

  const prevItem = useCallback(() => {
    setRunnerIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const goToItem = useCallback(
    (index: number) => {
      if (!activePlan || itemIds.length === 0) return;
      setRunnerIndex(clampIndex(index, itemIds.length));
    },
    [activePlan, itemIds.length],
  );

  useEffect(() => {
    // Wait until the active plan belongs to the current audience so an account
    // switch cannot write the previous account's plan into the new pointer.
    if (!planVisible || !activePlan) return;
    if (itemIds.length === 0) {
      if (runnerIndex !== 0) setRunnerIndex(0);
      if (isRunning) {
        setIsRunning(false);
        setRunStartedAt(null);
      }
      writePointer({ planId: activePlan.id, running: false, index: 0 });
      return;
    }
    const next = restoreIndex(runnerIndex, itemIds.length, isRunning);
    if (next !== runnerIndex) setRunnerIndex(next);
    writePointer({ planId: activePlan.id, running: isRunning, index: next });
  }, [planVisible, activePlan, itemIds.length, isRunning, runnerIndex, writePointer]);

  return {
    isRunning,
    runnerIndex,
    runStartedAt,
    resetRunner,
    applyRunState,
    startRun,
    resumeRun,
    stopRun,
    nextItem,
    prevItem,
    goToItem,
  };
}
