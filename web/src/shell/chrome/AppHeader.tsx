import {
  ArrowLeftIcon,
  BotIcon,
  MoonIcon,
  PanelLeftIcon,
  SearchIcon,
  SparklesIcon,
  SunIcon,
} from 'lucide-react';
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { isPlainLeftClick } from '@/lib/navigation/plainLeftClick';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  isExplicitModePathname,
  productModeForPathname,
  rememberProfileOriginMode,
} from '@/lib/navigation/productMode';
import { useNavigationFocusHandoff } from '@/lib/chrome/useNavigationFocusHandoff';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { shortcutHint } from '@/lib/utils/keyboard';
import { useIsMobile, useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useAuth, AuthButton } from '@/shell/auth';
import { GitHubStarsButton } from '@/hooks/GitHubStarsButton';
import { BrandWordmark } from '@/shell/BrandLogo';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { EagleMark } from '@/shell/EagleMark';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { canSpeculateSignedInSession } from '@/store/auth/signedInHint';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { startFreeRoom } from '@/surfaces/account/onboarding/freeRoom';
import { SearchTrigger } from '@/shell/search/SearchTrigger';
import { openGlobalSearch } from '@/shell/search/searchEvents';
import {
  useOptionalWorkspaceChrome,
  useWorkspaceAppearance,
  useWorkspaceNavigation,
} from '@/store/workspace';
import {
  useAppHeaderActionHostRefs,
  useAppHeaderContextMounted,
  useAppHeaderState,
} from '@/shell/AppHeaderContext';
import { toggleAiCoachDrawer, useAiCoachDrawerState } from '@/store/study/aiCoachDrawerStore';
import { HeaderNavigationMark } from './HeaderWayfindingIcons';
const AppHeaderMobileDrawer = preloadableLazy(() =>
  import('./AppHeaderMobileDrawer').then((m) => m.AppHeaderMobileDrawer),
);
import { AppHeaderNav } from './AppHeaderNav';
const CollabHeaderCapsule = lazy(() =>
  import('./CollabHeaderCapsule').then((m) => ({ default: m.CollabHeaderCapsule })),
);
const NotificationCenter = lazy(() =>
  import('./NotificationCenter').then((m) => ({ default: m.NotificationCenter })),
);
const HeaderQuickActions = lazy(() =>
  import('./HeaderQuickActions').then((m) => ({ default: m.HeaderQuickActions })),
);
import { useNavRegistry } from '@/shell/navRegistryContext';
import { MARKETING_ROUTES, useSidebarCarriesMap } from '@/shell/sidebarViewer';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { preloadSidebarDrawer } from '@/shell/sidebarDrawer';
import './appHeader.css';

const ICON_BTN =
  'app-header__icon-btn inline-flex shrink-0 items-center justify-center rounded-lg text-ink2 transition hover:bg-panel2 hover:text-ink';

const PRODUCT_SHORT_NAME = { learn: 'Learn', jobs: 'Jobs', erp: 'ERP' } as const;

const GLOBAL_MENU = '[aria-controls="app-header-mobile-drawer"]';
const HEADER_NAVIGATION = [
  GLOBAL_MENU,
  '#app-header-mobile-drawer',
  '.app-header-nav',
  '.app-header-memory-menu',
  '.app-header-tools-pill__menu',
  '.app-workspace-fallback',
  '#app-workspace-navigation.app-header-drawer',
].join(', ');
const COMPACT_NAV_TARGETS = [GLOBAL_MENU, '[aria-controls="app-workspace-navigation"]'];
const WIDE_NAV_TARGETS = [
  '.app-workspace-fallback [aria-current="page"]',
  '.app-workspace-fallback button',
  '.app-header-nav [aria-current="page"]',
  '.app-header-nav .app-header-nav__pill',
  '.app-header__brand',
];

function openSearchFromHeader(event: MouseEvent<HTMLButtonElement>) {
  openGlobalSearch(event.currentTarget);
}

/**
 * `unifiedRail` names the rail beside this page, which the phone menu opens:
 * `learn` carries Learn's course shelf too, `apps` only the apps.
 */
export function AppHeader({
  desktopNavHidden = false,
  unifiedRail = null,
  sidebarHidden = false,
  workspaceLabel,
  appLauncher,
}: {
  desktopNavHidden?: boolean;
  unifiedRail?: 'learn' | 'apps' | null;
  /** True on Tier 1 full-canvas / inner-sidebar pages where the desktop sidebar hides to 0px and opens as a slide-over drawer. */
  sidebarHidden?: boolean;
  workspaceLabel?: string | undefined;
  /** The app switcher, beside the brand on pages that carry the workspace rail. */
  appLauncher?: ReactNode;
}) {
  const { title, onBack, backLabel, variant = 'full' } = useAppHeaderState();
  const { setActionsHost, setContextHost } = useAppHeaderActionHostRefs();
  const contextMounted = useAppHeaderContextMounted();
  const coachDrawer = useAiCoachDrawerState();
  const nav = useNavRegistry();
  const chrome = useOptionalWorkspaceChrome();
  const sidebarShown = useSidebarCarriesMap();
  const { route, navigateToAppUrl } = useWorkspaceNavigation();
  const pathname = useAppPathname();
  const search = useAppSearch();
  const productMode = productModeForPathname(pathname, search);
  const runtime = useAppRuntime();
  const { theme, setTheme } = useWorkspaceAppearance();
  const auth = useAuth();
  const searchEnabled = useFeatureGate()(['global_search']);
  const inErpRoute = productMode === 'erp';
  const inJobsRoute = productMode === 'jobs';
  const isLearnMode = productMode === 'learn';
  const learnWorkspace = Boolean(
    (unifiedRail != null || desktopNavHidden) && isLearnMode && route !== 'admin',
  );

  useEffect(() => {
    if (isExplicitModePathname(pathname)) {
      rememberProfileOriginMode(productMode);
    }
  }, [pathname, productMode]);
  const isPhone = useIsMobile();
  const isCompactNavigation = useMediaQuery('(max-width: 1023px)');
  const isNarrowControls = useMediaQuery('(max-width: 1279px)');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const hiddenIds = useMemo(
    () =>
      new Set<string>(sidebarShown && !learnWorkspace ? nav.sidebar.map((item) => item.id) : []),
    [nav.sidebar, sidebarShown, learnWorkspace],
  );

  const opensWorkspace =
    (isPhone || sidebarHidden) && unifiedRail != null && typeof chrome?.setMenuOpen === 'function';
  const showLearnDesktopNav = isLearnMode && !desktopNavHidden && route !== 'admin';
  const showGlobalMenu =
    !opensWorkspace &&
    isLearnMode &&
    (isPhone || (unifiedRail == null && isCompactNavigation && !desktopNavHidden));
  const showDesktopTools = !isPhone && (!showGlobalMenu || !isCompactNavigation);
  const focusTargets = opensWorkspace || showGlobalMenu ? COMPACT_NAV_TARGETS : WIDE_NAV_TARGETS;
  useNavigationFocusHandoff(HEADER_NAVIGATION, focusTargets);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname, showGlobalMenu]);

  if (variant === 'none') return null;

  // Ahead of the idle preload when the pointer gets there first.
  const warmDrawer = opensWorkspace
    ? () => preloadSidebarDrawer({ learn: unifiedRail === 'learn' })
    : () => void AppHeaderMobileDrawer.preload();
  const signedIn = Boolean(!auth.isAnonymous && (auth.profile || auth.userId));
  const isLanding = route === 'home' || route === undefined;
  // The brand is the company front door at '/' for everyone; Learn's landing is '/home'.
  const frontDoorHref = `${getAppBasePath()}/`;
  const learnHomeHref = `${getAppBasePath()}/learn`;
  const atFrontDoor = (pathname.replace(/\/+$/, '') || '/') === (getAppBasePath() || '/');
  const workspaceHeader = unifiedRail != null || (desktopNavHidden && route !== 'admin');
  const isMarketingSurface = isLanding || (route ? MARKETING_ROUTES.has(route) : false);
  const showGuestCta = isMarketingSurface && !signedIn && productMode === 'learn';
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const showCenteredErpCommand =
    searchEnabled &&
    !isPhone &&
    !isNarrowControls &&
    desktopNavHidden &&
    inErpRoute &&
    (signedIn || canSpeculateSignedInSession(auth));
  const searchPlaceholder = inErpRoute
    ? 'Search screens & records…'
    : inJobsRoute
      ? 'Search jobs & résumés…'
      : 'Search courses & problems…';
  const surface =
    route === 'jobs' ? 'jobs' : isMarketingSurface && !unifiedRail ? 'landing' : 'app';
  const staticWorkspaceLabel =
    workspaceLabel ??
    (unifiedRail === 'learn'
      ? 'Tech Prep'
      : unifiedRail === 'apps'
        ? inJobsRoute
          ? 'Linear Jobs'
          : inErpRoute
            ? 'Linear ERP'
            : undefined
        : undefined);
  return (
    <>
      <header
        className={`app-header ${variant === 'compact' ? 'app-header--compact' : ''} ${
          isLanding ? 'app-header--landing' : ''
        }`.trim()}
        data-surface={surface}
        data-chrome-density="ultra"
        data-variant={variant}
        data-workspace={staticWorkspaceLabel ? '' : undefined}
        data-product={workspaceHeader ? productMode : undefined}
        data-learn={learnWorkspace ? '' : undefined}
      >
        <div className="app-header__inner">
          <div className="app-header__left">
            {(opensWorkspace || showGlobalMenu) && (
              <button
                tabIndex={0}
                type="button"
                className={`${ICON_BTN} app-header__nav-toggle`}
                onPointerEnter={warmDrawer}
                onFocus={warmDrawer}
                onClick={() => {
                  if (opensWorkspace) chrome?.setMenuOpen(!chrome.menuOpen);
                  else {
                    setDrawerMounted(true);
                    setMobileDrawerOpen((was) => !was);
                  }
                }}
                aria-label={opensWorkspace ? 'Open workspace navigation' : 'Open navigation menu'}
                title={opensWorkspace && !isPhone ? 'Open sidebar ([)' : undefined}
                aria-expanded={opensWorkspace ? Boolean(chrome?.menuOpen) : mobileDrawerOpen}
                aria-haspopup="dialog"
                aria-controls={
                  opensWorkspace ? 'app-workspace-navigation' : 'app-header-mobile-drawer'
                }
              >
                {opensWorkspace ? (
                  <>
                    <PanelLeftIcon className="size-[1.0625rem]" aria-hidden="true" />
                    {workspaceHeader && route !== 'admin' && (
                      <span className="app-header__nav-name" aria-hidden="true">
                        {PRODUCT_SHORT_NAME[productMode]}
                      </span>
                    )}
                  </>
                ) : (
                  <HeaderNavigationMark />
                )}
              </button>
            )}

            <div className="app-header__identity">
              <a
                href={frontDoorHref}
                className="app-header__brand"
                aria-label="LinearBits home"
                aria-current={atFrontDoor ? 'page' : undefined}
                onClick={(event) => {
                  if (!isPlainLeftClick(event)) return;
                  event.preventDefault();
                  navigateToAppUrl(frontDoorHref);
                }}
              >
                <span className="app-header__brand-mark">
                  <EagleMark className="size-[1.0625rem]" />
                </span>
                <BrandWordmark suffix="Bits" className="shrink-0" />
              </a>
              {!isPhone && appLauncher}
            </div>

            <div ref={setContextHost} className="app-header__context" />

            {!onBack && !contextMounted && learnWorkspace && !isPhone && (
              <nav aria-label="Breadcrumb" className="app-header__crumbs">
                <a
                  href={learnHomeHref}
                  className="app-header__crumb"
                  onClick={(event) => {
                    if (!isPlainLeftClick(event)) return;
                    event.preventDefault();
                    navigateToAppUrl(learnHomeHref);
                  }}
                >
                  {staticWorkspaceLabel ?? 'Tech Prep'}
                </a>
                {title && (
                  <>
                    <span className="studio-path-divider" aria-hidden="true" />
                    <span className="app-header__location" aria-current="page" title={title}>
                      {title}
                    </span>
                  </>
                )}
              </nav>
            )}

            {!onBack && !contextMounted && staticWorkspaceLabel && (!learnWorkspace || isPhone) && (
              <>
                {!isPhone && appLauncher ? (
                  <span className="studio-path-divider" aria-hidden="true" />
                ) : null}
                <span
                  className="app-header__location app-header__product-name"
                  title={staticWorkspaceLabel}
                >
                  {staticWorkspaceLabel}
                </span>
              </>
            )}

            {onBack && (
              <button
                tabIndex={0}
                type="button"
                onClick={onBack}
                className="app-header__back"
                aria-label={backLabel ?? 'Back'}
                title={backLabel ?? 'Back'}
              >
                <ArrowLeftIcon className="size-4 shrink-0" aria-hidden="true" />
                <span>{backLabel ?? 'Back'}</span>
              </button>
            )}
          </div>

          {showLearnDesktopNav && !showGlobalMenu && !isPhone && (
            <div className="app-header__center flex min-w-0 flex-1 items-center justify-center">
              <AppHeaderNav
                primary={nav.primary}
                sidebar={nav.sidebar}
                groups={nav.groups}
                hiddenIds={hiddenIds}
              />
            </div>
          )}

          {desktopNavHidden && !isPhone && !showCenteredErpCommand && (
            <div className="app-header__quick">
              <ErrorBoundary label="header-quick-actions" fallback={null}>
                <Suspense fallback={<span className="h-7 w-24 shrink-0" aria-hidden="true" />}>
                  <HeaderQuickActions
                    mode={productMode}
                    signedIn={signedIn || canSpeculateSignedInSession(auth)}
                  />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {showCenteredErpCommand && (
            <div className="app-header__command-center">
              <SearchTrigger
                onOpen={openSearchFromHeader}
                placeholder={searchPlaceholder}
                className="app-header__search app-header__search--center"
              />
            </div>
          )}

          <div ref={setActionsHost} className="app-header__page-actions" />

          <div className="app-header__actions">
            <div className="app-header__utility-cluster">
              {searchEnabled &&
                !showCenteredErpCommand &&
                (isNarrowControls || isPhone ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={openSearchFromHeader}
                    className={ICON_BTN}
                    aria-label="Search workspace"
                    aria-keyshortcuts="Meta+K Control+K"
                    title={`Search workspace (${shortcutHint('K')})`}
                  >
                    <SearchIcon className="size-4" aria-hidden="true" />
                  </button>
                ) : (
                  <SearchTrigger
                    onOpen={openSearchFromHeader}
                    placeholder={searchPlaceholder}
                    className="app-header__search"
                  />
                ))}

              {showDesktopTools && !signedIn && (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={toggleTheme}
                  className={ICON_BTN}
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  {theme === 'dark' ? (
                    <SunIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <MoonIcon className="size-4" aria-hidden="true" />
                  )}
                </button>
              )}

              {showDesktopTools && !workspaceHeader && !inErpRoute && (
                <GitHubStarsButton compact iconOnly={isNarrowControls} />
              )}

              {/* Keyed by account: a direct A→B switch kept A's badge and preferences. */}
              {isLearnMode && route !== 'admin' && (
                <Suspense
                  fallback={<span className="app-header__icon-btn shrink-0" aria-hidden="true" />}
                >
                  <CollabHeaderCapsule
                    compact={isPhone || learnWorkspace}
                    {...(learnWorkspace ? { className: 'app-header__collab' } : {})}
                  />
                </Suspense>
              )}

              {signedIn && isLearnMode && route !== 'admin' && (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => toggleAiCoachDrawer()}
                  className={ICON_BTN}
                  aria-label="AI Coach"
                  aria-pressed={coachDrawer.open}
                  aria-keyshortcuts="Meta+J Control+J"
                  title={`AI Coach (${shortcutHint('J')})`}
                  data-testid="header-ai-coach-trigger"
                >
                  <BotIcon className="size-4" aria-hidden="true" />
                </button>
              )}

              {signedIn && (
                <Suspense
                  fallback={<span className="app-header__icon-btn shrink-0" aria-hidden="true" />}
                >
                  <NotificationCenter key={auth.userId ?? ''} onNavigate={navigateToAppUrl} />
                </Suspense>
              )}
            </div>

            <AuthButton compact={isPhone && signedIn} variant="header" />

            {showGuestCta && !showGlobalMenu && !isPhone && (
              <button
                tabIndex={0}
                type="button"
                className="app-header__cta inline-flex shrink-0 items-center gap-1.5 rounded-lg border-0 bg-primary-solid px-3 py-1.5 text-xs font-semibold text-primary-solid-foreground shadow-[var(--button-shadow-raised)] transition hover:bg-primary-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                onClick={() => startFreeRoom(runtime, navigateToAppUrl)}
              >
                <SparklesIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{PRIMARY_CTA}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {drawerMounted ? (
        <Suspense fallback={null}>
          <AppHeaderMobileDrawer
            open={showGlobalMenu && mobileDrawerOpen}
            onClose={() => setMobileDrawerOpen(false)}
            primary={nav.primary}
            signedIn={signedIn}
            theme={theme}
            onToggleTheme={toggleTheme}
            showGuestCta={showGuestCta}
            onStartRoom={() => startFreeRoom(runtime, navigateToAppUrl)}
            {...(searchEnabled ? { onOpenSearch: openGlobalSearch } : {})}
          />
        </Suspense>
      ) : null}
    </>
  );
}
