import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  useWorkspaceChrome,
  useWorkspaceNavigation,
  type AppRoute,
  type HubPage,
} from '@/store/workspace';
import { ReplayStoreProvider } from '@/store/replay';
import { PersonalizationScopeProvider } from '@/store/user-prefs/personalizationScope';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAccountSession } from '@/platform/session/useAccountSession';
import './shell/registerShellSurfaceSlots';
import { AuthProvider } from '@/shell/auth/AuthProvider';
import { EmbeddedCheckoutProvider } from '@/surfaces/commerce/billing/checkout/EmbeddedCheckoutProvider';
import { useAuthOptional } from '@/platform/session/authContext';
import { GuestMigrationRetryBanner } from '@/shell/auth/GuestMigrationRetryBanner';
import { WorkspaceProviderBridge } from '@/shell/auth/WorkspaceProviderBridge';
import { ErrorBoundary } from './shell/ErrorBoundary';
import { ToastProvider } from '@/shell/ToastProvider';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { SiteConfigProvider } from './shell/config/SiteConfigProvider';
import { FeatureGate } from './shell/config/FeatureGate';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useOverlayParam } from './lib/navigation/overlayRoute';
import { getAnalyticsSurface, isReplaySafeSurface } from './lib/analytics/surfaces';
import { cmsSlugTitle, useCmsPageSlug } from './surfaces/marketing/pages/useCmsPageSlug';
import { AccountStateBanners } from './shell/chrome/AccountStateBanners';
import { AppHeader } from './shell/chrome/AppHeader';
import { AppLauncherSlot } from './shell/chrome/AppLauncherSlot';
import { AppHeaderProvider, useAppHeaderState } from '@/shell/AppHeaderContext';
import { NavRegistryHost } from './shell/chrome/NavRegistryHost';
import { UnifiedRailPlaceholder } from './shell/chrome/WorkspaceNavigation';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import {
  TAB_STRIP_FREE_ROUTES,
  isImmersiveRailSurface,
  isSidebarFreeSurface,
  isUnifiedErpRailSurface,
  useErpPublicPage,
  useHiddenSidebarSurface,
  useJobsPublicPage,
  useSidebarViewer,
  useTabStripViewer,
} from '@/shell/sidebarViewer';
import { setHeaderNavHidden, setUnifiedRailVisible } from './lib/chrome/unifiedRail';
import {
  ErpSidebarHost,
  PlatformPaletteSync,
  ROUTES,
  RouteFallback,
  Shell,
  routeFeatureAvailability,
  routeNeedsCatalog,
  type RouteEntry,
} from './shell/routing/routes';
import { prefetchLearnBoot } from './shell/routing/prefetchLearnChunks';
import { prefetchCatalogProvider, prefetchInterviewRoute } from '@/shell/prefetchRouteChunks';
import { RouteFocusManager } from './shell/routing/RouteFocusManager';
import { GlobalSearchHost } from './shell/search/GlobalSearchHost';
import { openGlobalSearch } from './shell/search/searchEvents';
import { useShortcutsHelpOpen } from './shell/workspace/shortcutsHelpStore';
// Leaf modules only — the overlay itself is the lazy import below, so the
// walkthrough's chunk never lands in the landing bundle.
import {
  hasPageTour,
  hasSeenLearnTour,
  hasSeenPageTour,
  isTourRoute,
  pageToursMuted,
  tourSurfaceOf,
  useLearnTourReplayRequests,
  usePageTourRequests,
} from '@/surfaces/learning/learn/tour';
// Leaf: storage only. The dock itself is the lazy import below.
import { welcomeDockWanted } from '@/surfaces/account/onboarding/dock/welcomeDockState';
import { subscribeWelcomeDockRequest } from '@/surfaces/account/onboarding/freeRoom';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { subscribeSharedAppLocation, useAppPathname } from '@/lib/navigation/useAppLocation';
import { useDojoDialogOpen } from '@/store/dojo/dojoDialogStore';
import { useDojoDialogUrlSync } from '@/store/dojo/useDojoDialogUrlSync';
import { markLearnRouteShellReady } from './lib/performance/learnLoadTiming';
import { canOpenYouTubeStudio } from './lib/adminAccess';
import { HAS_EXTENSION_PACKS } from './lib/extensions/presence';

const ExtensionHooksHost = lazy(() =>
  import('./shell/extensions/ExtensionHooksHost').then((m) => ({ default: m.ExtensionHooksHost })),
);
const ProductSyncHooks = lazy(() =>
  import('./shell/ProductSyncHooks').then((m) => ({ default: m.ProductSyncHooks })),
);
const MaintenanceBanner = lazy(() =>
  import('./shell/config/MaintenanceBanner').then((m) => ({ default: m.MaintenanceBanner })),
);
const BillingProblemBanner = lazy(() =>
  import('@/surfaces/commerce/billing/section/BillingProblemBanner').then((m) => ({
    default: m.BillingProblemBanner,
  })),
);
const AppearanceSyncHooks = lazy(() =>
  import('./shell/AppearanceSyncHooks').then((m) => ({ default: m.AppearanceSyncHooks })),
);
const CatalogSyncHost = lazy(() =>
  prefetchCatalogProvider().then((m) => ({ default: m.CatalogProvider })),
);
const SettingsDialog = lazy(() =>
  import('@/surfaces/account/settings/SettingsDialog').then((m) => ({
    default: m.SettingsDialog,
  })),
);
const ShortcutsHelpHost = lazy(() =>
  import('@/shell/workspace/ShortcutsOverlay').then((m) => ({ default: m.ShortcutsHelpHost })),
);
const DojoDialogHost = lazy(() =>
  import('@/surfaces/learning/dojo/ui/DojoDialogHost').then((m) => ({ default: m.DojoDialogHost })),
);
const FeedbackHost = lazy(() =>
  import('@/surfaces/platform/feedback/FeedbackHost').then((m) => ({ default: m.FeedbackHost })),
);
const AiKeyNudgePopover = lazy(() =>
  import('@/surfaces/account/settings/AiKeyNudgePopover').then((m) => ({
    default: m.AiKeyNudgePopover,
  })),
);
const AuthDialogHost = lazy(() =>
  import('@/shell/auth/AuthDialogHost').then((m) => ({ default: m.AuthDialogHost })),
);
const InterviewSetupHost = lazy(() =>
  import('@/surfaces/learning/learn/interview-setup/InterviewSetupHost').then((m) => ({
    default: m.InterviewSetupHost,
  })),
);
const LearnTours = lazy(() =>
  import('@/surfaces/learning/learn/tour/LearnTours').then((m) => ({ default: m.LearnTours })),
);
const WelcomeDockHost = lazy(() =>
  import('@/surfaces/account/onboarding/dock/WelcomeDockHost').then((m) => ({
    default: m.WelcomeDockHost,
  })),
);
// Learn's own sidebar body, mounted inside the single persistent platform rail on Learn routes.
const AppSidebarLearnSections = lazy(() =>
  import('./shell/chrome/AppSidebarLearnSections').then((m) => ({
    default: m.AppSidebarLearnSections,
  })),
);
const RecordingTools = lazy(() =>
  import('@linearbits/recording-tools').then((m) => ({ default: m.RecordingTools })),
);
// Lazy like AppSidebar: the strip drags @dnd-kit (~15 KiB gz) into whatever
// chunk imports it statically, and it renders nothing on the marketing routes.
const AppTabStrip = lazy(() =>
  import('./shell/chrome/tabs/AppTabStrip').then((m) => ({ default: m.AppTabStrip })),
);
const ProblemSourceUnavailableDialog = lazy(() =>
  import('./surfaces/learning/learn/studio/ProblemSourceUnavailableDialog').then((m) => ({
    default: m.ProblemSourceUnavailableDialog,
  })),
);
const QuickScratchDrawer = lazy(() =>
  import('@/surfaces/learning/learn/scratch/drawer/QuickScratchDrawer').then((m) => ({
    default: m.QuickScratchDrawer,
  })),
);
const WorkspaceFallbackNavigation = lazy(() =>
  import('./shell/chrome/WorkspaceFallbackNavigation').then((m) => ({
    default: m.WorkspaceFallbackNavigation,
  })),
);
const WorkspaceThemeAction = lazy(() =>
  import('./shell/chrome/WorkspaceFallbackNavigation').then((m) => ({
    default: m.WorkspaceThemeAction,
  })),
);
const ProductAnalyticsBridge = lazy(() =>
  import('./surfaces/marketing/analytics/ProductAnalyticsBridge').then((m) => ({
    default: m.ProductAnalyticsBridge,
  })),
);

function ProblemSourceUnavailableDialogGate() {
  const { problemSourceNotice } = useWorkspaceNavigation();
  if (!problemSourceNotice) return null;
  return (
    <ErrorBoundary label="problem-source-dialog" fallback={null}>
      <Suspense fallback={null}>
        <ProblemSourceUnavailableDialog />
      </Suspense>
    </ErrorBoundary>
  );
}

function TabStripPlaceholder() {
  const mobile = useIsMobile();
  if (mobile) return null;
  return (
    <div
      aria-hidden
      className="w-full shrink-0 bg-panel"
      style={{ minHeight: 'var(--studio-tabs-h)' }}
    />
  );
}

/*
 * The on-demand overlays below each sit in their own boundary: a lazy chunk that
 * fails to load (offline, flaky network) otherwise reached the `app` boundary
 * and replaced the whole page. The boundary still runs the stale-deploy reload.
 * No resetKey on purpose — React.lazy caches the rejection, so a reset would
 * only re-throw it and file a second crash report.
 */

/** Mount SettingsDialog only after first open so canvas UI stays out of the landing chunk. */
function SettingsDialogHost() {
  const { settingsOpen } = useWorkspaceChrome();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (settingsOpen) setMounted(true);
  }, [settingsOpen]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="settings-dialog" fallback={null}>
      <Suspense fallback={null}>
        <SettingsDialog />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Same mounted-once gate for the shortcuts overlay: its chunk stays unfetched until first open. */
function ShortcutsHelpGate() {
  const open = useShortcutsHelpOpen();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="shortcuts-help" fallback={null}>
      <Suspense fallback={null}>
        <ShortcutsHelpHost />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same gate for the dojo overlay — its chunk carries the xyflow stylesheet and
 * game registry, which used to download on every landing-page visit.
 */
function DojoDialogGate() {
  useDojoDialogUrlSync();
  const open = useDojoDialogOpen();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="dojo-dialog" fallback={null}>
      <Suspense fallback={null}>
        <DojoDialogHost />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same mounted-once gate as the overlays above. The tours' chunk is fetched only
 * once the learner is on a screen that has something to show: the walkthrough's
 * routes before it has been seen, a screen whose page tour this browser has not
 * had, or any request from Help. A browser that has seen everything it visits
 * fetches nothing.
 *
 * Deliberately never unmounts: the walkthrough crosses from My Learning to the
 * Memory House mid-run, and a gate that dropped on the route change would take
 * the overlay with it.
 */
function LearnTourGate() {
  const { route, hubPage, problemFocused } = useWorkspaceNavigation();
  const surface = tourSurfaceOf({ route, hubPage, problemFocused });
  const replayRequests = useLearnTourReplayRequests();
  const pageTourRequests = usePageTourRequests();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (mounted) return;
    const walkthrough = isTourRoute(route) && (replayRequests > 0 || !hasSeenLearnTour());
    const pageTour =
      hasPageTour(surface) &&
      (pageTourRequests > 0 || (!pageToursMuted() && !hasSeenPageTour(surface)));
    if (walkthrough || pageTour) setMounted(true);
  }, [mounted, route, surface, replayRequests, pageTourRequests]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="learn-tour" fallback={null}>
      <Suspense fallback={null}>
        <LearnTours />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same mounted-once gate for the welcome dock on the free room (Two Sum). Its
 * chunk is fetched only once that problem page is open and the dock is wanted —
 * a "Try free room" request is pending, or a run was left mid-way.
 */
function WelcomeDockGate() {
  const { route, hubPage, problemFocused, activeItemId } = useWorkspaceNavigation();
  const onProblem = tourSurfaceOf({ route, hubPage, problemFocused }) === 'problem';
  const [mounted, setMounted] = useState(false);
  const [dockTick, setDockTick] = useState(0);
  useEffect(() => {
    if (mounted) return;
    const bump = () => setDockTick((n) => n + 1);
    const stopUrl = subscribeAppUrl(bump);
    const stopRequests = subscribeWelcomeDockRequest(bump);
    window.addEventListener('popstate', bump);
    return () => {
      stopUrl();
      stopRequests();
      window.removeEventListener('popstate', bump);
    };
  }, [mounted]);
  useEffect(() => {
    if (!mounted && onProblem && welcomeDockWanted(activeItemId)) setMounted(true);
  }, [mounted, onProblem, activeItemId, dockTick]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="welcome-dock" fallback={null}>
      <Suspense fallback={null}>
        <WelcomeDockHost />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * What the app and route error boundaries reset on. The Library, every problem
 * and the Practice hub are all `route === 'workspace'`, so a crash there keyed
 * on the route alone stayed on screen while the learner picked another problem
 * from the sidebar, the tabs or ⌘K. Inside the workspace the screen and the open
 * item are part of "where the learner is".
 */
function routeBoundaryResetKey(
  route: AppRoute,
  hubPage: HubPage,
  problemFocused: boolean,
  activeItemId: string,
): string {
  if (route !== 'workspace') return route;
  return `${route}:${hubPage}:${problemFocused ? activeItemId : ''}`;
}

/**
 * Routes whose screen stays mounted when the signed-in account leaves. The
 * one-time-token pages strip their token from the URL on mount and hold it
 * across the identity change they exist to perform (a password reset can end
 * the session it ran in), so a remount would lose the token and the result.
 * The sealed apps key their own subtree on the account (see JobsLayout).
 */
const ACCOUNT_BOUNDARY_FREE_ROUTES: ReadonlySet<AppRoute> = new Set<AppRoute>([
  'reset-password',
  'activate',
  'redeem',
  'jobs',
  'erp',
]);

const readOnLandingAlias = () =>
  typeof location !== 'undefined' && location.pathname.replace(/\/+$/, '') === '/home';
const notOnLandingAlias = () => false;

/**
 * '/' and '/home' are one route: the signed-in hub and Learn's landing. The
 * logo moves between them without changing the route, so read the path live.
 */
function useOnLandingAlias(route: AppRoute): boolean {
  return useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'home' ? readOnLandingAlias : notOnLandingAlias,
    notOnLandingAlias,
  );
}

export function AppFrame() {
  const { route, hubPage, canvasVariant, activeItemId, problemFocused } = useWorkspaceNavigation();
  const navResetKey = routeBoundaryResetKey(route, hubPage, problemFocused, activeItemId);
  const { departureCount } = useAccountSession();
  // Held as state so an exempt route keeps its key through a departure, and
  // moving between exempt and keyed routes does not remount on its own.
  const [accountBoundaryKey, setAccountBoundaryKey] = useState(departureCount);
  if (accountBoundaryKey !== departureCount && !ACCOUNT_BOUNDARY_FREE_ROUTES.has(route)) {
    setAccountBoundaryKey(departureCount);
  }
  const auth = useAuthOptional();
  const searchAudienceKey =
    auth?.userId && !auth.isAnonymous ? JSON.stringify([auth.userId, auth.identityEpoch]) : 'guest';
  const { variant: headerVariant } = useAppHeaderState();
  const {
    config: siteConfig,
    settled: siteConfigSettled,
    configTrusted: siteConfigTrusted,
  } = useSiteConfig();
  const cmsSlug = useCmsPageSlug();
  const analyticsSurface = getAnalyticsSurface(route, hubPage, Boolean(cmsSlug));
  const replaySafe = isReplaySafeSurface(analyticsSurface);
  const entry: RouteEntry | undefined = ROUTES[route];
  const pathname = useAppPathname();
  // Was the literal 'Published page' — the CMS row's status, announced to every
  // screen-reader user as the name of the main region on every legal page.
  const isArticlesAdminRoute =
    route === 'admin' && pathname.replace(/\/+$/, '').endsWith('/admin/articles');
  const creatorRecordingTools =
    canOpenYouTubeStudio(auth?.profile ?? null) && !auth?.impersonating && !isArticlesAdminRoute;
  const routeLabel = cmsSlug
    ? cmsSlugTitle(cmsSlug)
    : isArticlesAdminRoute
      ? 'Articles admin'
      : (entry?.label ?? 'Page not found');
  const routeFlagsReady =
    entry != null &&
    routeFeatureAvailability(entry, siteConfig, siteConfigSettled, siteConfigTrusted) ===
      'available';
  // A CMS page cannot be the console, so the slug never overrides this.
  const isAdminRoute = route === 'admin' && !cmsSlug;
  const scratchOverlay = useOverlayParam('scratch');
  const scratchEnabled = useFeatureFlag('scratch');
  const globalSearchEnabled = useFeatureFlag('global_search');
  const drawerNeedsSync = Boolean(
    scratchOverlay && !isAdminRoute && siteConfigSettled && scratchEnabled,
  );
  // The editor flushes on unmount. Keep sync alive through that commit so its
  // own teardown can send the final edit.
  const [drawerWasSyncing, setDrawerWasSyncing] = useState(drawerNeedsSync);
  useEffect(() => setDrawerWasSyncing(drawerNeedsSync), [drawerNeedsSync]);
  const syncEnabled =
    (entry?.sync === true && routeFlagsReady) || drawerNeedsSync || drawerWasSyncing;
  const [syncHooksLoaded, setSyncHooksLoaded] = useState(syncEnabled);
  useEffect(() => {
    if (syncEnabled) setSyncHooksLoaded(true);
  }, [syncEnabled]);
  // CMS pages keep the standard chrome; only explicit route entries opt out
  // (public/standalone surfaces like the mobile swipe app or booking pages).
  const immersiveStudyBoard =
    headerVariant === 'none' &&
    canvasVariant === 'interview' &&
    (route === 'interview' || route === 'workspace');
  const onLandingAlias = useOnLandingAlias(route);
  // `/` renders the Tech Prep landing page for both guests and signed-in learners,
  // bringing its own chrome rather than wrapping it in the workspace rail.
  const ownChrome = immersiveStudyBoard || (route === 'home' && !onLandingAlias);
  const showHeader = cmsSlug ? true : entry?.chrome !== 'none' && !ownChrome;
  const mobile = useIsMobile();
  const { menuOpen, setMenuOpen } = useWorkspaceChrome();
  const sidebarViewer = useSidebarViewer();
  const tabStripViewer = useTabStripViewer();
  // Route eligibility × viewer: marketing/standalone routes never carry the
  // rail; on the routes that do, every visitor gets it.
  const sidebarRoute =
    !cmsSlug &&
    entry != null &&
    entry.chrome !== 'none' &&
    !isSidebarFreeSurface(route, canvasVariant);
  const jobsPublicPage = useJobsPublicPage(route);
  const erpPublicPage = useErpPublicPage(route);
  const hiddenSidebarSurface = useHiddenSidebarSurface(route, problemFocused);
  const showUnifiedErpRail =
    entry != null &&
    entry.chrome !== 'none' &&
    isUnifiedErpRailSurface(route, canvasVariant, cmsSlug) &&
    !jobsPublicPage &&
    !erpPublicPage;
  // Tier 1 full-canvas / inner-sidebar pages hide the persistent rail to 0px and
  // open the exact same sidebar on demand from the header toggle as a slide-over drawer.
  const sidebarHidden = showUnifiedErpRail && hiddenSidebarSurface;
  const drawerOnlyRail = mobile || sidebarHidden;
  // Learn routes keep Learn's own sidebar, now inside the single persistent platform rail.
  const showLearnRailSection = showUnifiedErpRail && sidebarRoute && sidebarViewer;
  const mountLearnRailSection = showLearnRailSection && (!drawerOnlyRail || menuOpen);
  const railStartsCollapsed = showUnifiedErpRail && !sidebarHidden && isImmersiveRailSurface(route);
  const hideHeaderNavPills = showUnifiedErpRail;
  const unifiedRailVisible = showUnifiedErpRail && !drawerOnlyRail;
  const headerNavHidden = showHeader && hideHeaderNavPills && (!mobile || showUnifiedErpRail);
  useEffect(() => {
    if (menuOpen && (!drawerOnlyRail || !showUnifiedErpRail)) setMenuOpen?.(false);
  }, [drawerOnlyRail, menuOpen, setMenuOpen, showUnifiedErpRail]);
  // Close any open slide-over drawer when navigating to another path or problem.
  const drawerNavKey = `${pathname}:${problemFocused ? '1' : '0'}`;
  const lastDrawerNavKeyRef = useRef(drawerNavKey);
  useEffect(() => {
    if (lastDrawerNavKeyRef.current === drawerNavKey) return;
    lastDrawerNavKeyRef.current = drawerNavKey;
    if (sidebarHidden && menuOpen) setMenuOpen?.(false);
  }, [drawerNavKey, menuOpen, setMenuOpen, sidebarHidden]);
  // Let `[` summon/dismiss the slide-over sidebar on desktop Tier 1 hidden pages too.
  useEffect(() => {
    if (!sidebarHidden || mobile) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.key !== '['
      ) {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (
          target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.closest('[role="dialog"],[role="alertdialog"],.cm-editor,.monaco-editor')
        ) {
          return;
        }
      }
      event.preventDefault();
      setMenuOpen(!menuOpen);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, mobile, setMenuOpen, sidebarHidden]);
  // Layout effects: Jobs and the account menu read these on their first paint.
  useLayoutEffect(() => setUnifiedRailVisible(unifiedRailVisible), [unifiedRailVisible]);
  useLayoutEffect(() => setHeaderNavHidden(headerNavHidden), [headerNavHidden]);
  useLayoutEffect(
    () => () => {
      setUnifiedRailVisible(false);
      setHeaderNavHidden(false);
    },
    [],
  );
  // The document-tab strip is workspace chrome like the rail: a guest reading
  // /pricing must not meet a lone "Pricing ×" tab above a marketing page, and
  // a guest's studio session still has the header pills to move around.
  // Rail-free immersive routes still open as tabs.
  // On mobile screens, hide the tab strip to eliminate touch/drag conflicts and reclaim vertical space.
  const showTabs =
    !mobile &&
    !cmsSlug &&
    entry != null &&
    entry.chrome !== 'none' &&
    tabStripViewer &&
    !ownChrome &&
    !TAB_STRIP_FREE_ROUTES.has(route);
  useEffect(() => {
    markLearnRouteShellReady(route);
  }, [route]);

  useEffect(() => {
    if (!entry?.sync || !routeNeedsCatalog(route)) return;
    void import('./surfaces/learning/learn/studio/prefetchStudioSurfaces');
  }, [entry?.sync, route]);

  return (
    <div
      className={
        // Ends the literal before the interpolation: Tailwind 4's scanner does
        // not split a class from a directly following `${`.
        'flex h-full min-h-0 w-full flex-col overflow-clip bg-bg font-sans text-ink antialiased' +
        (replaySafe ? '' : ' ph-no-capture')
      }
      data-route-replay-root={replaySafe ? 'allowed' : 'blocked'}
    >
      {/* href stays as the no-JS fallback, but the click must not write
          `#main-content`: hash-routed surfaces (mobile deck, dojo) parse the
          hash and would lose the session the learner is in. */}
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
        className="sr-only fixed left-4 top-4 z-[100] rounded-full bg-accent px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-md focus:not-sr-only"
      >
        Skip to content
      </a>
      {/* Keyed on the route so a chrome-level crash clears on the next
          navigation (back/forward still reaches the store) instead of leaving
          a blank app whose only exit is a reload. */}
      <ErrorBoundary label="app" resetKey={navResetKey}>
        <RouteFocusManager />
        {showHeader ? (
          <ErrorBoundary label="header" resetKey={route}>
            <AppHeader
              desktopNavHidden={hideHeaderNavPills}
              unifiedRail={showUnifiedErpRail ? (showLearnRailSection ? 'learn' : 'apps') : null}
              sidebarHidden={sidebarHidden}
              workspaceLabel={
                showUnifiedErpRail || isAdminRoute ? routeLabel.split(' — ', 1)[0] : undefined
              }
              appLauncher={
                showUnifiedErpRail ||
                (!erpPublicPage &&
                  !jobsPublicPage &&
                  Boolean(auth && !auth.isAnonymous && (auth.profile || auth.userId))) ? (
                  <AppLauncherSlot />
                ) : undefined
              }
            />
          </ErrorBoundary>
        ) : null}
        <ErrorBoundary label="maintenance-banner" fallback={null}>
          <Suspense fallback={null}>
            <MaintenanceBanner belowHeader={showHeader} />
          </Suspense>
        </ErrorBoundary>
        {showHeader && !isAdminRoute && auth?.userId && !auth.isAnonymous && !auth.loading ? (
          <ErrorBoundary label="billing-problem-banner" fallback={null}>
            <Suspense fallback={null}>
              <BillingProblemBanner />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        <ErrorBoundary label="appearance-sync" fallback={null}>
          <Suspense fallback={null}>
            <AppearanceSyncHooks />
          </Suspense>
        </ErrorBoundary>
        {syncHooksLoaded ? (
          <ErrorBoundary label="product-sync" fallback={null}>
            <Suspense fallback={null}>
              <ProductSyncHooks enabled={syncEnabled} />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        <div className="flex min-h-0 w-full flex-1 overflow-clip">
          {showUnifiedErpRail && (!drawerOnlyRail || menuOpen) ? (
            <Suspense fallback={<UnifiedRailPlaceholder collapsed={railStartsCollapsed} />}>
              <ErrorBoundary
                label="erp-rail"
                fallback={<UnifiedRailPlaceholder collapsed={railStartsCollapsed} />}
              >
                <ErpSidebarHost
                  mobileOpen={drawerOnlyRail && menuOpen}
                  onCloseMobile={() => setMenuOpen(false)}
                  mobileFooter={
                    mobile ? (
                      <Suspense fallback={null}>
                        <WorkspaceThemeAction />
                      </Suspense>
                    ) : undefined
                  }
                  onFallbackSearch={globalSearchEnabled ? openGlobalSearch : undefined}
                  fallbackNavigation={
                    <Suspense fallback={null}>
                      <WorkspaceFallbackNavigation onNavigate={() => setMenuOpen(false)} />
                    </Suspense>
                  }
                  defaultCollapsed={railStartsCollapsed}
                  learnSection={
                    mountLearnRailSection ? (
                      <ErrorBoundary label="learn-rail-section" fallback={null}>
                        <Suspense fallback={null}>
                          <AppSidebarLearnSections
                            {...(drawerOnlyRail ? { onNavigate: () => setMenuOpen(false) } : {})}
                          />
                        </Suspense>
                      </ErrorBoundary>
                    ) : undefined
                  }
                />
              </ErrorBoundary>
            </Suspense>
          ) : null}
          {/* The recent-pages strip is navigation, so it sits above <main>:
              main starts with the page itself, and the route keeps the
              full-height flex column every page lays itself out against. */}
          <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
            {showTabs ? (
              <ErrorBoundary label="tabs" resetKey={route}>
                <Suspense fallback={<TabStripPlaceholder />}>
                  <AppTabStrip />
                </Suspense>
              </ErrorBoundary>
            ) : null}
            <main
              id="main-content"
              tabIndex={-1}
              aria-label={routeLabel}
              className={`flex min-h-0 min-w-0 flex-1 flex-col outline-none${replaySafe ? '' : ' ph-no-capture'}`}
              data-route={route}
              data-route-replay={replaySafe ? 'allowed' : 'blocked'}
            >
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {/* Inner boundary so a route render error swaps the body only —
                  header, sidebar and tabs survive, which is the only way out
                  of the crash that does not need a reload. RouteCatalogBoundary
                  is scoped to just the route body — chrome above it (header,
                  sidebar, tabs, sync hooks, search, dojo) reads catalog data
                  via useCatalog()'s own no-provider fallback (see
                  content/catalogLive.tsx) and does not need to wait behind it.
                  The Shell is keyed on account departures so no screen's
                  component state outlives the account it was loaded for;
                  the catalog provider above it follows the audience itself. */}
                <ErrorBoundary label="route" resetKey={cmsSlug ?? navResetKey}>
                  <RouteCatalogBoundary>
                    <Shell key={accountBoundaryKey} cmsSlug={cmsSlug} />
                  </RouteCatalogBoundary>
                </ErrorBoundary>
              </div>
            </main>
          </div>
        </div>
        <ErrorBoundary label="auth-dialog" fallback={null}>
          <Suspense fallback={null}>
            <AuthDialogHost />
          </Suspense>
        </ErrorBoundary>
        {HAS_EXTENSION_PACKS ? (
          <ErrorBoundary label="extension-hooks" fallback={null}>
            <Suspense fallback={null}>
              <ExtensionHooksHost />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {isAdminRoute ? null : (
          <FeatureGate flags={['interview_setup']}>
            <ErrorBoundary label="interview-setup" fallback={null}>
              <Suspense fallback={null}>
                <InterviewSetupHost />
              </Suspense>
            </ErrorBoundary>
          </FeatureGate>
        )}
        <SettingsDialogHost />
        <ProblemSourceUnavailableDialogGate />
        {/* The learner overlays step aside for the admin console, which brings its
            own. Global search binds ⌘K on `window`, and so does the console's
            command palette — leaving both mounted opens two modal dialogs with two
            focus traps on one keypress, and picking a learner result navigates the
            operator out of the console. */}
        {isAdminRoute ? null : (
          <>
            <FeatureGate flags={['global_search']}>
              <GlobalSearchHost
                audienceKey={searchAudienceKey}
                authLoading={auth?.loading ?? false}
              >
                <ErrorBoundary label="platform-palette-sync" fallback={null}>
                  <Suspense fallback={null}>
                    <PlatformPaletteSync />
                  </Suspense>
                </ErrorBoundary>
              </GlobalSearchHost>
            </FeatureGate>
            <FeatureGate flags={['scratch']}>
              <ErrorBoundary label="quick-scratch" fallback={null}>
                <Suspense fallback={null}>
                  <QuickScratchDrawer />
                </Suspense>
              </ErrorBoundary>
            </FeatureGate>
            <ShortcutsHelpGate />
            {/* Also unbinds the `?game=` URL sync, so a stale link or launcher
                cannot open a dojo with the switch off. */}
            <FeatureGate flags={['dojo']}>
              <DojoDialogGate />
            </FeatureGate>
            <FeatureGate flags={['learn_tour']}>
              <LearnTourGate />
            </FeatureGate>
            <WelcomeDockGate />
          </>
        )}
      </ErrorBoundary>
      {/* Keep feedback mounted when a panel error boundary replaces main — Report
          this must work. The interview console is the exception: its operator
          triages this queue in the Feedback module, and the floating launcher
          would sit on top of the console chrome. */}
      {isAdminRoute ? null : (
        <ErrorBoundary label="feedback" fallback={null}>
          <FeedbackFeatureHost />
        </ErrorBoundary>
      )}
      {!isAdminRoute && auth?.userId && !auth.isAnonymous && !auth.loading ? (
        <ErrorBoundary label="ai-key-nudge" fallback={null}>
          <Suspense fallback={null}>
            <AiKeyNudgePopover />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {creatorRecordingTools ? (
        <ErrorBoundary label="recording-tools" fallback={null}>
          <Suspense fallback={null}>
            {/* A query change (tab, filter) must not remount the overlay and wipe a take's marks. */}
            <RecordingTools key={`${route}:${pathname}`} showLauncher={false} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </div>
  );
}

function FeedbackFeatureHost() {
  // `FeatureGate` rather than a hand-rolled check: it withholds the subtree
  // until the config settles, so the launcher cannot paint on the default and
  // then vanish, and the lazy chunk is never fetched for a dark surface.
  return (
    <FeatureGate flags={['feedback']}>
      <Suspense fallback={null}>
        <FeedbackHost />
      </Suspense>
    </FeatureGate>
  );
}

export function RouteCatalogBoundary({ children }: { children: ReactNode }) {
  const { route } = useWorkspaceNavigation();
  const { config, settled, configTrusted } = useSiteConfig();
  const routeEntry = ROUTES[route];
  const routeAvailable =
    routeFeatureAvailability(routeEntry, config, settled, configTrusted) === 'available';
  const catalogRoute = routeNeedsCatalog(route);
  // Parallelize catalog + studio chunks — do not wait for Catalog Suspense first.
  // Keyed on the route: in the render body this ran on every boundary render
  // (each site-config publish), and the learn/plans/workspace targets read a
  // signed-in hint from localStorage on each call.
  useEffect(() => {
    if (!routeAvailable) return;
    if (route === 'learn') prefetchLearnBoot('learn');
    else if (route === 'plans') prefetchLearnBoot('plans');
    else if (route === 'scenes') prefetchLearnBoot('scenes');
    else if (route === 'memory-rooms') prefetchLearnBoot('memory-rooms');
    else if (route === 'memory-alphabet') prefetchLearnBoot('memory-alphabet');
    else if (route === 'scratch') prefetchLearnBoot('scratch');
    else if (route === 'workspace') prefetchLearnBoot('workspace');
    else if (route === 'interview') prefetchInterviewRoute();
  }, [route, routeAvailable]);
  // A disabled route must not hydrate data or warm chunks before RouteGuard
  // replaces it with the unavailable state.
  if (!routeAvailable) return children;
  if (!catalogRoute) return children;
  return (
    <Suspense fallback={<RouteFallback />}>
      <CatalogSyncHost>{children}</CatalogSyncHost>
    </Suspense>
  );
}

/**
 * Study defaults (layouts, language, deck and book settings) persist in this
 * browser for everyone; Pro's settings sync carries them to the account.
 */
function PersonalizationPrefsScope({ children }: { children: ReactNode }) {
  const { canSave } = usePersonalizationAccess();
  return <PersonalizationScopeProvider enabled={canSave}>{children}</PersonalizationScopeProvider>;
}

export default function App() {
  return (
    <AuthProvider>
      <SiteConfigProvider>
        <EmbeddedCheckoutProvider>
          <PersonalizationPrefsScope>
            <ToastProvider>
              <div className="app-viewport">
                {/* Inside the shell column, not fixed above it: as a flex row the banner
                reserves its own height instead of covering the app header. */}
                <AccountStateBanners />
                <GuestMigrationRetryBanner />
                <WorkspaceProviderBridge>
                  <Suspense fallback={null}>
                    <ProductAnalyticsBridge />
                  </Suspense>
                  <ReplayStoreProvider>
                    <AppHeaderProvider>
                      {/* One nav registry for the header, sidebar and account menu
                        (see navRegistryContext), so a click in one lights the others. */}
                      <NavRegistryHost>
                        <AppFrame />
                      </NavRegistryHost>
                    </AppHeaderProvider>
                  </ReplayStoreProvider>
                </WorkspaceProviderBridge>
              </div>
            </ToastProvider>
          </PersonalizationPrefsScope>
        </EmbeddedCheckoutProvider>
      </SiteConfigProvider>
    </AuthProvider>
  );
}
