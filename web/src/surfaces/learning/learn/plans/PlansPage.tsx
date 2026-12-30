import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useToast } from '@/shell/ToastProvider';
import { useCatalog } from '@/content/catalogLive';
import { useAuthOptional } from '@/platform/session/authContext';
import { recordGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import type { PlansRepository } from './data/planRepository';
import type { PrepPlan } from './data/prepPlansApi';
import {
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
import { PlansHub } from './PlansHub';
import { PracticeDetailSheet } from './PracticeDetailSheet';
import { PlanDeleteConfirmModal } from './PlanDeleteConfirmModal';
import {
  isFreePracticePlan,
  PlanDetailHost,
  PlanDetailLoadingFallback,
} from './PlanDetailFallback';
import { CompanyLoopRouteHost, useCompanyLoopRoute } from './companyLoops/CompanyLoopRouteHost';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { usePlansList } from './usePlansList';
import { usePlanTemplateActions } from './usePlanTemplateActions';
import { usePlanMutations } from './usePlanMutations';

const PlanStudyTools = preloadableLazy(() =>
  import('./PlanStudyTools').then((module) => module.PlanStudyTools),
);
const PlanDetailView = preloadableLazy(() =>
  import('./PlanDetailView').then((module) => module.PlanDetailView),
);

type PlanDetailState = { id: string; audience: string; status: 'loading' | 'ready' | 'failed' };

/** Practice hub: Free Practice Plan and Junior loops open; sets/custom/saved plans gated on `plans`. */
export function PlansSurface() {
  const runtime = useAppRuntime();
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
  const promptPlansUpgrade = plansGate.prompt;

  const [detail, setDetail] = useState<PlanDetailState | null>(() => {
    const id = readPlanTarget()?.planId;
    return id ? { id, audience, status: 'loading' } : null;
  });
  const visibleDetail = detail?.audience === audience ? detail : null;
  const readyDetailId = !loading && visibleDetail?.status === 'ready' ? visibleDetail.id : null;
  const openingPlanRef = useRef<{
    id: string;
    audience: string;
    repo: PlansRepository;
    request: Promise<PrepPlan | null>;
  } | null>(null);

  const {
    setPlans,
    visiblePlans,
    activePlans,
    plansFailureAudience,
    fetching,
    settledAudience,
    fetchPlans,
    markPlansStale,
    restoreIfArchived,
    currentSummaries,
  } = usePlansList({
    repo,
    audience,
    loading,
    showingDetail: visibleDetail !== null,
    push,
  });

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
      if (plansLocked && !isFreePracticePlan(loaded)) return promptPlansUpgrade();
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
              runtime,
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
      promptPlansUpgrade,
      runtime,
    ],
  );

  const { creatingTemplate, handleUseTemplate, handleStartFreePractice } = usePlanTemplateActions({
    repo,
    catalog,
    loading,
    audience,
    audienceRef,
    freeTemplate,
    plansLocked,
    promptPlansUpgrade,
    currentSummaries,
    restoreIfArchived,
    handleStart,
    handleView,
    push,
  });

  // Hub vs detail follows `#plan/{id}`. Cross-surface helpers write that hash
  // and notify; free-practice still uses a one-shot flag because starting a
  // run is not a URL. The listener is mount-only so a republished plan api
  // cannot re-arm it.
  const handleStartFreePracticeRef = useRef(handleStartFreePractice);
  handleStartFreePracticeRef.current = handleStartFreePractice;
  const syncPlans = useCallback(() => {
    const target = readPlanTarget();
    if (!target) return;
    if (!loading && takeFreePracticeStartRequest(runtime)) {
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
  }, [loading, closePlan, handleView, audience, runtime]);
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
  const syncPlansGenRef = useRef(0);
  useEffect(() => {
    const gen = ++syncPlansGenRef.current;
    // PlanProvider resets its selection in an effect when the repository changes.
    queueMicrotask(() => {
      if (syncPlansGenRef.current === gen) syncPlans();
    });
    return () => {
      syncPlansGenRef.current += 1;
    };
  }, [syncPlans]);

  const activePlanIdRef = useRef<string | null>(null);
  activePlanIdRef.current = plan.activePlan?.id ?? null;

  const openingPlanId = useCallback(() => openingPlanRef.current?.id ?? null, []);
  const clearDeletedDetail = useCallback(() => {
    openingPlanRef.current = null;
    setDetail(null);
    writePlansHash(null, { replace: true });
  }, []);

  const {
    deleteConfirmId,
    deleteModalRef,
    requestDelete,
    cancelDelete,
    handleDelete,
    handleArchive,
  } = usePlanMutations({
    repo,
    audience,
    audienceRef,
    push,
    setPlans,
    closePlan,
    activePlanIdRef,
    openingPlanId,
    onClearDeletedDetail: clearDeletedDetail,
  });

  // Every return from detail refreshes the list once, through the stale flag
  // above: this tab's completion saves collapse into that one fetch, however
  // many toggles landed, and a plan changed from another tab or device — which
  // notifies nothing here — shows up too.
  const handleBackToHub = useCallback(() => {
    markPlansStale();
    openingPlanRef.current = null;
    closePlan();
    setDetail(null);
    writePlansHash(null, { replace: true });
  }, [markPlansStale, closePlan]);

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
    if (plan.activePlan) requestDelete(plan.activePlan.id);
  }, [plan.activePlan, requestDelete]);

  // Session-hero exits: "Save as plan" opens the detail view, "Start now"
  // follows the same load → resumeRun path as a card Start, then opens the
  // problem body (Understand) rather than the Run stage.
  // Return the navigation promise so the builder can await it before re-enabling
  // its buttons — otherwise a second click could create a duplicate plan.
  const handleSessionPlanCreated = useCallback(
    (created: PrepPlan) =>
      plansLocked && !isFreePracticePlan(created) ? promptPlansUpgrade() : handleView(created.id),
    [handleView, promptPlansUpgrade, plansLocked],
  );

  const handleSessionStartRun = useCallback(
    (created: PrepPlan) =>
      plansLocked && !isFreePracticePlan(created)
        ? promptPlansUpgrade()
        : handleStart(created.id, 'overview'),
    [handleStart, promptPlansUpgrade, plansLocked],
  );

  const clearDetailForLoop = useCallback(() => {
    closePlan();
    setDetail(null);
  }, [closePlan]);
  const companyLoop = useCompanyLoopRoute(clearDetailForLoop);

  const hubHandlers = useMemo(
    () => ({
      onUseTemplate: (template: PlanTemplateView, stage?: 'overview') =>
        void handleUseTemplate(template, stage),
      onOpenPlan: (planId: string) => void handleView(planId),
      onStartPlan: (planId: string) => void handleStart(planId),
      onDeletePlan: requestDelete,
      onArchivePlan: (planId: string, archived: boolean) => void handleArchive(planId, archived),
      onSessionPlanCreated: handleSessionPlanCreated,
      onSessionStartRun: handleSessionStartRun,
      onOpenCompanyLoop: companyLoop.openCompanyLoop,
      onOpenProblem: (template: PlanTemplateView, itemId: string) => {
        if (plansLocked && !isFreePracticeTemplate(template)) return promptPlansUpgrade();
        const item = catalog.getItem(itemId);
        const verdict = lockVerdictFor(itemId);
        recordGalleryPagerSession({
          source: 'practice',
          scope: location.pathname + location.search,
          filterDescription: template.title,
          itemIds: resolvableTemplateItemIds(template.itemIds, catalog),
        });
        if (!item || verdict.locked || verdict.reason) {
          requestPlanProblemAccess(itemId, verdict.reason ?? 'plan', runtime);
          return;
        }
        openProblem(item.id, { stage: 'overview' });
      },
    }),
    [
      handleUseTemplate,
      handleView,
      handleStart,
      requestDelete,
      handleSessionPlanCreated,
      handleSessionStartRun,
      companyLoop.openCompanyLoop,
      catalog,
      lockVerdictFor,
      openProblem,
      handleArchive,
      plansLocked,
      promptPlansUpgrade,
      runtime,
    ],
  );

  return (
    <div
      className="relative isolate flex h-full flex-col overflow-clip bg-studio"
      data-surface="plans"
      aria-label="Practice"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-clip">
        <PlansHub
          detailOpen={Boolean(visibleDetail || companyLoop.route)}
          loading={loading}
          plans={visiblePlans}
          loadFailed={!loading && plansFailureAudience === audience}
          onRetryLoad={() => void fetchPlans()}
          fetching={fetching}
          creatingTemplate={creatingTemplate}
          plansLocked={plansLocked}
          {...hubHandlers}
          studyTools={
            <Suspense fallback={<p role="status">Loading study tools…</p>}>
              <PlanStudyTools
                plans={activePlans}
                loading={loading || settledAudience !== audience}
              />
            </Suspense>
          }
        />
        {visibleDetail ? (
          <PracticeDetailSheet title="Saved practice session" onClose={handleBackToHub}>
            {readyDetailId && (plan.activePlan?.id ?? readyDetailId) === readyDetailId ? (
              <PlanDetailHost
                locked={plansLocked && !isFreePracticePlan(plan.activePlan)}
                onBack={handleBackToHub}
              >
                <PlanDetailView
                  inSheet
                  onBack={handleBackToHub}
                  onStart={() => void handleDetailStart()}
                  onDelete={handleDetailDelete}
                  onOpenCompanyLoop={companyLoop.openCompanyLoop}
                />
              </PlanDetailHost>
            ) : (
              <PlanDetailLoadingFallback
                failed={visibleDetail.status === 'failed' && !loading}
                onRetry={() => void handleView(visibleDetail.id, { fromUrl: true, retry: true })}
                onBack={handleBackToHub}
              />
            )}
          </PracticeDetailSheet>
        ) : companyLoop.route ? (
          <PracticeDetailSheet title="Interview playbook" onClose={companyLoop.closeCompanyLoop}>
            <CompanyLoopRouteHost
              route={companyLoop.route}
              creatingTemplate={creatingTemplate}
              onBack={companyLoop.closeCompanyLoop}
              onSelectCompany={companyLoop.selectCompany}
              onSelectLevel={companyLoop.selectLevel}
              onNavigateUrl={navigateToAppUrl}
              onUseTemplate={(template) => {
                // Prompt before clearing the route, so a declined upsell leaves the playbook open.
                if (plansLocked && !isFreePracticeTemplate(template)) return promptPlansUpgrade();
                companyLoop.clearRouteOnly();
                void handleUseTemplate(template);
              }}
            />
          </PracticeDetailSheet>
        ) : null}
      </div>

      {/* Delete confirmation overlay */}
      {deleteConfirmId && (
        <PlanDeleteConfirmModal
          modalRef={deleteModalRef}
          onCancel={cancelDelete}
          onConfirm={() => void handleDelete(deleteConfirmId)}
        />
      )}
    </div>
  );
}
