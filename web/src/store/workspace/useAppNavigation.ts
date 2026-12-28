import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { type TrackId } from '@/content/browse';
import { getCatalogGeneration, getLiveCatalog, subscribeCatalog } from '@/content/catalogStore';
import { type CatalogLockViewer } from '@/content/catalogLock';
import { normalizeCanvasMode, type CanvasMode } from '@/core/types';
import {
  buildAppUrl,
  pagePath,
  parsePageFromPathname,
  pushAppUrl,
  redirectLegacyLearnPath,
  redirectLoginPath,
  redirectMovedPath,
  SIMPLE_ROUTES,
  writeAppUrl,
  type SimpleEnters,
  type SimpleRoute,
  type SimpleRouteName,
} from '@/lib/navigation/appRoute';
import { requestStopPlanRun } from '@/store/learn/planRunStop';
import type { Profile } from '@linearbits/shared';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { effectivePlanId, planHeldDuringOutage } from '@/platform/api/billingApi';
import type { PlanId } from '@linearbits/shared/api/types';
import { initialBrowseFromHash } from '@/store/navigation/browseNavigation';
import {
  isUnknownCatalogItem,
  readShareFromUrl,
  resolveShareItemId,
  shareStateToSearchString,
  writeShareToUrl,
  type ShareState,
} from '@/store/navigation/shareState';
import type { AppRoute, HubPage } from './workspace';
import { writeLastItemId } from './lastItemId';
import { setCarriedStage } from '@/store/study/studioStageCarry';
import { prefetchStudioItemById } from '@/store/learn/prefetchStudioBodies';
import { markLearnOpenStart } from '@/lib/performance/learnLoadTiming';
import { pushAppToast } from '@/lib/hooks/toastBridge';
import type { WorkspaceNavigationCtx } from './workspaceContextTypes';
import { useLearnFamilyEnters } from './useLearnFamilyEnters';
import { useInterviewFamilyEnters } from './useInterviewFamilyEnters';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import {
  catalogItemAccessVerdict,
  guardPendingRecordingNavigation,
  initialCanvasVariant,
  initialHubPage,
  isCanvasFocus,
  isHardPlanWall,
  portableShareState,
  redirectLegacyMemoryPathname,
  redirectLegacyVimPathname,
  resolveRouteFromLocation,
  runLegacyAppRedirects,
  shareRouteApplies,
  validBrowseSelection,
} from './navigation/routeHelpers';
import { useProblemOpenNavigation } from './navigation/useProblemOpenNavigation';
import { useLocationSync } from './navigation/useLocationSync';

export {
  catalogItemAccessVerdict,
  catalogItemLockVerdict,
  hubPageForItemKind,
  isCatalogItemLocked,
  isHardPlanWall,
  redirectLegacyVimPathname,
  resolveActiveHubPage,
  resolveBackToBrowseTarget,
  resolveRouteFromLocation,
  runLegacyAppRedirects,
} from './navigation/routeHelpers';

type NavigationState = Omit<WorkspaceNavigationCtx, 'session'>;

export function useAppNavigation(
  shared: ShareState | null,
  profile: Profile | null = null,
): NavigationState {
  const runtime = useAppRuntime();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const premiumUpgradeRef = useRef(premiumUpgrade);
  premiumUpgradeRef.current = premiumUpgrade;
  const entitlements = useOptionalEntitlements();
  const planStillUnread = planPayloadUnread(entitlements);
  const billingHold = entitlements?.meError === true || planStillUnread;
  const billingHoldRef = useRef(billingHold);
  billingHoldRef.current = billingHold;
  const planUnreadRef = useRef(planStillUnread);
  planUnreadRef.current = planStillUnread;
  const billingFailedRef = useRef(entitlements?.meError === true);
  billingFailedRef.current = entitlements?.meError === true;

  const requestPlanUpgrade = useCallback(
    (itemId: string, source: string, target: Pick<ShareState, 'mode' | 'tab'> = {}): boolean => {
      if (billingHoldRef.current) {
        pushAppToast(
          billingFailedRef.current
            ? 'We could not confirm your plan just now. Nothing was spent.'
            : 'Checking your plan. Nothing was spent.',
          'bad',
        );
        return true;
      }
      const api = premiumUpgradeRef.current;
      if (!api) return false;
      const item = getLiveCatalog(runtime).getItem(itemId);
      const itemTitle = item?.title?.trim() || itemId;
      api.open({
        source,
        planId: 'pro',
        title: `Unlock ${itemTitle}`,
        lede: 'Compare weekly, monthly, and yearly Pro access, then continue to secure checkout without losing your place.',
        featureLabel: itemTitle,
        returnPath: buildAppUrl(
          'workspace',
          '',
          shareStateToSearchString({
            item: itemId,
            mode: target.mode ?? 'learn',
            focus: 'problem',
            ...(target.tab ? { tab: target.tab } : {}),
          }),
        ),
      });
      return true;
    },
    [runtime],
  );

  const shareApplies = typeof location === 'undefined' || shareRouteApplies(location.pathname);
  const interviewPage =
    typeof location !== 'undefined' && parsePageFromPathname(location.pathname) === 'interview';
  const canvasFocus = (shareApplies && isCanvasFocus(shared)) || interviewPage;
  const sharedItemId = shareApplies ? resolveShareItemId(shared, runtime) : undefined;

  const staff =
    hasStaffEntitlements(profile) ||
    entitlements?.isAdmin === true ||
    entitlements?.me?.is_admin === true;
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const viewerPlan: PlanId = staff
    ? 'pro'
    : planHeldDuringOutage(
        entitlements?.meError === true || planStillUnread,
        entitlements?.effectivePlanId,
        profilePlan,
      );
  const viewerIsAnonymous = !profile || profile.is_anonymous === true;
  const viewer: CatalogLockViewer = { plan: viewerPlan, isAnonymous: viewerIsAnonymous };
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;

  const sharedItemVerdict = sharedItemId
    ? catalogItemAccessVerdict(sharedItemId, viewer, runtime)
    : null;
  const openableSharedItemId =
    sharedItemId && sharedItemVerdict && !isHardPlanWall(sharedItemVerdict) ? sharedItemId : null;
  const sharedItemWalled = sharedItemVerdict != null && !sharedItemVerdict.read;

  const [mode, setMode] = useState<CanvasMode>(() => {
    if (canvasFocus) return 'visualize';
    if (typeof location !== 'undefined') {
      const page = parsePageFromPathname(location.pathname);
      if (page === 'workspace' && openableSharedItemId && shared?.mode === 'visualize') {
        return 'visualize';
      }
      if (page === 'learn' || page === 'learn-memory' || page === 'plans' || page === 'workspace') {
        return 'learn';
      }
    }
    return normalizeCanvasMode(shared?.mode);
  });
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [activeItemId, setActiveItemId] = useState(
    openableSharedItemId ?? getLiveCatalog(runtime).firstItemId,
  );
  const activeItemIdRef = useRef(activeItemId);
  activeItemIdRef.current = activeItemId;

  const [problemSourceNotice, setProblemSourceNotice] = useState<{
    itemId: string;
    itemTitle: string;
  } | null>(null);
  const dismissProblemSourceNotice = useCallback(() => setProblemSourceNotice(null), []);
  const showProblemSourceNotice = useCallback(
    (itemId: string, itemTitle: string) => {
      setCarriedStage(null, runtime);
      setProblemSourceNotice({ itemId, itemTitle });
    },
    [runtime],
  );

  const [initialBrowse] = useState(() =>
    typeof location === 'undefined'
      ? { trackId: null, categoryId: null, topicId: null }
      : initialBrowseFromHash(location.hash, openableSharedItemId, location.pathname, runtime),
  );
  const [activeTopicId, setActiveTopicId] = useState<string | null>(initialBrowse.topicId);
  const initialBrowseSelection =
    shareApplies && (shared?.trackId || shared?.categoryId)
      ? validBrowseSelection(shared.trackId, shared.categoryId)
      : validBrowseSelection(initialBrowse.trackId, initialBrowse.categoryId);
  const [activeTrackId, setActiveTrackId] = useState<TrackId | null>(
    initialBrowseSelection.trackId,
  );
  const activeTrackIdRef = useRef(activeTrackId);
  activeTrackIdRef.current = activeTrackId;
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(
    initialBrowseSelection.categoryId,
  );
  const activeCategoryIdRef = useRef(activeCategoryId);
  activeCategoryIdRef.current = activeCategoryId;
  const [problemFocused, setProblemFocused] = useState(() =>
    canvasFocus ? false : !!openableSharedItemId,
  );
  const problemFocusedRef = useRef(problemFocused);
  problemFocusedRef.current = problemFocused;
  const [canvasVariant, setCanvasVariant] = useState<'plain' | 'interview'>(() =>
    initialCanvasVariant(shareApplies ? shared : null),
  );
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof location !== 'undefined') {
      redirectLoginPath();
      redirectLegacyVimPathname();
      redirectLegacyMemoryPathname();
      redirectLegacyLearnPath();
      redirectMovedPath();
      if (runLegacyAppRedirects(null)) return 'home';
    }
    return resolveRouteFromLocation(shared);
  });
  const routeRef = useRef(route);
  routeRef.current = route;
  const initialRoute = useRef(route).current;
  const initialFocused = useRef(problemFocused).current;
  const initialItem = useRef(activeItemId).current;
  const [hubPage, setHubPage] = useState<HubPage>(() =>
    initialHubPage(
      initialRoute,
      initialFocused,
      initialItem,
      shareApplies ? shared : null,
      runtime,
    ),
  );
  const hubPageRef = useRef(hubPage);
  hubPageRef.current = hubPage;

  const initialPlanLockId = useRef(
    sharedItemId && sharedItemVerdict && isHardPlanWall(sharedItemVerdict) ? sharedItemId : null,
  );
  const initialPlanLockOpened = useRef(false);
  useEffect(() => {
    const itemId = initialPlanLockId.current;
    if (!itemId || initialPlanLockOpened.current || billingHoldRef.current) return;
    initialPlanLockOpened.current = true;
    if (!requestPlanUpgrade(itemId, 'locked-problem-deep-link')) {
      setRoute('pricing');
      writeAppUrl('pricing', '', { replace: true });
      return;
    }
    writeShareToUrl({ ...portableShareState(), page: 'gallery' }, { replace: true });
  }, [premiumUpgrade, requestPlanUpgrade, billingHold]);

  const mapReturnCourseId = useRef<string | null>(null);
  const libraryReturnScope = useRef<{ trackId: TrackId | null; categoryId: string | null } | null>(
    null,
  );

  useEffect(() => {
    if (!openableSharedItemId || !initialFocused || sharedItemWalled) return;
    markLearnOpenStart(
      openableSharedItemId,
      getLiveCatalog(runtime).getItem(openableSharedItemId)?.kind,
    );
    prefetchStudioItemById(openableSharedItemId, runtime);
  }, [openableSharedItemId, initialFocused, sharedItemWalled, runtime]);

  const subscribe = useCallback(
    (listener: () => void) => subscribeCatalog(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getCatalogGeneration(runtime), [runtime]);
  const catalogGeneration = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void catalogGeneration;
    if (!problemFocused) return;
    if (isUnknownCatalogItem(activeItemId, runtime)) {
      setProblemFocused(false);
      setHubPage('gallery');
      setRoute('workspace');
      writeShareToUrl({ ...portableShareState(), page: 'gallery' }, { replace: true });
      return;
    }
    const verdict = catalogItemAccessVerdict(
      activeItemId,
      {
        plan: viewerPlan,
        isAnonymous: viewerIsAnonymous,
      },
      runtime,
    );
    if (!isHardPlanWall(verdict) || billingHoldRef.current) return;
    setProblemFocused(false);
    setHubPage('gallery');
    if (!requestPlanUpgrade(activeItemId, 'locked-problem-catalog-refresh')) {
      setRoute('pricing');
      writeAppUrl('pricing', '', { replace: true });
      return;
    }
    setRoute('workspace');
    writeShareToUrl({ ...portableShareState(), page: 'gallery' }, { replace: true });
  }, [
    catalogGeneration,
    problemFocused,
    activeItemId,
    viewerPlan,
    viewerIsAnonymous,
    requestPlanUpgrade,
    billingHold,
    runtime,
  ]);

  const leaveStudioContext = useCallback(() => {
    libraryReturnScope.current = null;
    setCanvasVariant('plain');
    setProblemFocused(false);
    requestStopPlanRun();
  }, []);

  const learnEnters = useLearnFamilyEnters({
    leaveStudioContext,
    setActiveTrackId,
    setActiveCategoryId,
    setActiveTopicId,
    setMode,
    setHubPage,
    setRoute,
  });

  const { enterCanvas } = useInterviewFamilyEnters({
    setActiveTrackId,
    setActiveCategoryId,
    setActiveTopicId,
    setMode,
    setProblemFocused,
    setCanvasVariant,
    setRoute,
  });

  const goHome = useCallback(() => {
    leaveStudioContext();
    setActiveTrackId(null);
    setActiveCategoryId(null);
    setHubPage('gallery');
    mapReturnCourseId.current = null;
    setRoute('home');
    if (viewerRef.current.isAnonymous) writeAppUrl('home', '', { replace: false });
    else pushAppUrl('/');
  }, [leaveStudioContext]);

  const simpleNav = useMemo(() => {
    const unguarded = {} as SimpleEnters;
    const enters = {} as SimpleEnters;
    for (const [name, item] of Object.entries(SIMPLE_ROUTES) as [SimpleRouteName, SimpleRoute][]) {
      const navigate = () => {
        leaveStudioContext();
        if (item.learnMode) setMode('learn');
        setRoute(item.page);
        if (item.path) pushAppUrl(`${pagePath(item.page)}${item.path}`);
        else writeAppUrl(item.page, '', { replace: false });
      };
      unguarded[name] = navigate;
      enters[name] = guardPendingRecordingNavigation(navigate);
    }
    return { enters, unguarded };
  }, [leaveStudioContext]);

  const problemOpenNav = useProblemOpenNavigation({
    catalogGeneration,
    mode,
    problemFocused,
    activeItemId,
    viewerRef,
    routeRef,
    modeRef,
    problemFocusedRef,
    activeItemIdRef,
    activeTrackIdRef,
    activeCategoryIdRef,
    hubPageRef,
    mapReturnCourseId,
    libraryReturnScope,
    simpleNav,
    requestPlanUpgrade,
    leaveStudioContext,
    enterPlans: learnEnters.enterPlans,
    setMode,
    setActiveItemId,
    setActiveTopicId,
    setActiveTrackId,
    setActiveCategoryId,
    setProblemFocused,
    setHubPage,
    setRoute,
    showProblemSourceNotice,
  });

  useEffect(() => {
    if (
      typeof location === 'undefined' ||
      parsePageFromPathname(location.pathname) !== 'workspace'
    ) {
      return;
    }
    const currentPage = readShareFromUrl()?.page;
    if (currentPage === 'dashboard' || currentPage === 'plans') {
      const hub = currentPage === 'plans' ? 'plans' : 'learn';
      setActiveTrackId(null);
      setActiveCategoryId(null);
      if (hub === 'plans') setActiveTopicId(null);
      leaveStudioContext();
      setHubPage(hub === 'plans' ? 'plans' : 'dashboard');
      setRoute(hub);
      writeAppUrl(hub);
    }
  }, [route, shared?.page, leaveStudioContext]);

  useEffect(() => {
    redirectLoginPath();
    redirectLegacyVimPathname();
    redirectLegacyMemoryPathname();
    redirectLegacyLearnPath();
    redirectMovedPath();
    runLegacyAppRedirects(profile);
  }, [profile]);

  useEffect(() => {
    if (route === 'workspace' && problemFocused && activeItemId) writeLastItemId(activeItemId);
  }, [route, problemFocused, activeItemId]);

  useEffect(() => {
    if (typeof location === 'undefined') return;
    const page = parsePageFromPathname(location.pathname);
    if (page === 'learn' && !problemFocused) setHubPage('dashboard');
    else if (page === 'plans' && !problemFocused) setHubPage('plans');
  }, [route, problemFocused]);

  const { navigateToAppUrl } = useLocationSync({
    planStillUnread,
    planUnreadRef,
    viewerRef,
    mapReturnCourseId,
    leaveStudioContext,
    requestPlanUpgrade,
    setMode,
    setActiveItemId,
    setActiveTopicId,
    setActiveTrackId,
    setActiveCategoryId,
    setProblemFocused,
    setCanvasVariant,
    setHubPage,
    setRoute,
  });

  const guardedActions = useMemo(
    () => ({
      setMode,
      setActiveItemId,
      setActiveTopicId,
      setActiveTrackId,
      setActiveCategoryId,
      setProblemFocused,
      setHubPage,
      ...simpleNav.enters,
      enterCourseMap: guardPendingRecordingNavigation(problemOpenNav.enterCourseMap),
      openProblemFromMap: guardPendingRecordingNavigation(problemOpenNav.openProblemFromMap),
      goHome: guardPendingRecordingNavigation(goHome),
      enterWorkspace: guardPendingRecordingNavigation(problemOpenNav.enterWorkspace),
      enterBrowse: guardPendingRecordingNavigation(problemOpenNav.enterBrowse),
      enterCanvas,
      enterProblemInMode: guardPendingRecordingNavigation(problemOpenNav.enterProblemInMode),
      openProblem: guardPendingRecordingNavigation(problemOpenNav.openProblem),
      dismissProblemSourceNotice,
      reportProblemSourceUnavailable: problemOpenNav.reportProblemSourceUnavailable,
      backToBrowse: guardPendingRecordingNavigation(problemOpenNav.backToBrowse),
      enterMobile: guardPendingRecordingNavigation(learnEnters.enterMobile),
      enterVim: guardPendingRecordingNavigation(learnEnters.enterVim),
      enterDojo: guardPendingRecordingNavigation(learnEnters.enterDojo),
      enterGames: learnEnters.enterGames,
      enterLearn: guardPendingRecordingNavigation(learnEnters.enterLearn),
      enterInterviews: guardPendingRecordingNavigation(learnEnters.enterInterviews),
      enterCalendly: guardPendingRecordingNavigation(learnEnters.enterCalendly),
      enterCertifications: guardPendingRecordingNavigation(learnEnters.enterCertifications),
      enterScenes: guardPendingRecordingNavigation(learnEnters.enterScenes),
      enterMemoryRooms: guardPendingRecordingNavigation(learnEnters.enterMemoryRooms),
      enterPlans: guardPendingRecordingNavigation(learnEnters.enterPlans),
      enterMindMaps: guardPendingRecordingNavigation(learnEnters.enterMindMaps),
      enterExperiments: guardPendingRecordingNavigation(learnEnters.enterExperiments),
      enterTech: guardPendingRecordingNavigation(learnEnters.enterTech),
      enterOnboarding: guardPendingRecordingNavigation(learnEnters.enterOnboarding),
      enterAdmin: guardPendingRecordingNavigation(learnEnters.enterAdmin),
      navigateToAppUrl: guardPendingRecordingNavigation(navigateToAppUrl),
    }),
    [
      simpleNav,
      problemOpenNav,
      goHome,
      enterCanvas,
      dismissProblemSourceNotice,
      learnEnters,
      navigateToAppUrl,
    ],
  );

  return useMemo(
    () => ({
      mode,
      activeItemId,
      activeTopicId,
      activeTrackId,
      activeCategoryId,
      problemFocused,
      canvasVariant,
      route,
      hubPage,
      problemSourceNotice,
      ...guardedActions,
    }),
    [
      mode,
      activeItemId,
      activeTopicId,
      activeTrackId,
      activeCategoryId,
      problemFocused,
      canvasVariant,
      route,
      hubPage,
      problemSourceNotice,
      guardedActions,
    ],
  );
}
