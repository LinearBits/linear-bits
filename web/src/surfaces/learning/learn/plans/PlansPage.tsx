import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useToast } from '@/shell/ToastProvider';
import { useCatalog } from '@/content/catalogLive';
import { useAuthOptional } from '@/platform/session/authContext';
import { recordGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import type { PlansRepository } from './data/planRepository';
import { isPrepPlanArchived, type PrepPlan, type PrepPlanSummary } from './data/prepPlansApi';
import {
  FREE_PRACTICE_TEMPLATE_ID,
  findPlanIdFromTemplate,
  isFreePracticeTemplate,
  resolvableTemplateItemIds,
  takeFreePracticeStartRequest,
  useFreePracticeTemplate,
  type PlanTemplateView,
} from './data/planTemplatesApi';
import { usePlan } from './PlanContext';
import { requestPlanProblemAccess } from './planProblemAccessRequest';
import { refreshPracticePagerScope } from './practicePagerScope';
import { subscribePlanOpenRequest } from './planOpenRequest';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { readPlanTarget, writePlansHash } from '@/lib/navigation/plansRoute';
import { subscribePlansChanged } from './data/plansChanged';
import { PlansHub } from './PlansHub';
import { PlanStudyTools } from './PlanStudyTools';
import { PlanDeleteConfirmModal } from './PlanDeleteConfirmModal';
import {
  isFreePracticePlan,
  PlanDetailHost,
  PlanDetailLoadingFallback,
} from './PlanDetailFallback';
import { CompanyLoopRouteHost, useCompanyLoopRoute } from './companyLoops/CompanyLoopRouteHost';
import { useGuestMigrationRefresh } from '@/hooks';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { preloadableLazy } from '@/shell/preloadableLazy';

const PlanDetailView = preloadableLazy(() =>
  import('./PlanDetailView').then((module) => module.PlanDetailView),
);

type PlanDetailState = { id: string; audience: string; status: 'loading' | 'ready' | 'failed' };

/** Practice hub: Free Practice Plan and Junior loops open; sets/custom/saved plans gated on `plans`. */
export function PlansSurface() {
  useDocumentTitle(pageTitle('Practice'));
  const auth = useAuthOptional();
  const billing = useOptionalEntitlements();
  const accountId = auth?.isAnonymous ? null : (auth?.userId ?? null);
  const waitingForBilling = Boolean(
    accountId &&
    !auth?.authUnavailable &&
    billing &&
    !billing.me &&
    !billing.meError &&
    !billing.meHidden,
  );
  const loading = Boolean(auth?.loading || waitingForBilling);
  const { enterWorkspace, openProblem, navigateToAppUrl } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  const lockVerdictFor = useCatalogItemVerdict();
  const plan = usePlan();
  // Actions keep one identity for the provider's life, so callbacks built on
  // them (and the open-request subscription they arm) survive every state flip.
  const { repo, loadPlan, closePlan, resumeRun } = plan;
  const audience = JSON.stringify([
    repo.kind,
    auth?.userId ?? null,
    auth?.isAnonymous ?? true,
    auth?.identityEpoch ?? null,
  ]);
  const audienceRef = useRef(audience);
  audienceRef.current = audience;
  const { push } = useToast();
  const { template: freeTemplate } = useFreePracticeTemplate();
  const plansGate = useFeaturePlanPrompt('plans', 'plans-surface');
  const plansLocked = plansGate.locked;

  const [plans, setPlans] = useState<PrepPlanSummary[]>([]);
  const [plansAudience, setPlansAudience] = useState<string | null>(null);
  const visiblePlans = !loading && plansAudience === audience ? plans : [];
  // Pickers that start practice never offer an archived plan; the hub still
  // lists it under Archived and a direct link still opens it.
  const activeSource = !loading && plansAudience === audience ? plans : null;
  const activePlans = useMemo(
    () => (activeSource ?? []).filter((summary) => !isPrepPlanArchived(summary)),
    [activeSource],
  );
  const [plansFailureAudience, setPlansFailureAudience] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  // The repo whose summaries have landed at least once. The study tools wait
  // only for that first load — a refresh (every completion save notifies one)
  // must not unmount them and re-run their own plan fetch.
  const [settledAudience, setSettledAudience] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; audience: string } | null>(null);
  const deleteConfirmId = deleteConfirm?.audience === audience ? deleteConfirm.id : null;
  const [detail, setDetail] = useState<PlanDetailState | null>(() => {
    const id = readPlanTarget()?.planId;
    return id ? { id, audience, status: 'loading' } : null;
  });
  const visibleDetail = detail?.audience === audience ? detail : null;
  const readyDetailId = !loading && visibleDetail?.status === 'ready' ? visibleDetail.id : null;
  const [creatingTemplate, setCreatingTemplate] = useState<string | null>(null);
  const deleteModalRef = useRef<HTMLDivElement>(null);
  // Latest summaries for click-time lookups, in a ref so the callbacks that read
  // them stay stable — they arm the plan-open subscription, which must not
  // re-subscribe on every list refresh.
  const plansRef = useRef<PrepPlanSummary[]>([]);
  plansRef.current = visiblePlans;
  const openingPlanRef = useRef<{
    id: string;
    audience: string;
    repo: PlansRepository;
    request: Promise<PrepPlan | null>;
  } | null>(null);

  const fetchGeneration = useRef(0);

  const fetchPlans = useCallback(async () => {
    if (loading) return;
    const generation = ++fetchGeneration.current;
    setFetching(true);
    try {
      const next = await repo.summaries();
      if (generation !== fetchGeneration.current) return;
      setPlans(next);
      setPlansAudience(audience);
      setPlansFailureAudience(null);
    } catch {
      if (generation !== fetchGeneration.current) return;
      setPlansFailureAudience(audience);
      push("Couldn't load your plans. Try again.", 'bad');
    } finally {
      if (generation === fetchGeneration.current) {
        setFetching(false);
        setSettledAudience(audience);
      }
    }
  }, [repo, push, audience, loading]);

  useEffect(() => {
    if (!loading) void fetchPlans();
    return () => {
      // Invalidate in-flight summaries when repo/identity swaps mid-flight.
      fetchGeneration.current += 1;
    };
  }, [loading, fetchPlans]);

  // Session Start-now / Save-as-plan (and deletes from other chrome) mutate via
  // the repo — refresh the hub list without waiting for a remount. Completion
  // saves notify too, and the detail view never shows the list: those only mark
  // it stale, and the hub fetches once on the way back.
  const showingDetail = visibleDetail !== null;
  const showingDetailRef = useRef(showingDetail);
  showingDetailRef.current = showingDetail;
  const plansStale = useRef(false);
  useEffect(
    () =>
      subscribePlansChanged(() => {
        if (showingDetailRef.current) {
          plansStale.current = true;
          return;
        }
        void fetchPlans();
      }),
    [fetchPlans],
  );
  useEffect(() => {
    if (showingDetail || loading || !plansStale.current) return;
    plansStale.current = false;
    void fetchPlans();
  }, [showingDetail, fetchPlans, loading]);

  useFocusTrap(deleteConfirmId !== null, deleteModalRef, {
    onEscape: () => setDeleteConfirm(null),
    initialFocusSelector: '.product-confirm-modal__cancel',
  });
  useEffect(() => setDeleteConfirm(null), [audience]);
  const previousAccountRef = useRef(accountId);
  useEffect(() => {
    if (auth?.loading) return;
    const previousAccount = previousAccountRef.current;
    previousAccountRef.current = accountId;
    if (!previousAccount || previousAccount === accountId) return;
    openingPlanRef.current = null;
    setDetail(null);
    if (readPlanTarget()?.planId) writePlansHash(null, { replace: true });
  }, [accountId, auth?.loading]);

  useGuestMigrationRefresh(useCallback(() => void fetchPlans(), [fetchPlans]));

  const handleView = useCallback(
    async (planId: string, opts?: { fromUrl?: boolean; retry?: boolean }) => {
      if (audienceRef.current !== audience) return;
      const pending = openingPlanRef.current;
      if (
        !opts?.retry &&
        pending?.id === planId &&
        pending.audience === audience &&
        pending.repo === repo
      ) {
        return;
      }
      setDetail({ id: planId, audience, status: 'loading' });
      if (loading) {
        if (!opts?.fromUrl) writePlansHash(planId, { replace: false });
        return;
      }

      const request = loadPlan(planId).catch(() => null);
      openingPlanRef.current = { id: planId, audience, repo, request };
      if (!opts?.fromUrl) writePlansHash(planId, { replace: false });
      const loaded = await request;
      if (
        audienceRef.current !== audience ||
        openingPlanRef.current?.request !== request ||
        readPlanTarget()?.planId !== planId
      ) {
        return;
      }
      setDetail({ id: planId, audience, status: loaded?.id === planId ? 'ready' : 'failed' });
    },
    [loadPlan, audience, repo, loading],
  );

  const handleStart = useCallback(
    async (planId: string, stage: 'overview' | 'run' = 'run') => {
      if (loading || audienceRef.current !== audience) return;
      const loaded = await loadPlan(planId);
      // An account switch while the plan loaded: the run belongs to the old
      // learner, so neither open it nor refresh their list under the new one.
      if (audienceRef.current !== audience) return;
      // loadPlan already toasted; refresh so a card for a plan deleted on
      // another device drops off instead of dumping the learner in the
      // workspace with no explanation.
      if (!loaded) {
        void fetchPlans();
        return;
      }
      if (plansLocked && !isFreePracticePlan(loaded)) return plansGate.prompt();
      if (loaded.items.length > 0) {
        const canOpen = (itemId: string) => {
          const verdict = lockVerdictFor(itemId);
          return Boolean(catalog.getItem(itemId)) && !verdict.locked && !verdict.reason;
        };
        if (!loaded.items.some((item) => canOpen(item.itemId))) {
          const first = loaded.items[0];
          if (first) {
            const verdict = lockVerdictFor(first.itemId);
            requestPlanProblemAccess(
              first.itemId,
              catalog.getItem(first.itemId) ? (verdict.reason ?? 'plan') : 'plan',
            );
          }
          return;
        }
        const index = resumeRun(loaded, canOpen);
        const item = loaded.items[index];
        if (item) {
          refreshPracticePagerScope({
            planId: loaded.id,
            title: loaded.title,
            itemIds: loaded.items.map((entry) => entry.itemId),
          });
          openProblem(item.itemId, { stage });
        }
      } else {
        enterWorkspace();
      }
    },
    [
      loadPlan,
      loading,
      audience,
      resumeRun,
      fetchPlans,
      lockVerdictFor,
      catalog,
      openProblem,
      enterWorkspace,
      plansLocked,
      plansGate,
    ],
  );

  /**
   * Starting a plan's practice again brings it back to the working queue.
   * A failed restore does not block the start — the plan still opens by id.
   */
  const restoreIfArchived = useCallback(
    async (summaries: readonly PrepPlanSummary[], planId: string) => {
      const summary = summaries.find((entry) => entry.id === planId);
      if (!summary || !isPrepPlanArchived(summary)) return;
      try {
        await repo.setArchived(planId, false);
      } catch {
        // Archive state is cosmetic for the run; keep going.
      }
    },
    [repo],
  );

  /**
   * Summaries straight from the repo rather than from `plans`: a start request
   * arriving from another surface is consumed on mount, before the hub's own
   * fetch has landed, and a duplicate-check against an empty list would mint
   * the second copy it exists to prevent.
   */
  const currentSummaries = useCallback(async (): Promise<PrepPlanSummary[]> => {
    try {
      return await repo.summaries();
    } catch {
      return plansRef.current;
    }
  }, [repo]);

  const handleUseTemplate = useCallback(
    async (template: PlanTemplateView) => {
      if (loading || creatingTemplate) return;
      if (plansLocked && !isFreePracticeTemplate(template)) return plansGate.prompt();
      setCreatingTemplate(template.id);
      try {
        const itemIds = isFreePracticeTemplate(template)
          ? resolvableTemplateItemIds(template.itemIds, catalog)
          : [...template.itemIds];
        if (itemIds.length === 0) {
          push("These problems aren't available offline yet.", 'bad');
          return;
        }
        // Reuse an unfinished set rather than stacking another identical copy
        // in the queue. A finished or archived curated set may be started
        // fresh; the Free Practice set always resumes its one durable copy,
        // bringing it back out of the archive first.
        const summaries = await currentSummaries();
        if (audienceRef.current !== audience) return;
        const existingId = findPlanIdFromTemplate(
          isFreePracticeTemplate(template)
            ? summaries
            : summaries.filter(
                (plan) => plan.completedCount < plan.itemCount && !isPrepPlanArchived(plan),
              ),
          template.id,
        );
        if (existingId) {
          if (isFreePracticeTemplate(template)) {
            await restoreIfArchived(summaries, existingId);
            const existing = await repo.get(existingId);
            if (existing) {
              const saved = new Set(existing.items.map((item) => item.itemId));
              if (itemIds.some((itemId) => !saved.has(itemId))) {
                const refreshed = await repo.refreshFreePractice(existingId, itemIds);
                if (!refreshed) throw new Error('Free Practice refresh failed');
              }
            }
            await handleStart(existingId);
          } else await handleView(existingId);
          return;
        }
        // Only items the client catalog can resolve are creatable; if none
        // resolve, bail instead of creating a dead plan. Every template keeps
        // its locked rows so the preview stays complete; the Free Practice view
        // has already removed anything a free ACCOUNT cannot open, and keeps
        // the rest — a guest creates the whole list and the steps beyond their
        // taste window render locked, so signing in later completes the plan
        // they already have instead of finding it short.
        const created = await repo.create(template.title, itemIds, {
          origin: 'template',
          sourceTemplateId: template.id,
        });
        if (isFreePracticeTemplate(template)) await handleStart(created.id);
        else await handleView(created.id);
      } catch {
        push(
          isFreePracticeTemplate(template)
            ? "Couldn't start the free Practice set. Try again."
            : "Couldn't create the session. Try again.",
          'bad',
        );
      } finally {
        setCreatingTemplate(null);
      }
    },
    [
      creatingTemplate,
      loading,
      catalog,
      repo,
      currentSummaries,
      restoreIfArchived,
      handleStart,
      handleView,
      push,
      audience,
      plansLocked,
      plansGate,
    ],
  );

  /**
   * "Start the free Practice set", raised from another surface. Routed through
   * the same resume-or-create path as the hub hero so the two entry points
   * cannot disagree about whether the learner already has a copy.
   */
  const handleStartFreePractice = useCallback(async () => {
    if (freeTemplate) {
      await handleUseTemplate(freeTemplate);
      return;
    }
    // Templates still in flight, or unpublished by an operator: resume an
    // existing copy rather than dead-ending a request the learner just made.
    const summaries = await currentSummaries();
    if (audienceRef.current !== audience) return;
    const existingId = findPlanIdFromTemplate(summaries, FREE_PRACTICE_TEMPLATE_ID);
    if (existingId) {
      await restoreIfArchived(summaries, existingId);
      await handleStart(existingId);
      return;
    }
    push("Couldn't start the free Practice set. Try again.", 'bad');
  }, [
    freeTemplate,
    handleUseTemplate,
    currentSummaries,
    restoreIfArchived,
    handleStart,
    push,
    audience,
  ]);

  // Hub vs detail follows `#plan/{id}`. Cross-surface helpers write that hash
  // and notify; free-practice still uses a one-shot flag because starting a
  // run is not a URL. The listener is mount-only so a republished plan api
  // cannot re-arm it.
  const handleStartFreePracticeRef = useRef(handleStartFreePractice);
  handleStartFreePracticeRef.current = handleStartFreePractice;
  const syncPlans = useCallback(() => {
    const target = readPlanTarget();
    if (!target) return;
    if (!loading && takeFreePracticeStartRequest()) {
      openingPlanRef.current = null;
      closePlan();
      setDetail(null);
      writePlansHash(null, { replace: true });
      void handleStartFreePracticeRef.current();
      return;
    }
    if (target.planId) {
      void handleView(target.planId, { fromUrl: true });
      return;
    }
    const opening = openingPlanRef.current;
    openingPlanRef.current = null;
    if (opening?.audience === audience) closePlan();
    setDetail(null);
  }, [loading, closePlan, handleView, audience]);
  const syncPlansRef = useRef(syncPlans);
  syncPlansRef.current = syncPlans;
  useEffect(() => {
    const sync = () => syncPlansRef.current();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    const unsubUrl = subscribeAppUrl(sync);
    const unsubOpen = subscribePlanOpenRequest(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      unsubUrl();
      unsubOpen();
    };
  }, []);
  useEffect(() => {
    let current = true;
    // PlanProvider resets its selection in an effect when the repository changes.
    queueMicrotask(() => {
      if (current) syncPlans();
    });
    return () => {
      current = false;
    };
  }, [syncPlans]);

  const activePlanIdRef = useRef<string | null>(null);
  activePlanIdRef.current = plan.activePlan?.id ?? null;

  const handleDelete = useCallback(
    async (planId: string) => {
      setDeleteConfirm(null);
      let deleted = false;
      try {
        deleted = await repo.delete(planId);
      } catch {
        deleted = false;
      }
      if (audienceRef.current !== audience) return;
      if (!deleted) {
        push("Couldn't delete the session. Try again.", 'bad');
        return;
      }
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      // Read at settle time: the learner may have left detail during the await.
      if (activePlanIdRef.current === planId) {
        closePlan({ deleted: true });
        if (openingPlanRef.current?.id === planId) {
          openingPlanRef.current = null;
          setDetail(null);
          writePlansHash(null, { replace: true });
        }
      }
    },
    [repo, closePlan, push, audience],
  );

  /**
   * Archive files a session away from the queue; restore brings it back.
   * Neither touches the plan's items or progress, and the active plan (if it
   * is this one) stays open — archiving tidies the list, it does not stop a run.
   */
  const handleArchive = useCallback(
    async (planId: string, archived: boolean) => {
      let changed = false;
      try {
        changed = await repo.setArchived(planId, archived);
      } catch {
        changed = false;
      }
      if (audienceRef.current !== audience) return;
      if (!changed) {
        push(
          archived
            ? "Couldn't archive the session. Try again."
            : "Couldn't restore the session. Try again.",
          'bad',
        );
        return;
      }
      const archivedAt = archived ? new Date().toISOString() : null;
      setPlans((prev) =>
        prev.map((summary) =>
          summary.id === planId
            ? { ...summary, archivedAt: archived ? (summary.archivedAt ?? archivedAt) : null }
            : summary,
        ),
      );
      push(
        archived ? 'Session archived. Find it under Archived.' : 'Session restored.',
        'good',
        archived
          ? { label: 'Undo', onClick: () => void handleArchiveRef.current(planId, false) }
          : undefined,
      );
    },
    [repo, push, audience],
  );
  const handleArchiveRef = useRef(handleArchive);
  handleArchiveRef.current = handleArchive;

  // Every return from detail refreshes the list once, through the stale flag
  // above: this tab's completion saves collapse into that one fetch, however
  // many toggles landed, and a plan changed from another tab or device — which
  // notifies nothing here — shows up too.
  const handleBackToHub = useCallback(() => {
    plansStale.current = true;
    openingPlanRef.current = null;
    closePlan();
    setDetail(null);
    writePlansHash(null, { replace: true });
  }, [closePlan]);

  // The tray's Close control only clears the provider. Detail renders nothing
  // without an active plan, so a close from that rail left a blank Practice
  // page under the old `#plan/…` hash. Leave detail only after a plan was
  // actually showing — a URL open paints detail before this surface's copy of
  // the plan object is observable.
  const displayedPlanIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (readyDetailId && !plan.activePlan && displayedPlanIdRef.current === readyDetailId) {
      handleBackToHub();
    }
    displayedPlanIdRef.current = plan.activePlan?.id === readyDetailId ? readyDetailId : null;
  }, [readyDetailId, plan.activePlan, handleBackToHub]);

  const handleDetailStart = useCallback(async () => {
    if (!plan.activePlan) return;
    await handleStart(plan.activePlan.id);
  }, [plan.activePlan, handleStart]);

  const handleDetailDelete = useCallback(() => {
    if (plan.activePlan) setDeleteConfirm({ id: plan.activePlan.id, audience });
  }, [plan.activePlan, audience]);

  // Session-hero exits: "Save as plan" opens the detail view, "Start now"
  // follows the same load → resumeRun path as a card Start, then opens the
  // problem body (Understand) rather than the Run stage.
  // Return the navigation promise so the builder can await it before re-enabling
  // its buttons — otherwise a second click could create a duplicate plan.
  const handleSessionPlanCreated = useCallback(
    (created: PrepPlan) =>
      plansLocked && !isFreePracticePlan(created) ? plansGate.prompt() : handleView(created.id),
    [handleView, plansGate, plansLocked],
  );

  const handleSessionStartRun = useCallback(
    (created: PrepPlan) =>
      plansLocked && !isFreePracticePlan(created)
        ? plansGate.prompt()
        : handleStart(created.id, 'overview'),
    [handleStart, plansGate, plansLocked],
  );

  const clearDetailForLoop = useCallback(() => {
    closePlan();
    setDetail(null);
  }, [closePlan]);
  const companyLoop = useCompanyLoopRoute(clearDetailForLoop);

  const hubHandlers = useMemo(
    () => ({
      onUseTemplate: (template: PlanTemplateView) => void handleUseTemplate(template),
      onOpenPlan: (planId: string) => void handleView(planId),
      onStartPlan: (planId: string) => void handleStart(planId),
      onDeletePlan: (planId: string) => setDeleteConfirm({ id: planId, audience }),
      onArchivePlan: (planId: string, archived: boolean) => void handleArchive(planId, archived),
      onSessionPlanCreated: handleSessionPlanCreated,
      onSessionStartRun: handleSessionStartRun,
      onOpenCompanyLoop: companyLoop.openCompanyLoop,
      onOpenProblem: (template: PlanTemplateView, itemId: string) => {
        if (plansLocked && !isFreePracticeTemplate(template)) return plansGate.prompt();
        const item = catalog.getItem(itemId);
        const verdict = lockVerdictFor(itemId);
        recordGalleryPagerSession({
          source: 'practice',
          filterDescription: template.title,
          itemIds: resolvableTemplateItemIds(template.itemIds, catalog),
        });
        if (!item || verdict.locked || verdict.reason) {
          requestPlanProblemAccess(itemId, verdict.reason ?? 'plan');
          return;
        }
        openProblem(item.id, { stage: 'overview' });
      },
    }),
    [
      handleUseTemplate,
      handleView,
      handleStart,
      handleSessionPlanCreated,
      handleSessionStartRun,
      companyLoop.openCompanyLoop,
      catalog,
      lockVerdictFor,
      openProblem,
      handleArchive,
      audience,
      plansLocked,
      plansGate,
    ],
  );

  return (
    <div
      className="relative isolate flex h-full flex-col overflow-clip bg-studio"
      data-surface="plans"
      aria-label="Practice"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-clip">
        {readyDetailId && (plan.activePlan?.id ?? readyDetailId) === readyDetailId ? (
          <PlanDetailHost
            locked={plansLocked && !isFreePracticePlan(plan.activePlan)}
            onBack={handleBackToHub}
          >
            <PlanDetailView
              onBack={handleBackToHub}
              onStart={() => void handleDetailStart()}
              onDelete={handleDetailDelete}
              onOpenCompanyLoop={companyLoop.openCompanyLoop}
            />
          </PlanDetailHost>
        ) : visibleDetail ? (
          <PlanDetailLoadingFallback
            failed={visibleDetail.status === 'failed' && !loading}
            onRetry={() => void handleView(visibleDetail.id, { fromUrl: true, retry: true })}
            onBack={handleBackToHub}
          />
        ) : companyLoop.route ? (
          <CompanyLoopRouteHost
            route={companyLoop.route}
            creatingTemplate={creatingTemplate}
            onBack={companyLoop.closeCompanyLoop}
            onSelectCompany={companyLoop.selectCompany}
            onSelectLevel={companyLoop.selectLevel}
            onNavigateUrl={navigateToAppUrl}
            onUseTemplate={(template) => {
              // Prompt before clearing the route, so a declined upsell leaves the playbook open.
              if (plansLocked && !isFreePracticeTemplate(template)) return plansGate.prompt();
              companyLoop.clearRouteOnly();
              void handleUseTemplate(template);
            }}
          />
        ) : (
          <PlansHub
            loading={loading}
            plans={visiblePlans}
            loadFailed={!loading && plansFailureAudience === audience}
            onRetryLoad={() => void fetchPlans()}
            fetching={fetching}
            creatingTemplate={creatingTemplate}
            plansLocked={plansLocked}
            {...hubHandlers}
            studyTools={
              <PlanStudyTools
                plans={activePlans}
                loading={loading || settledAudience !== audience}
              />
            }
          />
        )}
      </div>

      {/* Delete confirmation overlay */}
      {deleteConfirmId && (
        <PlanDeleteConfirmModal
          modalRef={deleteModalRef}
          onCancel={() => setDeleteConfirm(null)}
          onConfirm={() => void handleDelete(deleteConfirmId)}
        />
      )}
    </div>
  );
}
