import { planDisplayName } from '@/platform/api/billingApi';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ListOrderedIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CircleIcon,
  LockIcon,
  XIcon,
} from 'lucide-react';
import { PracticeSetNavigator } from './PracticeSetNavigator';
import './practice-runner.css';
import { Meter, Tooltip } from '@linearbits/design/components';
import { useCatalog } from '@/content/catalogLive';
import { isProOnlyProblem } from '@/content/catalogLock';
import { planItemFallbackTitle } from './planItemLabel';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  tokenCount,
  useUnlockOffer,
  type UnlockAsk,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
import { isInteractiveTarget } from '@/lib/utils/keyboard';
import { carryCurrentStage } from '@/store/study/studioStageCarry';
import { overlayOpen } from '@/hooks/useLibraryKeyboard';
import { usePlan } from './PlanContext';
import { FREE_PRACTICE_TEMPLATE_ID } from './data/freePracticeProjection';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestPlanProblemAccess, usePlanProblemAccessRequest } from './planProblemAccessRequest';
import { PlanRunComplete } from './PlanRunComplete';
import { nextIncompleteIndex, nextReachableIndex } from './planRunAdvance';
import { usePlanReachable } from './usePlanReachable';
import { useWorkspaceNavigation } from '@/store/workspace';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';

export function PlanRunner() {
  const runtime = useAppRuntime();
  const {
    activePlan,
    itemIds,
    completed,
    isRunning,
    runnerIndex,
    runStartedAt,
    stopRun,
    nextItem,
    prevItem,
    goToItem,
    startRun,
    toggleComplete,
  } = usePlan();
  const { openProblem, activeItemId, route, problemFocused } = useWorkspaceNavigation();
  const {
    catalog,
    loading: catalogLoading,
    error: catalogError,
    refresh: refreshCatalog,
  } = useCatalog();
  const [queuePlanId, setQueuePlanId] = useState<string | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishElapsedMs, setFinishElapsedMs] = useState<number | null>(null);

  const lockVerdictFor = useCatalogItemVerdict();
  const accessRequest = usePlanProblemAccessRequest();
  const plansAccess = useFeaturePlanAccess('plans');
  const isProPlanRunLocked =
    plansAccess.locked &&
    Boolean(activePlan && activePlan.sourceTemplateId !== FREE_PRACTICE_TEMPLATE_ID);

  const currentId = itemIds[runnerIndex] ?? null;
  const currentItem = currentId ? catalog.getItem(currentId) : null;
  // Plans may store a legacy alias ("prep-sorting-3sum"); the workspace lands
  // on the catalog id it resolves to, so the sync compares against that.
  const currentOpenId = currentItem?.id ?? currentId;
  // A saved plan outlives the content it was built from. A step whose item has
  // left the catalog can never open, and the run would sit on it forever.
  // `isUnknownCatalogItem` waits for a populated catalog, so a cold boot or an
  // API-down session never mistakes "not loaded" for "retired".
  const currentIsRetired = currentId != null && isUnknownCatalogItem(currentId);
  const currentCatalogUnresolved = currentId != null && !currentItem && !currentIsRetired;
  const isCompleted = currentId ? completed.has(currentId) : false;
  const total = itemIds.length;
  // Saved plans may outlive the viewer's entitlement. Keep the step visible,
  // but never treat a locked problem as readable or completable.
  const lockVerdict = currentId ? lockVerdictFor(currentId) : null;
  const locked = Boolean(lockVerdict?.locked || lockVerdict?.reason);
  // The step's own click routes through PlanProblemAccessDialogHost, which
  // offers the spend to anyone whose allowance covers it — so the label has to
  // name the same ask, or it sells an upgrade the click never asks for.
  const tokenAccess = useProblemTokenAccess();
  // The host never sells a Pro-library problem for tokens, so neither does the label.
  const proOnly = isProOnlyProblem(currentItem ?? undefined);
  const lockTargetId = currentId && !proOnly ? tokenAccess.targetIdFor(currentId) : null;
  const lockOffer = useUnlockOffer(
    lockTargetId
      ? {
          action: TOKEN_ACTION_PROBLEM_UNLOCK,
          targetKind: TOKEN_TARGET_PROBLEM,
          targetId: lockTargetId,
        }
      : null,
  );
  const lockAsk: UnlockAsk = proOnly ? 'plan' : !lockOffer.signedIn ? 'sign-in' : lockOffer.ask;
  const lockPrice = lockOffer.cost === null ? null : tokenCount(lockOffer.cost);
  const entitlements = useOptionalEntitlements();
  const planUnread = entitlements?.meError === true && lockOffer.signedIn;
  const planStillUnread = planPayloadUnread(entitlements) && lockOffer.signedIn;
  // A loading or failed wallet answers 'plan' with a balance of 0. A failed
  // plan read does the same. A plan that has not arrived yet looks free, and
  // a token price or "allowance spent" would charge the wrong account.
  const lockHold = planStillUnread
    ? 'checking your plan'
    : lockOffer.walletPending
      ? 'checking your tokens'
      : planUnread
        ? 'we could not confirm your plan'
        : lockOffer.walletKnown
          ? null
          : 'your token balance could not be read';
  // Learning tokens are retired (migration 270): past the spend offer itself,
  // a plan lock names the plan that opens it and never a balance or an allowance.
  // Authored problems are free (migration 464), so a lock that remains is an
  // operator paywall the paid plan opens; name it from the live catalog.
  const lockPlan = planDisplayName('pro');
  const lockedTooltip = planStillUnread
    ? 'Locked — checking your plan. Next still moves on.'
    : lockAsk === 'sign-in'
      ? 'Locked — sign in free to open this problem. Next still moves on.'
      : proOnly && !planUnread
        ? `Locked — ${lockPlan} opens this problem. Next still moves on.`
        : lockAsk === 'token' && lockPrice
          ? `Locked — ${lockPrice} opens this problem whole. Next still moves on.`
          : lockHold
            ? `Locked — ${lockHold}. Next still moves on.`
            : `Locked — ${lockPlan} opens this problem. Next still moves on.`;
  const lockedSpoken = planStillUnread
    ? 'Locked — checking your plan, and this problem cannot be marked done until then'
    : lockAsk === 'sign-in'
      ? 'Locked — this problem needs a free account and cannot be marked done'
      : proOnly && !planUnread
        ? `Locked — this problem needs ${lockPlan} and cannot be marked done without it`
        : lockAsk === 'token' && lockPrice
          ? `Locked — ${lockPrice} opens this problem and it cannot be marked done until then`
          : lockHold
            ? `Locked — ${lockHold}, and this problem cannot be marked done until then`
            : `Locked — this problem needs ${lockPlan} and cannot be marked done without it`;
  // Steps the learner cannot complete (see `planUnreachableIds`) never enter
  // `completed`, so treating them as outstanding parked the run on the first
  // one forever — "Plan complete" was unreachable for any plan containing one.
  const { unreachableIds, reachable } = usePlanReachable();

  // Sync: while running, whenever the current item changes, open it. Gated on
  // isRunning so merely loading a plan into the builder never force-opens a problem.
  //
  // Leaving Studio for the map unmounts the provider without clearing the stored
  // run, so the first sync after a restore would otherwise steal the item the
  // learner just opened from the map. An explicit open wins: pause the run and
  // leave the workspace alone. Later moves are plan-driven (Next/Prev/goToItem)
  // and still navigate.
  const syncedItemId = useRef<string | null>(null);
  const requestedLockKey = useRef<string | null>(null);
  useEffect(() => {
    if (accessRequest === null) requestedLockKey.current = null;
  }, [accessRequest]);
  useEffect(() => {
    if (isRunning && isProPlanRunLocked) stopRun();
  }, [isProPlanRunLocked, isRunning, stopRun]);
  useEffect(() => {
    if (!isRunning || !currentId || isProPlanRunLocked) {
      syncedItemId.current = null;
      requestedLockKey.current = null;
      return;
    }
    // Practice starts a run before its navigation to Studio commits. Once a
    // problem has synced, leaving Studio for the plan page ends the run.
    if (route === 'plans' && syncedItemId.current === null) return;
    if (!problemFocused && route !== 'workspace' && route !== 'interview') {
      stopRun();
      return;
    }
    if (syncedItemId.current === null && activeItemId && activeItemId !== currentOpenId) {
      stopRun();
      return;
    }
    if (currentIsRetired || currentCatalogUnresolved) return;
    if (locked) {
      const key = `${currentId}:${lockVerdict?.reason ?? 'plan'}`;
      if (requestedLockKey.current === key) return;
      requestedLockKey.current = key;
      requestPlanProblemAccess(currentId, lockVerdict?.reason ?? 'plan', runtime);
      return;
    }
    requestedLockKey.current = null;
    if (syncedItemId.current === currentId) return;
    syncedItemId.current = currentId;
    if (activeItemId !== currentOpenId || !problemFocused) openProblem(currentId);
  }, [
    isRunning,
    currentId,
    currentOpenId,
    currentIsRetired,
    currentCatalogUnresolved,
    activeItemId,
    locked,
    lockVerdict?.reason,
    openProblem,
    problemFocused,
    route,
    runtime,
    stopRun,
    isProPlanRunLocked,
  ]);

  // Step over a retired item rather than rewriting the plan: the learner's
  // saved list is theirs, and a problem pulled from the catalog can return.
  useEffect(() => {
    if (!isRunning || !currentIsRetired) return;
    const next =
      nextIncompleteIndex(itemIds, completed, runnerIndex, unreachableIds) ??
      nextReachableIndex(itemIds, runnerIndex, unreachableIds);
    if (next !== null) goToItem(next);
    else stopRun();
  }, [
    isRunning,
    currentIsRetired,
    itemIds,
    completed,
    runnerIndex,
    unreachableIds,
    goToItem,
    stopRun,
  ]);

  useEffect(() => {
    if (!isRunning) {
      setFinishOpen(false);
      setQueuePlanId(null);
    }
  }, [isRunning]);

  const handleNext = useCallback(() => {
    if (runnerIndex >= total - 1) return;
    carryCurrentStage();
    nextItem();
  }, [runnerIndex, total, nextItem]);

  const handlePrev = useCallback(() => {
    if (runnerIndex <= 0) return;
    carryCurrentStage();
    prevItem();
  }, [runnerIndex, prevItem]);

  const handleFirst = useCallback(() => {
    if (runnerIndex <= 0) return;
    carryCurrentStage();
    goToItem(0);
  }, [runnerIndex, goToItem]);

  const handleLast = useCallback(() => {
    if (runnerIndex >= total - 1) return;
    carryCurrentStage();
    goToItem(total - 1);
  }, [runnerIndex, total, goToItem]);

  const handleToggle = useCallback(() => {
    if (!currentId || locked || currentIsRetired || currentCatalogUnresolved) return;
    const wasDone = completed.has(currentId);
    toggleComplete(currentId);
    if (wasDone) {
      setFinishOpen(false);
      return;
    }
    const nextCompleted = new Set(completed);
    nextCompleted.add(currentId);
    const nextIdx = nextIncompleteIndex(itemIds, nextCompleted, runnerIndex, unreachableIds);
    if (nextIdx != null) {
      carryCurrentStage();
      goToItem(nextIdx);
      return;
    }
    setFinishElapsedMs(runStartedAt != null ? Date.now() - runStartedAt : null);
    setFinishOpen(true);
  }, [
    currentId,
    locked,
    currentIsRetired,
    currentCatalogUnresolved,
    completed,
    toggleComplete,
    itemIds,
    runnerIndex,
    goToItem,
    runStartedAt,
    unreachableIds,
  ]);

  const handleFinishExit = useCallback(() => {
    setFinishOpen(false);
    stopRun(true);
  }, [stopRun]);

  const handleFinishRestart = useCallback(() => {
    setFinishOpen(false);
    carryCurrentStage();
    startRun(0);
  }, [startRun]);

  // Run-mode keyboard shortcuts. Deliberately uses n/p/d to avoid clashing with
  // the workspace's arrow/space/[ ] bindings (see useWorkspaceKeyboard).
  useEffect(() => {
    if (!isRunning || route === 'plans' || finishOpen || queuePlanId || accessRequest !== null)
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isInteractiveTarget(e.target)) return;
      // A held `d` would mark step after step done; held n/p still step.
      if (e.repeat && (e.key === 'd' || e.key === 'D')) return;
      // The cookie banner and welcome dock stay mounted as non-modal dialogs.
      if (overlayOpen(e.target)) return;
      switch (e.key) {
        case 'n':
        case 'N':
          e.preventDefault();
          handleNext();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          handlePrev();
          break;
        case 'd':
        case 'D':
          e.preventDefault();
          handleToggle();
          break;
        case 'Home':
          e.preventDefault();
          handleFirst();
          break;
        case 'End':
          e.preventDefault();
          handleLast();
          break;
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isRunning,
    route,
    finishOpen,
    queuePlanId,
    accessRequest,
    handleNext,
    handlePrev,
    handleToggle,
    handleFirst,
    handleLast,
  ]);

  if (!isRunning || !activePlan || total === 0 || route === 'plans' || isProPlanRunLocked)
    return null;

  const pct = reachable.pct;
  const problemTitle = currentItem?.title ?? (currentId ? planItemFallbackTitle(currentId) : '');

  return (
    <>
      <nav className="practice-run" aria-label="Active Practice run">
        <button
          className="practice-run__queue-trigger"
          type="button"
          tabIndex={0}
          aria-haspopup="dialog"
          aria-expanded={queuePlanId === activePlan.id}
          aria-label={`Show problem queue for ${activePlan.title}`}
          onClick={() => setQueuePlanId(activePlan.id)}
        >
          <span className="practice-run__symbol">
            <ListOrderedIcon aria-hidden="true" />
          </span>
          <span className="practice-run__identity">
            <span>Problem queue</span>
            <strong>{activePlan.title}</strong>
          </span>
        </button>

        <div className="practice-run__paging">
          <Tooltip label="First problem (Home)">
            <button
              type="button"
              tabIndex={0}
              className="practice-run__jump"
              aria-label="First problem (Home)"
              disabled={runnerIndex === 0}
              onClick={handleFirst}
            >
              <ChevronsLeftIcon aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Previous problem (p)">
            <button
              type="button"
              tabIndex={0}
              aria-label="Previous problem (p)"
              disabled={runnerIndex === 0}
              onClick={handlePrev}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </button>
          </Tooltip>
          <div className="practice-run__current" aria-live="polite" aria-atomic="true">
            <span>
              Problem{' '}
              <b>
                {runnerIndex + 1}/{total}
              </b>
            </span>
            <strong title={problemTitle}>{problemTitle}</strong>
            <span className="sr-only">
              {reachable.completed} of {reachable.total} done
            </span>
          </div>
          <Tooltip label="Next problem (n)">
            <button
              type="button"
              tabIndex={0}
              aria-label="Next problem (n)"
              disabled={runnerIndex === total - 1}
              onClick={handleNext}
            >
              <ChevronRightIcon aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label="Last problem (End)">
            <button
              type="button"
              tabIndex={0}
              className="practice-run__jump"
              aria-label="Last problem (End)"
              disabled={runnerIndex === total - 1}
              onClick={handleLast}
            >
              <ChevronsRightIcon aria-hidden="true" />
            </button>
          </Tooltip>
        </div>

        <div className="practice-run__actions">
          <div className="practice-run__progress">
            <span>{pct}%</span>
            <Meter
              value={reachable.completed}
              max={reachable.total}
              tone="accent"
              height={3}
              label="Plan run progress"
            />
          </div>
          {currentIsRetired || currentCatalogUnresolved ? (
            <div role="status" className="practice-run__status">
              {currentIsRetired
                ? 'Unavailable'
                : catalogLoading
                  ? 'Checking problem'
                  : 'Problem unavailable right now'}
              {currentCatalogUnresolved && catalogError && (
                <button type="button" tabIndex={0} onClick={() => void refreshCatalog()}>
                  Retry
                </button>
              )}
            </div>
          ) : locked ? (
            <Tooltip label={lockedTooltip}>
              <button
                type="button"
                tabIndex={0}
                data-testid="plan-runner-locked"
                className="practice-run__complete"
                onClick={() => {
                  if (!currentId) return;
                  requestedLockKey.current = null;
                  requestPlanProblemAccess(currentId, lockVerdict?.reason ?? 'plan', runtime);
                }}
              >
                <LockIcon aria-hidden="true" />
                <span>Locked</span>
                <span className="sr-only">{lockedSpoken}</span>
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              tabIndex={0}
              onClick={handleToggle}
              className="practice-run__complete"
              aria-pressed={isCompleted}
              aria-label={isCompleted ? 'Mark as not done (d)' : 'Mark as done (d)'}
              title={
                isCompleted
                  ? 'Mark as unfinished (d)'
                  : 'Mark done and advance to the next unfinished problem (d)'
              }
            >
              {isCompleted ? (
                <CheckCircle2Icon aria-hidden="true" />
              ) : (
                <CircleIcon aria-hidden="true" />
              )}
              <span>{isCompleted ? 'Done' : 'Mark done'}</span>
            </button>
          )}
          <Tooltip label="Exit run mode" side="left">
            <button
              aria-label="Exit plan run mode"
              type="button"
              tabIndex={0}
              className="practice-run__exit"
              onClick={() => stopRun()}
            >
              <XIcon aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </nav>

      {queuePlanId === activePlan.id && (
        <PracticeSetNavigator
          session={{ planId: activePlan.id, itemIds, filterDescription: activePlan.title }}
          activeItemId={currentId ?? undefined}
          run={{ completed, unreachable: unreachableIds, stop: () => stopRun() }}
          onClose={() => setQueuePlanId(null)}
          onOpen={(id) => {
            setQueuePlanId(null);
            const index = itemIds.indexOf(id);
            if (index < 0) return;
            carryCurrentStage();
            goToItem(index);
          }}
        />
      )}
      <PlanRunComplete
        open={finishOpen}
        elapsedMs={finishElapsedMs}
        onExit={handleFinishExit}
        onRestart={handleFinishRestart}
      />
    </>
  );
}
