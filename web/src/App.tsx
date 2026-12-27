import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BannerStack, BannerStackProvider } from '@linearbits/design/ui/BannerStack';
import { SkipToContent } from '@linearbits/design/ui/SkipToContent';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import { ReplayStoreProvider } from '@/store/replay';
import { useAppSidebarBehavior } from '@/store/user-prefs/appSidebarPrefs';
import { PersonalizationScopeProvider } from '@/store/user-prefs/personalizationScope';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  routeBoundaryResetKey,
  useAccountBoundaryKey,
  useOnLandingAlias,
} from '@/shell/appFrameNavigation';
import { registerShellSurfaceHosts } from './shell/registerShellSurfaceSlots';
import { registerMemoryLanguageHosts } from './shell/routing/registerMemoryLanguageHosts';
import { QueryRuntimeGate, useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { RouteFallback } from '@/shell/RouteFallback';
import { AuthProvider } from '@/shell/auth/AuthProvider';
import { EmbeddedCheckoutProvider } from '@/surfaces/commerce/billing/checkout/EmbeddedCheckoutProvider';
import { useAuthOptional } from '@/platform/session/authContext';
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
import { AppHeaderProvider, useAppHeaderState } from '@/shell/AppHeaderContext';
import { NavRegistryHost } from './shell/chrome/NavRegistryHost';
import { RootCollabBridgeProvider } from './surfaces/collaboration/collab/RootCollabBridgeProvider';
const loadToolkitHub = () => import('./surfaces/career/interview/toolkit/CollabToolkitHubPanel');
import { UnifiedRailPlaceholder } from './shell/chrome/WorkspaceNavigation';
import { SidebarDrawerSkeleton } from './shell/chrome/SidebarDrawerSkeleton';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import {
  isImmersiveRailSurface,
  isSidebarFreeSurface,
  isUnifiedErpRailSurface,
  useErpPublicPage,
  useHiddenSidebarSurface,
  useJobsPublicPage,
  useSidebarViewer,
} from '@/shell/sidebarViewer';
import { useCompanyPage } from '@/shell/companyPage';
import { SiteOnly } from '@/shell/SiteOnly';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { lazy, Suspense } from 'react';
import { useAppDrawerBehavior } from './shell/useAppDrawerBehavior';
import { ROUTES, Shell, routeFeatureAvailability, type RouteEntry } from './shell/routing/routes';
import { prefetchAppHeader } from './shell/prefetchFrameChunks';
import { lazyOf } from './shell/preloadableLazy';
import { useWarmLinks } from './shell/routing/useWarmLinks';
import { RouteFocusManager } from './shell/routing/RouteFocusManager';
import { AppSidebarLearnSections } from '@/shell/sidebarDrawer';
import { useRoutePainted, useSidebarDrawerPreload } from '@/shell/useAfterRoutePaint';
import { GlobalSearchHost } from './shell/search/GlobalSearchHost';
import { AppConfirmDialogHost } from './shell/chrome/AppConfirmDialogHost';
import { openGlobalSearch } from './shell/search/searchEvents';
import {
  DojoDialogGate,
  LearnTourGate,
  ProblemSourceUnavailableDialogGate,
  RouteCatalogBoundary,
  SettingsDialogHost,
  ShortcutsHelpGate,
  WelcomeDockGate,
} from './shell/appOverlayGates';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { markLearnRouteShellReady } from './lib/performance/learnLoadTiming';
import { canOpenYouTubeStudio } from './lib/adminAccess';
import { HAS_EXTENSION_PACKS } from './lib/extensions/presence';
import { routeNeedsCatalog } from './shell/routing/routes';
export { RouteCatalogBoundary } from './shell/appOverlayGates';

const AppHeader = lazyOf(prefetchAppHeader, (m) => m.AppHeader);
const AppLauncherSlot = lazyOf(
  () => import('./shell/chrome/AppLauncherSlot'),
  (m) => m.AppLauncherSlot,
);
const AiCoachDrawerHost = lazyOf(
  () => import('./shell/AiCoachDrawerHost'),
  (m) => m.AiCoachDrawerHost,
);
const GuestMigrationRetryBanner = lazyOf(
  () => import('./shell/auth/GuestMigrationRetryBanner'),
  (m) => m.GuestMigrationRetryBanner,
);
const ExtensionHooksHost = lazy(() =>
  import('./shell/extensions/ExtensionHooksHost').then((m) => ({ default: m.ExtensionHooksHost })),
);
const ProductSyncHooks = lazyOf(
  () => import('./shell/ProductSyncHooks'),
  (m) => m.ProductSyncHooks,
);
const MaintenanceBanner = lazy(() =>
  import('./shell/config/MaintenanceBanner').then((m) => ({ default: m.MaintenanceBanner })),
);
const BillingProblemBanner = lazy(() =>
  import('@/surfaces/commerce/billing/section/BillingProblemBanner').then((m) => ({
    default: m.BillingProblemBanner,
  })),
);
import { ErpSidebarHost, PlatformPaletteSync } from './shell/routing/routes';
const AppearanceSyncHooks = lazy(() =>
  import('./shell/AppearanceSyncHooks').then((m) => ({ default: m.AppearanceSyncHooks })),
);
import { FeedbackFeatureHost } from './shell/FeedbackFeatureHost';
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
const RecordingTools = lazy(() =>
  import('@linearbits/recording-tools').then((m) => ({ default: m.RecordingTools })),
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

export function AppFrame() {
  const { route, hubPage, canvasVariant, activeItemId, problemFocused } = useWorkspaceNavigation();
  const accountBoundaryKey = useAccountBoundaryKey(route);
  const navResetKey = routeBoundaryResetKey(route, hubPage, problemFocused, activeItemId);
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
  const search = useAppSearch();
  const productMode = productModeForPathname(pathname, search);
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
  const companyPage = useCompanyPage();
  const showHeader = cmsSlug ? true : entry?.chrome !== 'none' && !ownChrome && !companyPage;
  const mobile = useIsMobile();
  const { menuOpen, setMenuOpen } = useWorkspaceChrome();
  const sidebarViewer = useSidebarViewer();
  const fallbackBehavior = useAppSidebarBehavior();
  const fallbackSidebarProps = useMemo(() => ({ fallbackBehavior }), [fallbackBehavior]);
  // Route eligibility × viewer: marketing/standalone routes never carry the
  // rail; on the routes that do, every visitor gets it.
  const sidebarRoute =
    !cmsSlug &&
    entry != null &&
    entry.chrome !== 'none' &&
    !isSidebarFreeSurface(route, canvasVariant);
  const jobsPublicPage = useJobsPublicPage(route);
  const erpPublicPage = useErpPublicPage(route);
  // LandingShell routes render their own <header>, <nav>, <main id="main-content">, and <footer>.
  const usesLandingShell =
    route === 'home' || route === 'company' || erpPublicPage || jobsPublicPage;
  const MainRegion = usesLandingShell ? 'div' : 'main';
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
  // Closed overlays every page carries; mounted at boot, their chunks delay the route's own.
  const routePainted = useRoutePainted();
  useWarmLinks();
  const drawerClosed = showUnifiedErpRail && drawerOnlyRail && !menuOpen;
  useSidebarDrawerPreload(drawerClosed, showLearnRailSection);
  const railStartsCollapsed = showUnifiedErpRail && !sidebarHidden && isImmersiveRailSurface(route);
  const railPlaceholder = <UnifiedRailPlaceholder collapsed={railStartsCollapsed} />;
  const hideHeaderNavPills = showUnifiedErpRail;
  const unifiedRailVisible = showUnifiedErpRail && !drawerOnlyRail;
  const headerNavHidden = showHeader && hideHeaderNavPills && (!mobile || showUnifiedErpRail);
  useAppDrawerBehavior({
    pathname,
    problemFocused,
    mobile,
    sidebarHidden,
    drawerOnlyRail,
    showUnifiedErpRail,
    unifiedRailVisible,
    headerNavHidden,
    menuOpen,
    setMenuOpen,
  });
  // The global tab strip was retired in favor of the persistent left rail and
  // each page's own static compact header.
  useEffect(() => {
    markLearnRouteShellReady(route);
  }, [route]);

  const runtime = useAppRuntime();
  useEffect(() => {
    if (!entry?.sync || !routeNeedsCatalog(route)) return;
    void import('./surfaces/learning/panels/prefetchStudioSurfaces').then((m) =>
      m.installStudioSurfaceWarmer(runtime),
    );
  }, [entry?.sync, route, runtime]);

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
      <SkipToContent
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      />
      {/* Keyed on the route so a chrome-level crash clears on the next
          navigation (back/forward still reaches the store) instead of leaving
          a blank app whose only exit is a reload. */}
      <ErrorBoundary label="app" resetKey={navResetKey}>
        <RouteFocusManager />
        {showHeader ? (
          <ErrorBoundary label="header" resetKey={route}>
            <Suspense fallback={<div className="app-header-space" aria-hidden="true" />}>
              <AppHeader
                desktopNavHidden={hideHeaderNavPills}
                unifiedRail={showUnifiedErpRail ? (showLearnRailSection ? 'learn' : 'apps') : null}
                sidebarHidden={sidebarHidden}
                workspaceLabel={
                  isAdminRoute
                    ? 'Admin console'
                    : showUnifiedErpRail
                      ? productMode === 'jobs'
                        ? 'Linear Jobs'
                        : productMode === 'erp'
                          ? 'Linear ERP'
                          : 'Tech Prep'
                      : undefined
                }
                appLauncher={
                  // Tech Prep's rail lists all of its apps and switches product itself.
                  (showUnifiedErpRail && productMode !== 'learn') ||
                  (!showUnifiedErpRail &&
                    !erpPublicPage &&
                    !jobsPublicPage &&
                    Boolean(auth && !auth.isAnonymous && (auth.profile || auth.userId))) ? (
                    <Suspense fallback={null}>
                      <AppLauncherSlot />
                    </Suspense>
                  ) : undefined
                }
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        <SiteOnly>
          <ErrorBoundary label="maintenance-banner" fallback={null}>
            <Suspense fallback={null}>
              <MaintenanceBanner belowHeader={showHeader} />
            </Suspense>
          </ErrorBoundary>
        </SiteOnly>
        {showHeader && !isAdminRoute && auth?.userId && !auth.isAnonymous && !auth.loading ? (
          <ErrorBoundary label="billing-problem-banner" fallback={null}>
            <QueryRuntimeGate fallback={null}>
              <Suspense fallback={null}>
                <BillingProblemBanner />
              </Suspense>
            </QueryRuntimeGate>
          </ErrorBoundary>
        ) : null}
        <ErrorBoundary label="appearance-sync" fallback={null}>
          <Suspense fallback={null}>
            <AppearanceSyncHooks />
          </Suspense>
        </ErrorBoundary>
        {syncHooksLoaded ? (
          <ErrorBoundary label="product-sync" fallback={null}>
            <QueryRuntimeGate fallback={null}>
              <Suspense fallback={null}>
                <ProductSyncHooks enabled={syncEnabled} />
              </Suspense>
            </QueryRuntimeGate>
          </ErrorBoundary>
        ) : null}
        <div className="flex min-h-0 w-full flex-1 overflow-clip">
          {showUnifiedErpRail && (!drawerOnlyRail || menuOpen) ? (
            <Suspense fallback={drawerOnlyRail ? <SidebarDrawerSkeleton /> : railPlaceholder}>
              <ErrorBoundary label="erp-rail" fallback={railPlaceholder}>
                <ErpSidebarHost
                  {...fallbackSidebarProps}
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
          {/* The route keeps the full-height flex column every page lays itself out against. */}
          <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
            <MainRegion
              id={usesLandingShell ? undefined : 'main-content'}
              tabIndex={usesLandingShell ? undefined : -1}
              aria-label={usesLandingShell ? undefined : routeLabel}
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
                  <QueryRuntimeGate fallback={<RouteFallback />}>
                    <RouteCatalogBoundary>
                      <Shell key={accountBoundaryKey} cmsSlug={cmsSlug} />
                    </RouteCatalogBoundary>
                  </QueryRuntimeGate>
                </ErrorBoundary>
              </div>
            </MainRegion>
          </div>
        </div>
        <SiteOnly>
          <ErrorBoundary label="auth-dialog" fallback={null}>
            <Suspense fallback={null}>
              <AuthDialogHost />
            </Suspense>
          </ErrorBoundary>
        </SiteOnly>
        {HAS_EXTENSION_PACKS ? (
          <ErrorBoundary label="extension-hooks" fallback={null}>
            <Suspense fallback={null}>
              <ExtensionHooksHost />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {isAdminRoute || companyPage || !routePainted ? null : (
          <FeatureGate flags={['interview_setup']}>
            <ErrorBoundary label="interview-setup" fallback={null}>
              <QueryRuntimeGate fallback={null}>
                <Suspense fallback={null}>
                  <InterviewSetupHost />
                </Suspense>
              </QueryRuntimeGate>
            </ErrorBoundary>
          </FeatureGate>
        )}
        <SiteOnly>
          <SettingsDialogHost />
          <ProblemSourceUnavailableDialogGate />
        </SiteOnly>
        {/* The learner overlays step aside for the admin console, which brings its
            own. Global search binds ⌘K on `window`, and so does the console's
            command palette — leaving both mounted opens two modal dialogs with two
            focus traps on one keypress, and picking a learner result navigates the
            operator out of the console. */}
        {isAdminRoute || companyPage ? null : (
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
            {routePainted || scratchOverlay ? (
              <FeatureGate flags={['scratch']}>
                <ErrorBoundary label="quick-scratch" fallback={null}>
                  <QueryRuntimeGate fallback={null}>
                    <Suspense fallback={null}>
                      <QuickScratchDrawer />
                    </Suspense>
                  </QueryRuntimeGate>
                </ErrorBoundary>
              </FeatureGate>
            ) : null}
            <ShortcutsHelpGate />
            {/* Also unbinds the `?game=` URL sync, so a stale link or launcher
                cannot open a dojo with the switch off. */}
            <FeatureGate flags={['dojo']}>
              <DojoDialogGate />
            </FeatureGate>
            <FeatureGate flags={['learn_tour']}>
              <LearnTourGate ready={routePainted} />
            </FeatureGate>
            <WelcomeDockGate />
          </>
        )}
      </ErrorBoundary>
      {/* Keep feedback available after a panel failure and off the interview console. */}
      {isAdminRoute || companyPage ? null : (
        <ErrorBoundary label="feedback" fallback={null}>
          <FeedbackFeatureHost />
        </ErrorBoundary>
      )}
      {!isAdminRoute && !companyPage && (
        <Suspense fallback={null}>
          <AiCoachDrawerHost disabled={false} />
        </Suspense>
      )}
      {!isAdminRoute && !companyPage && auth?.userId && !auth.isAnonymous && !auth.loading ? (
        <ErrorBoundary label="ai-key-nudge" fallback={null}>
          <QueryRuntimeGate fallback={null}>
            <Suspense fallback={null}>
              <AiKeyNudgePopover />
            </Suspense>
          </QueryRuntimeGate>
        </ErrorBoundary>
      ) : null}
      {creatorRecordingTools && !companyPage ? (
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

/**
 * Study defaults (layouts, language, deck and book settings) persist in this
 * browser for everyone; Pro's settings sync carries them to the account.
 */
function PersonalizationPrefsScope({ children }: { children: ReactNode }) {
  const { canSave } = usePersonalizationAccess();
  return <PersonalizationScopeProvider enabled={canSave}>{children}</PersonalizationScopeProvider>;
}

export default function App() {
  const runtime = useAppRuntime();
  registerShellSurfaceHosts(runtime);
  registerMemoryLanguageHosts(runtime);
  return (
    <AuthProvider>
      <SiteConfigProvider>
        <EmbeddedCheckoutProvider>
          <PersonalizationPrefsScope>
            <ToastProvider>
              <BannerStackProvider>
                <div className="app-viewport">
                  {/* Reserve banner height within the shell column. */}
                  <SiteOnly>
                    <AccountStateBanners />
                    <Suspense fallback={null}>
                      <GuestMigrationRetryBanner />
                    </Suspense>
                  </SiteOnly>
                  <WorkspaceProviderBridge>
                    <Suspense fallback={null}>
                      <ProductAnalyticsBridge />
                    </Suspense>
                    <ReplayStoreProvider>
                      <AppHeaderProvider>
                        {/* One nav registry for the header, sidebar and account menu
                          (see navRegistryContext), so a click in one lights the others. */}
                        <NavRegistryHost>
                          <RootCollabBridgeProvider toolkitPanelLoader={loadToolkitHub}>
                            <AppFrame />
                            <AppConfirmDialogHost />
                            <SiteOnly>
                              <BannerStack />
                            </SiteOnly>
                          </RootCollabBridgeProvider>
                        </NavRegistryHost>
                      </AppHeaderProvider>
                    </ReplayStoreProvider>
                  </WorkspaceProviderBridge>
                </div>
              </BannerStackProvider>
            </ToastProvider>
          </PersonalizationPrefsScope>
        </EmbeddedCheckoutProvider>
      </SiteConfigProvider>
    </AuthProvider>
  );
}
