import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import type { PrepPlan } from '../data/prepPlansApi';
import {
  cloudPlanRepository,
  PlanNotFoundError,
  type PlansRepository,
} from '../data/planRepository';
import { planCompletionDelta } from './planCompletionDelta';
import {
  clearPlanSaveRetryIfMatched,
  listPlanSaveRetries,
  readPlanSaveRetry,
  writePlanSaveRetry,
  type PlanSaveSnapshot,
} from './planSaveRetryStorage';
import {
  DEBOUNCE_MS,
  sameIds,
  sameSet,
  type CompletionOverlay,
  type ConfirmedPlanSave,
  type PendingPlanSave,
  type PlanAudience,
  type RetryPlanSave,
} from './planContextHelpers';

type ToastApi = {
  push: (message: string, tone?: 'good' | 'bad') => void;
};

export interface UsePlanSaveQueueOptions {
  repo: PlansRepository;
  userId: string | null;
  isAnonymous: boolean;
  identityEpoch: number;
  authLoading: boolean;
  projectPlanRef: MutableRefObject<(plan: PrepPlan) => PrepPlan>;
  toastRef: MutableRefObject<ToastApi>;
  audienceRef: MutableRefObject<PlanAudience>;
  activeAudienceRef: MutableRefObject<PlanAudience | null>;
  explicitLoadRef: MutableRefObject<number>;
  setActivePlan: Dispatch<SetStateAction<PrepPlan | null>>;
  setItemIds: Dispatch<SetStateAction<string[]>>;
  setCompleted: Dispatch<SetStateAction<Set<string>>>;
}

export function usePlanSaveQueue({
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
}: UsePlanSaveQueueOptions) {
  const [saving, setSaving] = useState(false);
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

  const exposePlan = useCallback(
    (rawPlan: PrepPlan, overlay?: CompletionOverlay): PrepPlan => {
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
    },
    [activeAudienceRef, audienceRef, projectPlanRef, setActivePlan, setItemIds, setCompleted],
  );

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
    [repo, userId, exposePlan, explicitLoadRef, toastRef],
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

  const clearDeletedPlanSaves = useCallback(() => {
    const closingId = rawActivePlanRef.current?.id;
    if (!closingId) return;
    if (pendingSave.current?.plan.id === closingId) pendingSave.current = null;
    const queueKey = JSON.stringify([saveScopeRef.current, closingId]);
    retrySavesRef.current.delete(queueKey);
    unsettledSaveRef.current.delete(queueKey);
    confirmedSavesRef.current.delete(queueKey);
  }, []);

  const resetSaveState = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = null;
    pendingSave.current = null;
    retrySavesRef.current.clear();
    confirmedSavesRef.current.clear();
    unsettledSaveRef.current.clear();
    rawActivePlanRef.current = null;
  }, []);

  const getPendingForPlan = useCallback((planId: string): PendingPlanSave | null => {
    return pendingSave.current?.plan.id === planId ? pendingSave.current : null;
  }, []);

  const savePendingOrActive = useCallback(
    async (activePlan: PrepPlan | null, itemIds: string[], completed: Set<string>) => {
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
    },
    [doSave],
  );

  const restoredRetriesForScopeRef = useRef<string | null>(null);
  const restoreCloudRetries = useCallback(() => {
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
  }, [authLoading, repo, userId, flushSave]);
  void identityEpoch;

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

  return {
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
  };
}
