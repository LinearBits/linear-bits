import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasFeature } from '@/platform/api/billingApi';
import { useAuth } from '@/platform/session/authContext';
import { recordEngagement } from '@/lib/analytics/engagement';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useToast } from '@/shell/ToastProvider';
import { useCatalog } from '@/content/catalogLive';
import type { ActivePlanState } from '@/domain/learn/ports';
import { useGuestMigrationRefresh } from '@/hooks/useGuestMigrationRefresh';
import { isLocalId } from '@/store/guestPersistence/localId';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import { claimGuestPrepPlans, listMigratableGuestPrepPlans } from '@/store/guestPersistence';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import type { PrepPlan } from './data/prepPlansApi';
import { FREE_PRACTICE_TEMPLATE_ID, projectFreePracticePlan } from './data/freePracticeProjection';
import {
  cloudPlanRepository,
  devicePlanRepositoryFor,
  guestPlanRepository,
  PlanNotFoundError,
  type PlansRepository,
} from './data/planRepository';
import {
  clampPlanRunnerIndex,
  claimLegacyPlanActivePointer,
  createAccountPlanActivePointer,
  planActivePointer,
  restorePlanRunnerIndex,
} from '@/store/study/planActivePointer';
import { planCompletionDelta } from './planState/planCompletionDelta';
import {
  clearPlanSaveRetryIfMatched,
  listPlanSaveRetries,
  readPlanSaveRetry,
  writePlanSaveRetry,
  type PlanSaveSnapshot,
} from './planState/planSaveRetryStorage';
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
import {
  DEBOUNCE_MS,
  createUnconfirmedPlanRepository,
  sameIds,
  samePointer,
  sameSet,
  type CompletionOverlay,
  type ConfirmedPlanSave,
  type PendingPlanSave,
  type PlanAudience,
  type RetryPlanSave,
} from './planState/planContextHelpers';
import {
  publishPlanRunning,
  publishPlanScope,
  registerPlanRunStepper,
  settlePlanScope,
} from '@/store/study/planRunSignal';
import { subscribeStopPlanRun } from '@/store/learn/planRunStop';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import { nextIncompleteIndex, nextReachableIndex } from './planRunAdvance';

export { useOptionalPlan, usePlan, usePlanActions, usePlanRunState, type PlanBuilderApi };

const clampIndex = clampPlanRunnerIndex;
const restoreIndex = restorePlanRunnerIndex;

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PlanProvider({ children }: { children: ReactNode }) {
  const { loading: authLoading, userId, isAnonymous, identityEpoch, profile } = useAuth();
  const { can, catalog: billingCatalog } = useEntitlements();
  const billing = useOptionalEntitlements();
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
  // Three homes for a plan. Pro saving to the account: the account. A signed-in
  // account that keeps learning on this device (Free, or Pro by choice): this
  // browser, claimed by the account, so `migrateGuestData` carries it up when
  // it saves to the account. Signed out: this browser as a guest's, so
  // completion survives a reload and the next sign-in can carry it up.
  const signedIn = !!userId && !isAnonymous;
  const keepOnDevice = useLearningStorageMode(signedIn ? userId : null) === 'device';
  // A failed billing read answers `can()` as Free. The signed-in profile may
  // still name the plan; failing that, the home confirmed earlier this session
  // stands, and with neither the plans stay unlisted until billing answers.
  const planUnread = signedIn && billing?.meError === true;
  const entitled =
    can('personalization') ||
    (planUnread &&
      hasFeature(
        profile?.plan_id,
        profile?.subscription_status,
        'personalization',
        false,
        billingCatalog,
        profile?.current_period_end,
      ));
  const confirmedHome = useRef<{ userId: string; entitled: boolean } | null>(null);
  if (signedIn && userId && !planUnread && (!billing || billing.me || billing.meHidden)) {
    confirmedHome.current = { userId, entitled };
  }
  const lastHome = confirmedHome.current?.userId === userId ? confirmedHome.current : null;
  const planUnconfirmed = planUnread && !entitled && !keepOnDevice && lastHome === null;
  const savesPlans = (entitled || (planUnread && lastHome?.entitled === true)) && !keepOnDevice;
  const recheckPlanRef = useRef(billing?.refresh);
  recheckPlanRef.current = billing?.refresh;
  const unconfirmedRepo = useMemo(
    () =>
      planUnconfirmed
        ? createUnconfirmedPlanRepository(async () => recheckPlanRef.current?.())
        : null,
    [planUnconfirmed],
  );
  useEffect(() => {
    if (!signedIn || !userId || savesPlans) return;
    claimGuestPrepPlans(userId);
    const guestRun = planActivePointer.read();
    if (guestRun && listMigratableGuestPrepPlans(userId).some((p) => p.id === guestRun.planId)) {
      claimLegacyPlanActivePointer(userId, guestRun.planId);
    }
  }, [signedIn, userId, savesPlans]);
  const deviceRepo = useMemo(
    () => (signedIn && userId && !savesPlans ? devicePlanRepositoryFor(userId) : null),
    [signedIn, userId, savesPlans],
  );
  const repo = !signedIn
    ? guestPlanRepository
    : savesPlans
      ? cloudPlanRepository
      : (unconfirmedRepo ?? deviceRepo ?? guestPlanRepository);
  const accountPointer = useMemo(
    () => (userId ? createAccountPlanActivePointer(userId) : null),
    [userId],
  );
  const activePointer =
    repo === guestPlanRepository || !accountPointer ? planActivePointer : accountPointer;

  const [activePlan, setActivePlan] = useState<PrepPlan | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [isBuilding, setIsBuilding] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runnerIndex, setRunnerIndex] = useState(0);
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const audienceRef = useRef<PlanAudience>({ repo, userId, isAnonymous });
  audienceRef.current = { repo, userId, isAnonymous };
  const activeAudienceRef = useRef<PlanAudience | null>(null);
  const hiddenItemIds = useRef<string[]>([]);
  const hiddenCompleted = useRef(new Set<string>());
  // The previous account's plan stays in state until its reset effect runs.
  const planVisible =
    !authLoading &&
    activePlan !== null &&
    activeAudienceRef.current?.repo === repo &&
    activeAudienceRef.current?.userId === userId &&
    activeAudienceRef.current?.isAnonymous === isAnonymous;

  // Chrome above this provider (the app sidebar) cannot read `usePlan`; it
  // listens for the run on a module store, cleared when the provider leaves.
  useEffect(() => {
    publishPlanRunning(planVisible && isRunning);
    return () => publishPlanRunning(false);
  }, [planVisible, isRunning]);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rawActivePlanRef = useRef<PrepPlan | null>(null);
  // Holds the latest un-flushed save payload while the debounce is pending.
  const pendingSave = useRef<PendingPlanSave | null>(null);
  const retrySavesRef = useRef(new Map<string, RetryPlanSave>());
  const confirmedSavesRef = useRef(new Map<string, ConfirmedPlanSave>());
  const saveSuccessGenRef = useRef(0);
  /**
   * Items sent in a save whose response has not been adopted as the baseline —
   * see `planCompletionDelta`.
   */
  const unsettledSaveRef = useRef(new Map<string, Set<string>>());
  /** Monotonic save generation — stale responses must not overwrite newer state. */
  const saveGenRef = useRef(0);
  const saveScopeRef = useRef('');
  saveScopeRef.current = JSON.stringify([repo.kind, userId, isAnonymous, identityEpoch]);
  const retryOwnerRef = useRef<string | null>(null);
  retryOwnerRef.current = repo === cloudPlanRepository ? userId : null;
  const saveQueueRef = useRef(new Map<string, Promise<void>>());
  /** Repo identity used for the last successful restore (guest vs cloud). */
  const restoredForRepoRef = useRef<PlansRepository | null>(null);
  /**
   * Bumped by every explicit open/close. The boot restore resolves async, so
   * without this its plan lands on top of one the learner just chose — now
   * reachable the moment the app paints, since the sidebar lists plans.
   */
  const explicitLoadRef = useRef(0);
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

  const exposePlan = useCallback((rawPlan: PrepPlan, overlay?: CompletionOverlay): PrepPlan => {
    rawActivePlanRef.current = rawPlan;
    activeAudienceRef.current = audienceRef.current;
    const base = projectPlanRef.current(rawPlan);
    const projected = overlay?.ids.size
      ? {
          ...base,
          items: base.items.map((item) =>
            overlay.ids.has(item.itemId)
              ? { ...item, completed: overlay.completed.has(item.itemId) }
              : item,
          ),
        }
      : base;
    setActivePlan(projected);
    // A save echoes the same membership back; keeping the old identities lets
    // everything memoized on them (run state, tables, counts) stay put.
    const nextIds = projected.items.map((item) => item.itemId);
    setItemIds((prev) => (sameIds(prev, nextIds) ? prev : nextIds));
    const nextCompleted = new Set(
      projected.items.filter((item) => item.completed).map((item) => item.itemId),
    );
    setCompleted((prev) => (sameSet(prev, nextCompleted) ? prev : nextCompleted));
    return projected;
  }, []);

  const exposePlanWithRetry = useCallback(
    (plan: PrepPlan, saveSuccessAtLoad?: number): PrepPlan => {
      const retryKey = JSON.stringify([saveScopeRef.current, plan.id]);
      const retry = retrySavesRef.current.get(retryKey);
      const unsettled = unsettledSaveRef.current.get(retryKey);
      const owner = retryOwnerRef.current;
      const stored = owner ? readPlanSaveRetry(owner, plan.id) : null;
      const touched =
        unsettled ??
        (stored
          ? new Set([...stored.delta.completedAdd, ...stored.delta.completedRemove])
          : undefined);
      const desired = retry?.comp ?? stored?.completed;
      const confirmed = confirmedSavesRef.current.get(retryKey);
      if (!retry && !stored && confirmed) {
        const byId = new Map(plan.items.map((item) => [item.itemId, item.completed]));
        if (
          saveSuccessAtLoad === undefined ||
          confirmed.sequence <= saveSuccessAtLoad ||
          [...confirmed.ids].every(
            (id) => !byId.has(id) || byId.get(id) === confirmed.completed.has(id),
          )
        ) {
          confirmedSavesRef.current.delete(retryKey);
        } else {
          return exposePlan(plan, confirmed);
        }
      }
      return exposePlan(
        plan,
        touched && desired ? { ids: touched, completed: desired } : undefined,
      );
    },
    [exposePlan],
  );

  useGuestMigrationRefresh(
    useCallback(() => {
      restoredForRepoRef.current = null;
      setRestoreEpoch((n) => n + 1);
    }, []),
  );

  const doSave = useCallback(
    async (
      plan: PlanSaveSnapshot,
      _ids: string[],
      comp: Set<string>,
      /** Pending payload identity — only clear pendingSave when it still matches. */
      pendingRef?: PendingPlanSave | null,
    ) => {
      const gen = ++saveGenRef.current;
      const selection = explicitLoadRef.current;
      const scope = saveScopeRef.current;
      const queueKey = JSON.stringify([scope, plan.id]);
      const previousSave = saveQueueRef.current.get(queueKey);
      let releaseSave!: () => void;
      const finished = new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
      saveQueueRef.current.set(queueKey, finished);
      setSaving(true);
      let failed = false;
      let missing = false;
      let delta: ReturnType<typeof planCompletionDelta> = { completedAdd: [], completedRemove: [] };
      try {
        // Plan content (title/notes/items) is frozen from the template snapshot.
        // Learners may only persist completion progress.
        const rawPlan = rawActivePlanRef.current?.id === plan.id ? rawActivePlanRef.current : plan;
        const visibleIds = new Set(plan.items.map((item) => item.itemId));
        // Only what changed since this tab last heard from the server — a whole
        // completed set built from an old copy erases other devices' progress.
        const unsettled = unsettledSaveRef.current.get(queueKey);
        delta = planCompletionDelta(rawPlan.items, visibleIds, comp, unsettled);
        unsettledSaveRef.current.set(
          queueKey,
          new Set([...(unsettled ?? []), ...delta.completedAdd, ...delta.completedRemove]),
        );
        const newerPendingBeforeSend =
          pendingSave.current?.plan.id === plan.id && pendingSave.current !== pendingRef;
        if (repo === cloudPlanRepository && userId && !newerPendingBeforeSend) {
          writePlanSaveRetry(userId, plan, comp, delta);
        }
        // The server applies completion deltas in arrival order. Keep requests
        // for one plan in click order so a late first save cannot undo the last click.
        if (previousSave) await previousSave;
        if (saveScopeRef.current !== scope) return;
        const updated = await repo.update(plan.id, delta);
        if (updated) {
          const newerPending =
            pendingSave.current?.plan.id === plan.id && pendingSave.current !== pendingRef;
          if (saveQueueRef.current.get(queueKey) === finished && !newerPending) {
            retrySavesRef.current.delete(queueKey);
            unsettledSaveRef.current.delete(queueKey);
            if (saveScopeRef.current === scope) {
              const ids = new Set([...delta.completedAdd, ...delta.completedRemove]);
              if (ids.size) {
                confirmedSavesRef.current.set(queueKey, {
                  ids,
                  completed: new Set(comp),
                  sequence: ++saveSuccessGenRef.current,
                });
              } else confirmedSavesRef.current.delete(queueKey);
              if (repo === cloudPlanRepository && userId) {
                clearPlanSaveRetryIfMatched(userId, plan.id, delta);
              }
            }
          }
          // A newer save or a different selection must keep the learner's local choice.
          if (
            gen !== saveGenRef.current ||
            selection !== explicitLoadRef.current ||
            saveScopeRef.current !== scope ||
            rawActivePlanRef.current?.id !== plan.id
          )
            return;
          if (newerPending) {
            // The queued payload was built before this response. Sent as is
            // against the new baseline, anything another device completed in
            // the meantime would read as a removal. Rebase it: the items the
            // learner touched keep their local choice, the rest take the server's.
            const queued = pendingSave.current;
            const baseline = rawActivePlanRef.current;
            if (queued && baseline && queued.plan.id === plan.id) {
              const touched = new Set(unsettledSaveRef.current.get(queueKey));
              for (const item of baseline.items) {
                if (queued.comp.has(item.itemId) !== item.completed) touched.add(item.itemId);
              }
              const rebased = exposePlan(updated, { ids: touched, completed: queued.comp });
              pendingSave.current = {
                ...queued,
                comp: new Set(
                  rebased.items.filter((item) => item.completed).map((item) => item.itemId),
                ),
              };
            } else rawActivePlanRef.current = updated;
          } else exposePlan(updated);
        } else failed = saveScopeRef.current === scope;
      } catch (error) {
        if (error instanceof PlanNotFoundError) missing = saveScopeRef.current === scope;
        else failed = saveScopeRef.current === scope;
      } finally {
        const laterSave = saveQueueRef.current.get(queueKey) !== finished;
        if (!laterSave) saveQueueRef.current.delete(queueKey);
        releaseSave();
        if (gen === saveGenRef.current) {
          setSaving(false);
          // Edits during flight re-merge into pendingSave without bumping gen — only
          // drop pending when this save still owns the queued payload.
          if (!failed && pendingRef !== undefined && pendingSave.current === pendingRef) {
            pendingSave.current = null;
          }
        }
        if (failed && !laterSave && saveScopeRef.current === scope) {
          const queued = pendingSave.current;
          if (!queued || queued.plan.id !== plan.id) {
            retrySavesRef.current.set(queueKey, { plan, ids: _ids, comp });
          }
        }
        if (missing && !laterSave && saveScopeRef.current === scope) {
          const queued = pendingSave.current;
          if (!queued || queued.plan.id !== plan.id) {
            retrySavesRef.current.delete(queueKey);
            unsettledSaveRef.current.delete(queueKey);
            if (repo === cloudPlanRepository && userId) {
              clearPlanSaveRetryIfMatched(userId, plan.id, delta);
            }
          }
        }
      }
      if (failed) toastRef.current.push("Couldn't save plan changes. Try again.", 'bad');
      if (missing) toastRef.current.push('Plan no longer exists. Completion was not saved.', 'bad');
    },
    [repo, userId, exposePlan],
  );

  const scheduleSave = useCallback(
    (plan: PrepPlan, ids: string[], comp: Set<string>) => {
      const scope = saveScopeRef.current;
      const queueKey = JSON.stringify([scope, plan.id]);
      retrySavesRef.current.delete(queueKey);
      confirmedSavesRef.current.delete(queueKey);
      const timerPending = debounceTimer.current !== null;
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      // A payload still debounced for the previously open plan is sent now.
      // Merging it into this plan's payload dropped that plan's last edits. One
      // already in flight owns its own request and is only let go of here.
      const queued = pendingSave.current;
      if (queued && queued.plan.id !== plan.id) {
        pendingSave.current = null;
        const queuedKey = JSON.stringify([scope, queued.plan.id]);
        if (timerPending || !saveQueueRef.current.has(queuedKey)) {
          void doSave(queued.plan, queued.ids, queued.comp);
        }
      }
      // Always merge into the pending payload so a later rename/notes edit cannot
      // flush a stale `completed` Set captured by an earlier closure.
      const prev = pendingSave.current;
      pendingSave.current = {
        plan: { ...(prev?.plan ?? plan), ...plan },
        ids,
        comp,
      };
      if (repo === cloudPlanRepository && userId) {
        const rawPlan = rawActivePlanRef.current?.id === plan.id ? rawActivePlanRef.current : plan;
        const delta = planCompletionDelta(
          rawPlan.items,
          new Set(plan.items.map((item) => item.itemId)),
          comp,
          unsettledSaveRef.current.get(queueKey),
        );
        writePlanSaveRetry(userId, plan, comp, delta);
      }
      debounceTimer.current = setTimeout(() => {
        debounceTimer.current = null;
        const pending = pendingSave.current;
        if (!pending) return;
        void doSave(pending.plan, pending.ids, pending.comp, pending);
      }, DEBOUNCE_MS);
    },
    [doSave, repo, userId],
  );

  /** Flush pending edits and retry saves that failed after their plan closed. */
  const flushSave = useCallback(async () => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
    const retries = [...retrySavesRef.current.values()];
    retrySavesRef.current.clear();
    const pending = pendingSave.current;
    pendingSave.current = null;
    const saves = retries.map((save) => doSave(save.plan, save.ids, save.comp));
    if (pending) saves.push(doSave(pending.plan, pending.ids, pending.comp));
    if (saves.length) await Promise.all(saves);
  }, [doSave]);

  const applyLoadedPlan = useCallback(
    (plan: PrepPlan, running: boolean, index = 0, saveSuccessAtLoad?: number): PrepPlan => {
      const projected = exposePlanWithRetry(plan, saveSuccessAtLoad);
      setIsBuilding(true);
      const nextRunning = running && projected.items.length > 0;
      setIsRunning(nextRunning);
      setRunStartedAt(nextRunning ? Date.now() : null);
      setRunnerIndex(restoreIndex(index, projected.items.length, nextRunning));
      return projected;
    },
    [exposePlanWithRetry],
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
    [repo, userId, applyLoadedPlan, writePointer, activePointer],
  );

  const closePlan = useCallback(
    (opts?: { deleted?: boolean }) => {
      explicitLoadRef.current += 1;
      // A deleted plan's queued completion has nowhere to land. Flushing it only
      // reported a failed save for the plan the learner just removed.
      const closingId = rawActivePlanRef.current?.id;
      if (opts?.deleted && closingId) {
        if (pendingSave.current?.plan.id === closingId) pendingSave.current = null;
        const queueKey = JSON.stringify([saveScopeRef.current, closingId]);
        retrySavesRef.current.delete(queueKey);
        unsettledSaveRef.current.delete(queueKey);
        confirmedSavesRef.current.delete(queueKey);
      }
      void flushSave();
      setActivePlan(null);
      rawActivePlanRef.current = null;
      setItemIds([]);
      setCompleted(new Set());
      setIsBuilding(false);
      setIsRunning(false);
      setRunStartedAt(null);
      setRunnerIndex(0);
      clearPointer();
    },
    [flushSave, clearPointer],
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
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = null;
    pendingSave.current = null;
    retrySavesRef.current.clear();
    confirmedSavesRef.current.clear();
    unsettledSaveRef.current.clear();
    setActivePlan(null);
    rawActivePlanRef.current = null;
    setItemIds([]);
    setCompleted(new Set());
    setIsBuilding(false);
    setIsRunning(false);
    setRunStartedAt(null);
    setRunnerIndex(0);
    restoredForRepoRef.current = null;
  }, [authLoading, planOwner]);

  const previousRepoRef = useRef(repo);
  useEffect(() => {
    if (previousRepoRef.current === repo) return;
    previousRepoRef.current = repo;
    explicitLoadRef.current += 1;
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = null;
    pendingSave.current = null;
    retrySavesRef.current.clear();
    confirmedSavesRef.current.clear();
    unsettledSaveRef.current.clear();
    setActivePlan(null);
    rawActivePlanRef.current = null;
    setItemIds([]);
    setCompleted(new Set());
    setIsBuilding(false);
    setIsRunning(false);
    setRunStartedAt(null);
    setRunnerIndex(0);
    restoredForRepoRef.current = null;
  }, [repo]);

  const restoredRetriesForScopeRef = useRef<string | null>(null);
  useEffect(() => {
    if (authLoading || repo !== cloudPlanRepository || !userId) return;
    const scope = saveScopeRef.current;
    if (restoredRetriesForScopeRef.current === scope) return;
    restoredRetriesForScopeRef.current = scope;
    const retries = listPlanSaveRetries(userId);
    for (const retry of retries) {
      const key = JSON.stringify([scope, retry.plan.id]);
      retrySavesRef.current.set(key, {
        plan: retry.plan,
        ids: retry.plan.items.map((item) => item.itemId),
        comp: retry.completed,
      });
      unsettledSaveRef.current.set(
        key,
        new Set([...retry.delta.completedAdd, ...retry.delta.completedRemove]),
      );
    }
    if (retries.length) void flushSave();
  }, [authLoading, repo, userId, identityEpoch, flushSave]);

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
    let cancelled = false;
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
      if (cancelled) return;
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
          if (cancelled || explicitLoadRef.current !== startedAt) return;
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
      cancelled = true;
    };
  }, [authLoading, repo, userId, applyLoadedPlan, restoreEpoch, clearPointer, activePointer]);

  useEffect(() => {
    const rawPlan = rawActivePlanRef.current;
    if (rawPlan?.sourceTemplateId === FREE_PRACTICE_TEMPLATE_ID) exposePlanWithRetry(rawPlan);
  }, [projectPlan, exposePlanWithRetry]);

  // Flush pending edits when the provider unmounts (best-effort).
  const flushSaveRef = useRef(flushSave);
  flushSaveRef.current = flushSave;
  useEffect(
    () => () => {
      void flushSaveRef.current();
    },
    [],
  );

  // Unmount alone is too late when the learner closes the tab or backgrounds the
  // app mid-debounce: the provider tears down with the page and the request never
  // leaves. Flushing on pagehide/hide gives the last edits a chance to land.
  useEffect(() => {
    const flushNow = () => {
      void flushSave();
    };
    const stopPageHidden = onPageHidden(flushNow);
    window.addEventListener('online', flushNow);
    return () => {
      stopPageHidden();
      window.removeEventListener('online', flushNow);
    };
  }, [flushSave]);

  const toggleComplete = useCallback(
    (itemId: string) => {
      if (!activePlan) return;
      // The queued payload is newer than this closure when two toggles land in
      // one turn; otherwise `completed` is the committed set. A payload still
      // queued for the previously open plan says nothing about this one.
      const queued = pendingSave.current?.plan.id === activePlan.id ? pendingSave.current : null;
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
    [activePlan, itemIds, completed, scheduleSave],
  );

  const save = useCallback(async () => {
    // Prefer the queued payload over React state: an add/reorder/toggle in the
    // same turn updates `pendingSave` before its `setState` commits, so saving
    // the closure's `itemIds`/`completed` would persist the pre-edit plan.
    const pending = pendingSave.current;
    const plan = pending?.plan ?? activePlan;
    if (!plan) return;
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
    pendingSave.current = null;
    await doSave(plan, pending?.ids ?? itemIds, pending?.comp ?? completed);
  }, [activePlan, itemIds, completed, doSave]);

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
    if (!activePlan) return;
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
  }, [activePlan, itemIds.length, isRunning, runnerIndex, writePointer]);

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
            title: activePlanTitle,
            itemIds: scopeItemIds,
            planItemIds: itemIds,
            completed: scopeCompleted,
            running: isRunning,
            runnerIndex,
          }
        : null,
    );
  }, [
    activePlanId,
    activePlanTitle,
    itemIds,
    scopeItemIds,
    scopeCompleted,
    isRunning,
    runnerIndex,
  ]);
  useEffect(() => {
    registerPlanRunStepper(actions.goToItem);
    return () => {
      registerPlanRunStepper(null);
      // Pages outside the studio (the Memory House) keep walking the last
      // plan's set and its ticks — ticks only change in here — but no run.
      settlePlanScope();
    };
  }, [actions]);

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
