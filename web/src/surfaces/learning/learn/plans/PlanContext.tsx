import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuth } from '@/platform/session/authContext';
import { recordEngagement } from '@/lib/analytics/engagement';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useToast } from '@/shell/ToastProvider';
import { useCatalog } from '@/content/catalogLive';
import type { ActivePlanState } from '@/domain/learn/ports';
import { useGuestMigrationRefresh } from '@/hooks/useGuestMigrationRefresh';
import { isLocalId } from '@/store/guestPersistence/localId';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import type { PrepPlan } from './data/prepPlansApi';
import { FREE_PRACTICE_TEMPLATE_ID, projectFreePracticePlan } from './data/freePracticeProjection';
import {
  cloudPlanRepository,
  guestPlanRepository,
  type PlansRepository,
} from './data/planRepository';
import {
  claimLegacyPlanActivePointer,
  restorePlanRunnerIndex,
} from '@/store/study/planActivePointer';
import {
  PlanActionsContext,
  PlanContext,
  PlanRunStateContext,
  useOptionalPlan,
  usePlan,
  usePlanActions,
  usePlanRunState,
  type PlanActions,
  type PlanBuilderApi,
  type PlanRunState,
} from './planState/planContextStore';
import { samePointer, type PlanAudience } from './planState/planContextHelpers';
import { usePlanRepository } from './planState/usePlanRepository';
import { usePlanSaveQueue } from './planState/usePlanSaveQueue';
import { usePlanRunner } from './planState/usePlanRunner';
import {
  publishPlanRunning,
  publishPlanScope,
  registerPlanRunStepper,
  settlePlanScope,
} from '@/store/study/planRunSignal';
import { nextIncompleteIndex } from './planRunAdvance';

export { useOptionalPlan, usePlan, usePlanActions, usePlanRunState, type PlanBuilderApi };

const restoreIndex = restorePlanRunnerIndex;

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PlanProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const { loading: authLoading, userId, isAnonymous, identityEpoch } = useAuth();
  const { can } = useEntitlements();
  const toast = useToast();
  const { catalog } = useCatalog();
  const freeSet = useFreeSetConfig();
  const opensProLibrary = can('premium_content');
  const projectPlan = useCallback(
    (plan: PrepPlan) => projectFreePracticePlan(plan, catalog, freeSet, opensProLibrary),
    [catalog, freeSet, opensProLibrary],
  );
  const projectPlanRef = useRef(projectPlan);
  projectPlanRef.current = projectPlan;
  // Latest-ref so an unstable toast api identity can't churn doSave/flushSave —
  // the unmount-flush effect's cleanup would flush pending saves early.
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const { repo, activePointer } = usePlanRepository();

  const [activePlan, setActivePlan] = useState<PrepPlan | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [isBuilding, setIsBuilding] = useState(false);
  const audienceRef = useRef<PlanAudience>({ repo, userId, isAnonymous });
  audienceRef.current = { repo, userId, isAnonymous };
  const activeAudienceRef = useRef<PlanAudience | null>(null);
  const hiddenItemIds = useRef<string[]>([]);
  const hiddenCompleted = useRef(new Set<string>());
  /** Repo identity used for the last successful restore (guest vs cloud). */
  const restoredForRepoRef = useRef<PlansRepository | null>(null);
  /**
   * Bumped by every explicit open/close. The boot restore resolves async, so
   * without this its plan lands on top of one the learner just chose — now
   * reachable the moment the app paints, since the sidebar lists plans.
   */
  const explicitLoadRef = useRef(0);
  const restoreGenRef = useRef(0);
  /** Bumped after guest→cloud migration so a remapped active pointer can restore. */
  const [restoreEpoch, setRestoreEpoch] = useState(0);

  /**
   * Every pointer write funnels through `writePointer`, which skips a value
   * already on disk — the clamp effect is the one owner of position writes, and
   * the explicit start/stop/load writes it would otherwise repeat verbatim are
   * deduped against it. It compares with storage itself, never a copy of this
   * provider's last write: another tab, the sign-out cleanup and the guest
   * migration all rewrite the key underneath a mounted provider.
   */
  const writePointer = useCallback(
    (next: ActivePlanState) => {
      if (samePointer(activePointer.read(), next)) return;
      activePointer.write(next);
    },
    [activePointer],
  );
  const clearPointer = useCallback(() => activePointer.clear(), [activePointer]);

  const {
    saving,
    rawActivePlanRef,
    saveScopeRef,
    saveSuccessGenRef,
    exposePlanWithRetry,
    scheduleSave,
    flushSave,
    clearDeletedPlanSaves,
    resetSaveState,
    getPendingForPlan,
    savePendingOrActive,
    restoreCloudRetries,
  } = usePlanSaveQueue({
    repo,
    userId,
    isAnonymous,
    identityEpoch,
    authLoading,
    projectPlanRef,
    toastRef,
    audienceRef,
    activeAudienceRef,
    explicitLoadRef,
    setActivePlan,
    setItemIds,
    setCompleted,
  });

  // The previous account's plan stays in state until its reset effect runs.
  const planVisible =
    !authLoading &&
    activePlan !== null &&
    activeAudienceRef.current?.repo === repo &&
    activeAudienceRef.current?.userId === userId &&
    activeAudienceRef.current?.isAnonymous === isAnonymous;

  const {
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
  } = usePlanRunner({
    activePlan,
    planVisible,
    itemIds,
    activePointer,
    writePointer,
  });

  // Chrome above this provider (the app sidebar) cannot read `usePlan`; it
  // listens for the run on a module store, cleared when the provider leaves.
  useEffect(() => {
    publishPlanRunning(planVisible && isRunning, runtime);
    return () => publishPlanRunning(false, runtime);
  }, [planVisible, isRunning, runtime]);

  useGuestMigrationRefresh(
    useCallback(() => {
      restoredForRepoRef.current = null;
      setRestoreEpoch((n) => n + 1);
    }, []),
  );

  const applyLoadedPlan = useCallback(
    (plan: PrepPlan, running: boolean, index = 0, saveSuccessAtLoad?: number): PrepPlan => {
      const projected = exposePlanWithRetry(plan, saveSuccessAtLoad);
      setIsBuilding(true);
      applyRunState(running, index, projected.items.length);
      return projected;
    },
    [exposePlanWithRetry, applyRunState],
  );

  const loadPlan = useCallback(
    async (planId: string): Promise<PrepPlan | null> => {
      const selection = ++explicitLoadRef.current;
      const scope = saveScopeRef.current;
      const saveSuccessAtLoad = saveSuccessGenRef.current;
      let plan: PrepPlan | null;
      try {
        plan = await repo.get(planId);
      } catch {
        if (selection === explicitLoadRef.current) {
          toastRef.current.push("Couldn't open that plan. Check your connection.", 'bad');
        }
        return null;
      }
      if (selection !== explicitLoadRef.current || scope !== saveScopeRef.current) return null;
      if (!plan) {
        toastRef.current.push("Couldn't open that plan. It may have been deleted.", 'bad');
        return null;
      }
      if (repo === cloudPlanRepository && userId && plan.ownerProfileId === userId) {
        claimLegacyPlanActivePointer(userId, plan.id);
      }
      // Keep the stored run position when re-opening the same plan so a later
      // resume continues where the last run stopped. Without one (the hub
      // closes the plan and clears it), start at the first step still to do:
      // index 0 sent "Resume" back to a problem the learner already finished.
      const stored = activePointer.read();
      const steps = projectPlanRef.current(plan).items;
      const firstTodo = nextIncompleteIndex(
        steps.map((item) => item.itemId),
        new Set(steps.filter((item) => item.completed).map((item) => item.itemId)),
        -1,
      );
      const index = restoreIndex(
        stored?.planId === plan.id ? stored.index : (firstTodo ?? 0),
        plan.items.length,
        false,
      );
      const projected = applyLoadedPlan(plan, false, index, saveSuccessAtLoad);
      writePointer({ planId: plan.id, running: false, index });
      return projected;
    },
    [repo, userId, applyLoadedPlan, writePointer, activePointer, saveScopeRef, saveSuccessGenRef],
  );

  const clearActivePlanState = useCallback(() => {
    setActivePlan(null);
    rawActivePlanRef.current = null;
    setItemIds([]);
    setCompleted(new Set());
    setIsBuilding(false);
    resetRunner();
  }, [rawActivePlanRef, resetRunner]);

  const closePlan = useCallback(
    (opts?: { deleted?: boolean }) => {
      explicitLoadRef.current += 1;
      // A deleted plan's queued completion has nowhere to land. Flushing it only
      // reported a failed save for the plan the learner just removed.
      if (opts?.deleted) clearDeletedPlanSaves();
      void flushSave();
      clearActivePlanState();
      clearPointer();
    },
    [clearDeletedPlanSaves, flushSave, clearActivePlanState, clearPointer],
  );

  // Sign-out does not remount the workspace. Without this the previous
  // account's plan, completion and running bar stayed on screen for whoever
  // used the tab next, and their first Next/Stop rewrote the pointer with it.
  const planOwner = !authLoading && userId && !isAnonymous ? userId : null;
  const planOwnerRef = useRef(planOwner);
  useEffect(() => {
    if (authLoading) return;
    const previous = planOwnerRef.current;
    planOwnerRef.current = planOwner;
    // Guest to account keeps the plan: guest data migrates on sign-in.
    if (previous === null || previous === planOwner) return;
    explicitLoadRef.current += 1;
    // The session that owned a queued save is gone; sending it would only 401.
    resetSaveState();
    clearActivePlanState();
    restoredForRepoRef.current = null;
  }, [authLoading, planOwner, resetSaveState, clearActivePlanState]);

  const previousRepoRef = useRef(repo);
  useEffect(() => {
    if (previousRepoRef.current === repo) return;
    previousRepoRef.current = repo;
    explicitLoadRef.current += 1;
    resetSaveState();
    clearActivePlanState();
    restoredForRepoRef.current = null;
  }, [repo, resetSaveState, clearActivePlanState]);

  useEffect(() => {
    restoreCloudRetries();
  }, [restoreCloudRetries, identityEpoch]);

  // Restore a previously-active plan once auth is known, and again when the
  // backing repo flips (guest → cloud after entitlement) so the first failed
  // guest lookup cannot permanently block a cloud restore.
  useEffect(() => {
    if (authLoading) return;
    if (restoredForRepoRef.current === repo) return;
    const stored = activePointer.read();
    if (!stored) {
      restoredForRepoRef.current = repo;
      return;
    }
    const restoreGen = ++restoreGenRef.current;
    const isRestoreStale = () => restoreGenRef.current !== restoreGen;
    const startedAt = explicitLoadRef.current;
    void (async () => {
      let plan: PrepPlan | null;
      const saveSuccessAtLoad = saveSuccessGenRef.current;
      try {
        plan = await repo.get(stored.planId);
      } catch {
        // Transport failure, not a missing plan. Keep the pointer and leave the
        // restore unmarked so the next repo flip / reload can try again.
        return;
      }
      if (isRestoreStale()) return;
      // An explicit open/close landed while this was in flight — the learner's
      // choice wins, and the restore is done either way.
      if (explicitLoadRef.current !== startedAt) {
        restoredForRepoRef.current = repo;
        return;
      }
      if (!plan) {
        // Guest local ids are not cloud absences — migrateGuestData may still
        // remap the pointer. Clearing here races that upload and drops the plan.
        if (repo === cloudPlanRepository && isLocalId(stored.planId)) {
          const guestPlan = await guestPlanRepository.get(stored.planId);
          if (isRestoreStale() || explicitLoadRef.current !== startedAt) return;
          if (guestPlan) {
            applyLoadedPlan(guestPlan, stored.running, stored.index, saveSuccessAtLoad);
          }
          // Leave restore unmarked so a post-migration remap can retry on cloud.
          return;
        }
        restoredForRepoRef.current = repo;
        // Only clear the pointer when this repo is definitive — a miss on the
        // guest store must not erase a cloud plan id before entitlement lands.
        if (repo === cloudPlanRepository) clearPointer();
        return;
      }
      restoredForRepoRef.current = repo;
      if (repo === cloudPlanRepository && userId && plan.ownerProfileId === userId) {
        claimLegacyPlanActivePointer(userId, plan.id);
      }
      // Practice is open to guests — resume a persisted RUNNING pointer the same
      // way as for a signed-in account (guest data stays on localStorage until
      // migration after sign-in).
      applyLoadedPlan(plan, stored.running, stored.index, saveSuccessAtLoad);
    })();
    return () => {
      restoreGenRef.current += 1;
    };
  }, [
    authLoading,
    repo,
    userId,
    applyLoadedPlan,
    restoreEpoch,
    clearPointer,
    activePointer,
    saveSuccessGenRef,
  ]);

  useEffect(() => {
    const rawPlan = rawActivePlanRef.current;
    if (rawPlan?.sourceTemplateId === FREE_PRACTICE_TEMPLATE_ID) exposePlanWithRetry(rawPlan);
  }, [projectPlan, exposePlanWithRetry, rawActivePlanRef]);

  const toggleComplete = useCallback(
    (itemId: string) => {
      if (!activePlan) return;
      // The queued payload is newer than this closure when two toggles land in
      // one turn; otherwise `completed` is the committed set. A payload still
      // queued for the previously open plan says nothing about this one.
      const queued = getPendingForPlan(activePlan.id);
      const next = new Set(queued?.comp ?? completed);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      if (next.has(itemId))
        recordEngagement('plan_item_completed', {
          section: 'plans',
          planId: activePlan.id,
          problemId: itemId,
        });
      setCompleted(next);
      scheduleSave(activePlan, queued?.ids ?? itemIds, next);
    },
    [activePlan, itemIds, completed, getPendingForPlan, scheduleSave],
  );

  const save = useCallback(
    () => savePendingOrActive(activePlan, itemIds, completed),
    [savePendingOrActive, activePlan, itemIds, completed],
  );

  const completedCount = useMemo(
    () => itemIds.filter((id) => completed.has(id)).length,
    [itemIds, completed],
  );

  // The callbacks above close over state and so change identity with it. The
  // published actions forward to the latest ones through a ref, so their own
  // identities never change: a `saving` flip republishes state, not actions.
  const latestActions = useRef<PlanActions>({
    loadPlan,
    closePlan,
    toggleComplete,
    save,
    startRun,
    resumeRun,
    stopRun,
    nextItem,
    prevItem,
    goToItem,
  });
  latestActions.current = {
    loadPlan,
    closePlan,
    toggleComplete,
    save,
    startRun,
    resumeRun,
    stopRun,
    nextItem,
    prevItem,
    goToItem,
  };
  const actions = useMemo<PlanActions>(
    () => ({
      loadPlan: (planId) => latestActions.current.loadPlan(planId),
      closePlan: (opts) => latestActions.current.closePlan(opts),
      toggleComplete: (itemId) => latestActions.current.toggleComplete(itemId),
      save: () => latestActions.current.save(),
      startRun: (index, planId, itemCount) =>
        latestActions.current.startRun(index, planId, itemCount),
      resumeRun: (plan, canOpen) => latestActions.current.resumeRun(plan, canOpen),
      stopRun: (finished) => latestActions.current.stopRun(finished),
      nextItem: () => latestActions.current.nextItem(),
      prevItem: () => latestActions.current.prevItem(),
      goToItem: (index) => latestActions.current.goToItem(index),
    }),
    [],
  );

  const runState = useMemo<PlanRunState>(
    () => ({
      isBuilding: planVisible && isBuilding,
      isRunning: planVisible && isRunning,
      itemIds: planVisible ? itemIds : hiddenItemIds.current,
      runnerIndex: planVisible ? runnerIndex : 0,
    }),
    [planVisible, isBuilding, isRunning, itemIds, runnerIndex],
  );

  // Pagination outside this provider (sidebar, dialogs, pure pager resolvers)
  // reads the loaded plan from a module store and steps a run through it.
  // Ids go out as catalog ids — the ones the open item carries — with the
  // plan's own ids alongside, index for index, for ticks and run steps.
  // Hidden while identity is verified or an account switch settles, like `value`.
  const activePlanId = planVisible ? (activePlan?.id ?? null) : null;
  const activePlanTitle = activePlan?.title ?? '';
  const isFreePractice = activePlan?.sourceTemplateId === FREE_PRACTICE_TEMPLATE_ID;
  const scopeItemIds = useMemo(
    () => itemIds.map((id) => catalog.getItem(id)?.id ?? id),
    [catalog, itemIds],
  );
  const scopeCompleted = useMemo(
    () => new Set([...completed].map((id) => catalog.getItem(id)?.id ?? id)),
    [catalog, completed],
  );
  useEffect(() => {
    publishPlanScope(
      activePlanId
        ? {
            planId: activePlanId,
            isFreePractice,
            title: activePlanTitle,
            itemIds: scopeItemIds,
            planItemIds: itemIds,
            completed: scopeCompleted,
            running: isRunning,
            runnerIndex,
          }
        : null,
      runtime,
    );
  }, [
    activePlanId,
    isFreePractice,
    activePlanTitle,
    itemIds,
    scopeItemIds,
    scopeCompleted,
    isRunning,
    runnerIndex,
    runtime,
  ]);
  useEffect(() => {
    registerPlanRunStepper(actions.goToItem, runtime);
    return () => {
      registerPlanRunStepper(null, runtime);
      // Pages outside the studio (the Memory House) keep walking the last
      // plan's set and its ticks — ticks only change in here — but no run.
      settlePlanScope(runtime);
    };
  }, [actions, runtime]);

  const value = useMemo<PlanBuilderApi>(
    () => ({
      activePlan: planVisible ? activePlan : null,
      itemIds: planVisible ? itemIds : hiddenItemIds.current,
      completed: planVisible ? completed : hiddenCompleted.current,
      completedCount: planVisible ? completedCount : 0,
      isBuilding: planVisible && isBuilding,
      isRunning: planVisible && isRunning,
      runnerIndex: planVisible ? runnerIndex : 0,
      runStartedAt: planVisible ? runStartedAt : null,
      repo,
      saving: planVisible && saving,
      ...actions,
    }),
    [
      planVisible,
      activePlan,
      itemIds,
      completed,
      completedCount,
      isBuilding,
      isRunning,
      runnerIndex,
      runStartedAt,
      repo,
      saving,
      actions,
    ],
  );

  return (
    <PlanActionsContext.Provider value={actions}>
      <PlanRunStateContext.Provider value={runState}>
        <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
      </PlanRunStateContext.Provider>
    </PlanActionsContext.Provider>
  );
}
