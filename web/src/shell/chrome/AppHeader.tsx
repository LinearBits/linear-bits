import {
  ArrowLeft,
  FolderTree,
  GraduationCap,
  Moon,
  PanelLeft,
  PanelTopClose,
  PanelTopOpen,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { useNavigationFocusHandoff } from '@/lib/chrome/useNavigationFocusHandoff';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { shortcutHint } from '@/lib/utils/keyboard';
import { useIsMobile, useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useAuth, AuthButton } from '@/shell/auth';
import { GitHubStarsButton } from '@/hooks/GitHubStarsButton';
import { BrandWordmark } from '@/shell/BrandLogo';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { EagleMark } from '@/shell/EagleMark';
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
  useAppHeaderModuleNavClaimed,
  useAppHeaderModuleNavHostRef,
  useAppHeaderState,
} from '@/shell/AppHeaderContext';
import { AppContextIdentitySlot, AppContextSectionsSlot } from './AppContextSlot';
import { HeaderNavigationMark } from './HeaderWayfindingIcons';
const AppHeaderMobileDrawer = lazy(() =>
  import('./AppHeaderMobileDrawer').then((m) => ({ default: m.AppHeaderMobileDrawer })),
);
import { AppHeaderNav } from './AppHeaderNav';
const CollabHeaderCapsule = lazy(() =>
  import('./CollabHeaderCapsule').then((m) => ({ default: m.CollabHeaderCapsule })),
);
const NotificationCenter = lazy(() =>
  import('./NotificationCenter').then((m) => ({ default: m.NotificationCenter })),
);
import { useNavRegistry } from '@/shell/navRegistryContext';
import { MARKETING_ROUTES, useSidebarCarriesMap } from '@/shell/sidebarViewer';
import './appHeader.css';

const ICON_BTN =
  'app-header__icon-btn inline-flex shrink-0 items-center justify-center rounded-lg text-ink2 transition hover:bg-panel2 hover:text-ink';

const GLOBAL_MENU = '[aria-controls="app-header-mobile-drawer"]';
const APP_CONTEXT_TRIGGER = '.app-context__trigger';
const APP_CONTEXT_DISCLOSURE = `${APP_CONTEXT_TRIGGER}, .app-context-menu`;
const HEADER_NAVIGATION = [
  GLOBAL_MENU,
  '#app-header-mobile-drawer',
  '.app-context-tabs',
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
const APP_CONTEXT_NAV_TARGETS = [APP_CONTEXT_TRIGGER, ...COMPACT_NAV_TARGETS, ...WIDE_NAV_TARGETS];

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0;
}

function openSearchFromHeader(event: MouseEvent<HTMLButtonElement>) {
  openGlobalSearch(event.currentTarget);
}

/**
 * `unifiedRail` names the rail beside this page, which the phone menu opens:
 * `learn` carries Learn's course shelf too, `apps` only the apps.
 */
const CHROME_ULTRA_KEY = 'lb:chrome-ultra-compact';

function readChromeUltra(): boolean {
  try {
    return typeof window === 'undefined' || window.localStorage.getItem(CHROME_ULTRA_KEY) !== '0';
  } catch {
    return true;
  }
}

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
  const { onBack, backLabel, title, variant = 'full' } = useAppHeaderState();
  const { setActionsHost, setPageBarHost } = useAppHeaderActionHostRefs();
  const setModuleNavHost = useAppHeaderModuleNavHostRef();
  const moduleNavClaimed = useAppHeaderModuleNavClaimed();
  const nav = useNavRegistry();
  const chrome = useOptionalWorkspaceChrome();
  const sidebarShown = useSidebarCarriesMap();
  const { route, navigateToAppUrl } = useWorkspaceNavigation();
  const pathname = useAppPathname();
  const { theme, setTheme } = useWorkspaceAppearance();
  const auth = useAuth();
  const searchEnabled = useFeatureGate()(['global_search']);
  const inErpRoute = pathname === '/erp' || pathname.startsWith('/erp/');
  const isPhone = useIsMobile();
  const isCompactNavigation = useMediaQuery('(max-width: 1023px)');
  const isNarrowControls = useMediaQuery('(max-width: 1279px)');
  const inlineSectionsRef = useRef<HTMLDivElement>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [ultraCompact, setUltraCompact] = useState<boolean>(readChromeUltra);

  const toggleUltraCompact = () => {
    const next = !ultraCompact;
    setUltraCompact(next);
    try {
      window.localStorage.setItem(CHROME_ULTRA_KEY, next ? '1' : '0');
    } catch {
      // The density control also works without storage.
    }
  };
  const [scrolled, setScrolled] = useState(false);
  const hiddenIds = useMemo(
    () => new Set<string>(sidebarShown ? nav.sidebar.map((item) => item.id) : []),
    [nav.sidebar, sidebarShown],
  );

  const opensWorkspace =
    (isPhone || sidebarHidden) && unifiedRail != null && typeof chrome?.setMenuOpen === 'function';
  const showGlobalMenu =
    !opensWorkspace &&
    (isPhone || ((isCompactNavigation || moduleNavClaimed) && !desktopNavHidden));
  const showDesktopTools = !isPhone && (!showGlobalMenu || !isCompactNavigation);
  // Where the rail replaces the global pills, the centre holds the current app's sections.
  const hasAppContext = Boolean(appLauncher) && desktopNavHidden;
  const appSectionsInline = hasAppContext && !isCompactNavigation && !moduleNavClaimed;
  const generalFocusTargets =
    opensWorkspace || showGlobalMenu ? COMPACT_NAV_TARGETS : WIDE_NAV_TARGETS;
  const focusTargets =
    hasAppContext && !appSectionsInline ? APP_CONTEXT_NAV_TARGETS : generalFocusTargets;
  useNavigationFocusHandoff(HEADER_NAVIGATION, focusTargets);

  useEffect(() => {
    const sections = inlineSectionsRef.current;
    const from = document.activeElement;
    if (!appSectionsInline || !sections || !from?.closest(APP_CONTEXT_DISCLOSURE)) return;

    const focusSection = () => {
      if (document.activeElement !== from) return true;
      const target =
        sections.querySelector<HTMLElement>('[aria-current="page"]') ??
        sections.querySelector<HTMLElement>('a');
      if (!target) return false;
      target.focus({ preventScroll: true });
      return true;
    };

    if (focusSection()) return;
    // The section links may mount after the rest of the header.
    const observer = new MutationObserver(() => {
      if (focusSection()) observer.disconnect();
    });
    observer.observe(sections, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [appSectionsInline]);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname, showGlobalMenu]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setScrolled(false);
    const primaryScrollerCache = new WeakMap<HTMLElement, boolean>();
    let mainEl: HTMLElement | null = document.getElementById('main-content');
    let rafId: number | null = null;
    let pendingTarget: HTMLElement | null = null;

    const isPrimaryScroller = (target: HTMLElement): boolean => {
      const cached = primaryScrollerCache.get(target);
      if (cached !== undefined) return cached;
      if (!mainEl || !mainEl.isConnected) mainEl = document.getElementById('main-content');
      if (!mainEl || !mainEl.contains(target)) {
        primaryScrollerCache.set(target, false);
        return false;
      }
      for (
        let parent = target.parentElement;
        parent && parent !== mainEl;
        parent = parent.parentElement
      ) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) {
          primaryScrollerCache.set(target, false);
          return false;
        }
      }
      const primary = /auto|scroll/.test(getComputedStyle(target).overflowY);
      primaryScrollerCache.set(target, primary);
      return primary;
    };

    const flush = () => {
      rafId = null;
      const target = pendingTarget;
      pendingTarget = null;
      if (!target || !target.isConnected) return;
      const nextScrolled = target.scrollTop > 8;
      setScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
    };

    const onScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !isPrimaryScroller(target)) return;
      pendingTarget = target;
      if (rafId === null) {
        rafId = requestAnimationFrame(flush);
      }
    };

    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  if (variant === 'none') return null;

  const signedIn = Boolean(!auth.isAnonymous && (auth.profile || auth.userId));
  const isLanding = route === 'home' || route === undefined;
  // The brand is the company front door at '/' for everyone; Learn's landing is '/home'.
  const frontDoorHref = `${getAppBasePath()}/`;
  const atFrontDoor = (pathname.replace(/\/+$/, '') || '/') === (getAppBasePath() || '/');
  const isMarketingSurface = isLanding || (route ? MARKETING_ROUTES.has(route) : false);
  const showGuestCta = isMarketingSurface && !signedIn;
  const hasSidebarNav = sidebarShown && Boolean(nav.sidebar.length || nav.groups.length);
  // From 768px the unified rail is on screen, so the shelf button has nothing to open.
  const showTabletCourseShelfBtn =
    !isPhone &&
    isNarrowControls &&
    hasSidebarNav &&
    unifiedRail == null &&
    typeof chrome?.setMenuOpen === 'function';

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const surface =
    route === 'jobs' ? 'jobs' : isMarketingSurface && !unifiedRail ? 'landing' : 'app';
  const locationLabel = workspaceLabel && (title || workspaceLabel);
  return (
    <>
      <header
        className={`app-header ${variant === 'compact' ? 'app-header--compact' : ''} ${
          isLanding ? 'app-header--landing' : ''
        }`.trim()}
        data-surface={surface}
        data-chrome-density={ultraCompact ? 'ultra' : undefined}
        data-variant={variant}
        data-scrolled={scrolled ? '' : undefined}
        data-workspace={workspaceLabel ? '' : undefined}
      >
        <div className="app-header__inner">
          <div className="app-header__left">
            {(opensWorkspace || showGlobalMenu) && (
              <button
                type="button"
                className={`${ICON_BTN} app-header__nav-toggle`}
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
                  <PanelLeft className="size-[1.0625rem]" aria-hidden="true" />
                ) : (
                  <HeaderNavigationMark />
                )}
              </button>
            )}

            {showTabletCourseShelfBtn && (
              <button
                type="button"
                className={ICON_BTN}
                onClick={() => chrome?.setMenuOpen(!chrome.menuOpen)}
                aria-label={chrome?.menuOpen ? 'Close course shelf' : 'Open course shelf'}
                aria-expanded={Boolean(chrome?.menuOpen)}
                title="Course shelf & topics"
              >
                <FolderTree className="h-4 w-4" aria-hidden="true" />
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
              {appLauncher}
            </div>

            {hasAppContext && <span className="studio-path-divider" aria-hidden="true" />}
            {!onBack &&
              !(isPhone && moduleNavClaimed) &&
              (appLauncher ? (
                <AppContextIdentitySlot
                  fallbackLabel={locationLabel}
                  pageTitle={title}
                  sectionsInline={appSectionsInline}
                />
              ) : (
                locationLabel && (
                  <span className="app-header__location" title={locationLabel}>
                    {locationLabel}
                  </span>
                )
              ))}

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="app-header__back"
                aria-label={backLabel ?? 'Back'}
                title={backLabel ?? 'Back'}
              >
                <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                <span>{backLabel ?? 'Back'}</span>
              </button>
            )}
          </div>

          {!desktopNavHidden && !moduleNavClaimed && !showGlobalMenu && !isPhone && (
            <div className="app-header__center flex min-w-0 flex-1 items-center justify-center">
              <AppHeaderNav
                primary={nav.primary}
                sidebar={nav.sidebar}
                groups={nav.groups}
                hiddenIds={hiddenIds}
              />
            </div>
          )}

          {appSectionsInline && (
            <div
              ref={inlineSectionsRef}
              className="app-header__center app-header__center--sections"
            >
              <AppContextSectionsSlot />
            </div>
          )}

          <div ref={setModuleNavHost} className="app-header__center app-header__module-nav" />
          <div ref={setActionsHost} className="app-header__page-actions" />

          <div className="app-header__actions">
            {unifiedRail != null &&
              !isPhone &&
              !showGlobalMenu &&
              (inErpRoute || pathname === '/jobs' || pathname.startsWith('/jobs/')) && (
                <a
                  href="/learn"
                  onClick={(event) => {
                    if (!isPlainLeftClick(event)) return;
                    event.preventDefault();
                    navigateToAppUrl('/learn');
                  }}
                  className="app-header__workspace-switch"
                  aria-label="← Tech Prep"
                  title="Switch to Tech Prep"
                >
                  <GraduationCap className="size-4" aria-hidden="true" />
                  <span>Tech Prep</span>
                </a>
              )}
            <div className="app-header__utility-cluster">
              {searchEnabled &&
                (isNarrowControls || isPhone ? (
                  <button
                    type="button"
                    onClick={openSearchFromHeader}
                    className={ICON_BTN}
                    aria-label="Search workspace"
                    aria-keyshortcuts="Meta+K Control+K"
                    title={`Search workspace (${shortcutHint('K')})`}
                  >
                    <Search className="size-4" aria-hidden="true" />
                  </button>
                ) : (
                  <SearchTrigger onOpen={openSearchFromHeader} className="app-header__search" />
                ))}

              {showDesktopTools && (
                <button
                  type="button"
                  onClick={toggleUltraCompact}
                  className={`${ICON_BTN} app-header__density`}
                  aria-pressed={ultraCompact}
                  aria-label="Ultra-compact header"
                  title={
                    ultraCompact
                      ? 'Ultra-compact chrome (click for standard)'
                      : 'Switch to ultra-compact chrome'
                  }
                >
                  {ultraCompact ? (
                    <PanelTopOpen className="size-4" aria-hidden="true" />
                  ) : (
                    <PanelTopClose className="size-4" aria-hidden="true" />
                  )}
                </button>
              )}

              {showDesktopTools && (
                <button
                  type="button"
                  onClick={toggleTheme}
                  className={ICON_BTN}
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  {theme === 'dark' ? (
                    <Sun className="size-4" aria-hidden="true" />
                  ) : (
                    <Moon className="size-4" aria-hidden="true" />
                  )}
                </button>
              )}

              {showDesktopTools && <GitHubStarsButton compact iconOnly={isNarrowControls} />}

              {/* Keyed by account: a direct A→B switch kept A's badge and preferences. */}
              {!inErpRoute &&
                pathname !== '/jobs' &&
                !pathname.startsWith('/jobs/') &&
                route !== 'admin' && (
                  <Suspense fallback={null}>
                    <CollabHeaderCapsule compact={isPhone} />
                  </Suspense>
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
                type="button"
                className="app-header__cta inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                onClick={() => startFreeRoom(navigateToAppUrl)}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{PRIMARY_CTA}</span>
              </button>
            )}
          </div>
        </div>

        <div ref={setPageBarHost} className="app-header__subbar" />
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
            onStartRoom={() => startFreeRoom(navigateToAppUrl)}
            hasSidebarNav={hasSidebarNav}
            {...(searchEnabled ? { onOpenSearch: openGlobalSearch } : {})}
            {...(typeof chrome?.setMenuOpen === 'function'
              ? { onOpenCourseSidebar: () => chrome.setMenuOpen(true) }
              : {})}
          />
        </Suspense>
      ) : null}
    </>
  );
}
