import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  BriefcaseBusinessIcon,
  ChevronDownIcon,
  Code2Icon,
  CpuIcon,
  LayersIcon,
  MenuIcon,
  MoonIcon,
  SearchIcon,
  SparklesIcon,
  SunIcon,
  XIcon,
} from 'lucide-react';
import {
  PopoverMenuPanel,
  popoverMenuItemClass,
  usePopoverMenu,
} from '@linearbits/design/ui/popoverMenu';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { cn } from '@/lib/utils/cn';
import { shortcutHint } from '@/lib/utils/keyboard';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useOptionalWorkspaceAppearance } from '@/store/workspace/useWorkspace';
import { GitHubStarsButton } from '@/hooks/GitHubStarsButton';
import { BrandWordmark } from '@/shell/BrandLogo';
import { EagleMark } from '@/shell/EagleMark';
import { openGlobalSearch } from '@/shell/search/searchEvents';
import type { ProductLayerId } from '@/lib/products/productCatalog';
import { handleLandingLinkClick, landingHref, type LandingNavigate } from './landingNav';
import type { LandingViewerState } from './useLandingViewerState';

const LazyAuthButton = lazy(() =>
  import('@/shell/auth/AuthButton').then((m) => ({ default: m.AuthButton })),
);

export type LandingPillar = 'platform' | ProductLayerId;

export interface LandingHeaderProps {
  readonly pillar: LandingPillar;
  readonly viewer: LandingViewerState;
  readonly onNavigate?: LandingNavigate | undefined;
  readonly scrolled?: boolean | undefined;
}

interface HeaderNavEntry {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: typeof BookOpenIcon;
  readonly visible: boolean;
  readonly featured?: boolean;
}

/** The group of links beside the logo belongs to the product on screen, not always Learn. */
const PILLAR_NAV_LABEL: Readonly<Record<LandingPillar, string>> = {
  platform: 'Learn',
  learn: 'Learn',
  jobs: 'Jobs',
  erp: 'ERP',
};

function primaryWorkspaceAction(pillar: LandingPillar): { label: string; href: string } {
  if (pillar === 'jobs') return { label: 'Jobs Cockpit', href: '/jobs' };
  if (pillar === 'erp') return { label: 'Open ERP Workspace', href: '/erp/workspace' };
  return { label: 'Open My Learning', href: '/learn' };
}

function primaryGuestAction(
  pillar: LandingPillar,
  cleanPath: string,
  viewer: LandingViewerState,
): { label: string; href: string } {
  if (pillar === 'jobs') return { label: 'Browse roles', href: '/jobs/search' };
  if (pillar === 'erp') {
    if (cleanPath === '/erp/product') {
      return !viewer.isPaidOrStaff && viewer.billingEnabled
        ? { label: 'View pricing', href: '/erp/pricing' }
        : { label: 'Explore workspaces', href: '/erp/workspaces' };
    }
    return { label: 'Explore modules', href: '/erp/product' };
  }
  return { label: 'Start learning free', href: '/#recall' };
}

const LANDING_MODES = {
  learn: { title: 'Learn', href: '/', icon: BookOpenIcon },
  jobs: { title: 'Job', href: '/jobs/overview', icon: BriefcaseBusinessIcon },
  erp: { title: 'ERP', href: '/erp/site', icon: LayersIcon },
} as const satisfies Record<
  ProductLayerId,
  { title: string; href: string; icon: typeof BookOpenIcon }
>;

function navEntriesFor(
  pillar: LandingPillar,
  viewer: LandingViewerState,
  cleanPath: string,
): readonly HeaderNavEntry[] {
  if (pillar === 'jobs') {
    return [
      {
        id: 'jobs-overview',
        label: 'Overview',
        href: '/jobs/overview',
        icon: LayersIcon,
        visible: true,
      },
      {
        id: 'jobs-search',
        featured: true,
        label: 'Find Roles',
        href: '/jobs/search',
        icon: SearchIcon,
        visible: true,
      },
      {
        id: 'jobs-resumes',
        label: 'Résumés',
        href: '/jobs/resumes',
        icon: BookOpenIcon,
        visible: true,
      },
    ].filter((entry) => entry.visible);
  }
  if (pillar === 'erp') {
    return [
      { id: 'erp-overview', label: 'Overview', href: '/erp/site', icon: LayersIcon, visible: true },
      {
        id: 'erp-modules',
        featured: true,
        label: 'Modules',
        href: '/erp/product',
        icon: CpuIcon,
        visible: true,
      },
      {
        id: 'erp-solutions',
        label: 'Solutions',
        href: '/erp/solutions/retail',
        icon: BriefcaseBusinessIcon,
        visible: true,
      },
      {
        id: 'erp-pricing',
        label: 'Pricing',
        href: '/erp/pricing',
        icon: SparklesIcon,
        visible: !viewer.isPaidOrStaff || cleanPath === '/erp/pricing',
      },
    ].filter((entry) => entry.visible);
  }
  return [
    {
      id: 'practice',
      label: 'Practice',
      href: '/#recall',
      icon: Code2Icon,
      featured: true,
      visible: true,
    },
    {
      id: 'curriculum',
      label: 'Courses',
      href: '/learn/map',
      icon: BookOpenIcon,
      visible: viewer.canOpenLearn,
    },
    {
      id: 'memory-language',
      label: 'BigO City',
      href: '/learn/memory',
      icon: LayersIcon,
      visible: viewer.canOpenMemoryLanguage,
    },
    {
      id: 'studio',
      label: 'Code Studio',
      href: '/learn/studio',
      icon: Code2Icon,
      visible: viewer.canOpenLearn,
    },
    {
      id: 'tech',
      label: 'Encyclopedia',
      href: '/learn/tech',
      icon: CpuIcon,
      visible: viewer.canOpenTech,
    },
  ].filter((entry) => entry.visible);
}

export function LandingHeader({
  pillar,
  viewer,
  onNavigate,
  scrolled = false,
}: LandingHeaderProps) {
  const auth = useAuthOptional();
  const appearance = useOptionalWorkspaceAppearance();
  const { settled = true } = useSiteConfig();
  const searchFlag = useFeatureFlag('global_search');
  const searchEnabled = settled && searchFlag;
  const pathname = useAppPathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [fallbackDark, setFallbackDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  const drawerId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMenuOpen(false);
      menuBtnRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const navEntries = navEntriesFor(pillar, viewer, cleanPath);
  const modeMenu = usePopoverMenu({ width: 224 });
  const mode = pillar === 'platform' ? 'learn' : pillar;
  const alternatives = Object.entries(LANDING_MODES).filter(
    ([id]) => id !== mode && (id !== 'learn' || viewer.canOpenLearn),
  );
  const rootHref = landingHref('/');
  const workspaceAction = primaryWorkspaceAction(pillar);
  const guestAction = primaryGuestAction(pillar, cleanPath, viewer);
  const workspaceHref = landingHref(workspaceAction.href);
  const guestHref = landingHref(guestAction.href);
  const isDark = appearance ? appearance.theme === 'dark' : fallbackDark;
  const isLearnRoot = cleanPath === (rootHref.replace(/\/+$/, '') || '/');

  const onToggleTheme = () => {
    if (appearance) {
      appearance.setTheme(isDark ? 'light' : 'dark');
    } else if (typeof document !== 'undefined') {
      const next = document.documentElement.classList.toggle('dark');
      setFallbackDark(next);
    }
  };

  const utilityControls = (
    <>
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleTheme}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        className="lb-header__icon-btn"
      >
        {isDark ? (
          <SunIcon className="size-4" aria-hidden="true" />
        ) : (
          <MoonIcon className="size-4" aria-hidden="true" />
        )}
      </button>

      <GitHubStarsButton responsiveLabel />
    </>
  );

  return (
    <header
      ref={headerRef}
      className={cn('lb-header', scrolled && 'is-scrolled')}
      data-pillar={pillar}
    >
      <div className="lb-landing__container lb-header__inner">
        <button
          ref={modeMenu.anchorRef}
          type="button"
          tabIndex={0}
          className="lb-header__brand"
          data-mode={mode}
          aria-label={`Switch mode, current mode: LinearBits ${LANDING_MODES[mode].title}`}
          aria-haspopup="menu"
          aria-expanded={modeMenu.open}
          aria-controls={modeMenu.open ? modeMenu.panelId : undefined}
          onClick={() => {
            setMenuOpen(false);
            modeMenu.toggle();
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && !modeMenu.open) {
              event.preventDefault();
              setMenuOpen(false);
              modeMenu.toggle();
            }
          }}
        >
          <span className="lb-header__mark">
            <EagleMark className="size-[1.0625rem]" />
          </span>
          <span className="lb-header__brand-copy">
            <BrandWordmark />
            <span className="lb-header__mode-title">{LANDING_MODES[mode].title}</span>
          </span>
          <ChevronDownIcon className="lb-header__chevron size-3.5" aria-hidden="true" />
        </button>
        <PopoverMenuPanel
          menu={modeMenu}
          role="menu"
          aria-label="Switch mode"
          className="gap-0.5 p-1"
        >
          {alternatives.map(([id, item]) => {
            const Icon = item.icon;
            const href = landingHref(item.href);
            return (
              <a
                key={id}
                role="menuitem"
                tabIndex={-1}
                href={href}
                className={cn(popoverMenuItemClass(), 'lb-header__mode-option rounded-md')}
                data-mode={id}
                onClick={(event) => {
                  modeMenu.close();
                  handleLandingLinkClick(href, event, onNavigate);
                }}
              >
                <span className="lb-header__mark">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span>
                  LinearBits <strong>{item.title}</strong>
                </span>
              </a>
            );
          })}
        </PopoverMenuPanel>

        <nav aria-label="Primary navigation" className="lb-header__nav">
          <div className="lb-header__group" role="group" aria-label={PILLAR_NAV_LABEL[pillar]}>
            {navEntries.map((item) => {
              const Icon = item.icon;
              const href = landingHref(item.href);
              const isCurrent =
                item.id === 'erp-modules'
                  ? cleanPath === '/erp/product' || cleanPath.startsWith('/erp/product/')
                  : item.id === 'erp-solutions'
                    ? cleanPath.startsWith('/erp/solutions')
                    : href === cleanPath;
              return (
                <a
                  key={item.id}
                  href={href}
                  onClick={(event) => handleLandingLinkClick(href, event, onNavigate)}
                  className={cn('lb-header__pill', item.featured && 'lb-header__pill--featured')}
                  aria-current={isCurrent ? 'page' : undefined}
                  data-nav-link={item.id}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        </nav>

        <div className="lb-header__actions">
          {searchEnabled && (
            <button
              tabIndex={0}
              type="button"
              onClick={(event) => openGlobalSearch(event.currentTarget)}
              aria-label="Search LinearBits"
              aria-keyshortcuts="Meta+K Control+K"
              title={`Search LinearBits (${shortcutHint('K')})`}
              className="lb-header__icon-btn lb-header__search"
            >
              <SearchIcon className="size-4" aria-hidden="true" />
              <kbd aria-hidden="true" className="lb-header__kbd">
                {shortcutHint('K')}
              </kbd>
            </button>
          )}

          <div className="lb-header__utilities">{utilityControls}</div>

          {viewer.loading ? (
            <span className="lb-header__skeleton" aria-hidden="true" />
          ) : viewer.signedIn ? (
            <>
              <a
                href={workspaceHref}
                onClick={(event) => handleLandingLinkClick(workspaceHref, event, onNavigate)}
                className="lb-btn lb-btn--primary lb-btn--sm lb-header__desktop-cta"
              >
                <span>{workspaceAction.label}</span>
                <ArrowRightIcon className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
              {auth ? (
                <Suspense
                  fallback={
                    <span className="lb-header__skeleton size-8 rounded-full" aria-hidden="true" />
                  }
                >
                  <LazyAuthButton variant="header" compact />
                </Suspense>
              ) : null}
            </>
          ) : (
            <>
              <button
                tabIndex={0}
                type="button"
                onClick={() => openAuthDialog({ tab: 'login', source: `landing-header:${pillar}` })}
                className="lb-btn lb-btn--ghost lb-btn--sm lb-header__desktop-cta"
              >
                Sign in
              </button>
              <a
                href={guestHref}
                onClick={(event) => handleLandingLinkClick(guestHref, event, onNavigate)}
                className="lb-btn lb-btn--primary lb-btn--sm lb-header__desktop-cta"
              >
                <span>{guestAction.label}</span>
                <ArrowRightIcon className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            </>
          )}

          <button
            tabIndex={0}
            ref={menuBtnRef}
            type="button"
            className="lb-header__icon-btn lb-header__menu-btn"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls={drawerId}
            onClick={() => setMenuOpen((was) => !was)}
          >
            {menuOpen ? (
              <XIcon className="size-4" aria-hidden="true" />
            ) : (
              <MenuIcon className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div id={drawerId} className="lb-header__drawer">
          <nav
            aria-label="Mobile navigation"
            className="lb-landing__container lb-header__drawer-inner"
          >
            <div className="lb-header__drawer-links">
              <p className="lb-header__drawer-heading">{PILLAR_NAV_LABEL[pillar]}</p>
              <a
                href={rootHref}
                aria-current={isLearnRoot ? 'page' : undefined}
                onClick={(event) => {
                  setMenuOpen(false);
                  handleLandingLinkClick(rootHref, event, onNavigate);
                }}
                className={cn('lb-header__drawer-link', isLearnRoot && 'is-active')}
              >
                LinearBits Learn home
              </a>
              {navEntries.map((item) => {
                const Icon = item.icon;
                const href = landingHref(item.href);
                return (
                  <a
                    key={item.id}
                    href={href}
                    onClick={(event) => {
                      setMenuOpen(false);
                      handleLandingLinkClick(href, event, onNavigate);
                    }}
                    aria-current={href === cleanPath ? 'page' : undefined}
                    className={cn('lb-header__drawer-link', href === cleanPath && 'is-active')}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </div>
            <div className="lb-header__drawer-utilities">{utilityControls}</div>
            {!viewer.loading && (
              <div className="lb-header__drawer-actions">
                {viewer.signedIn ? (
                  <a
                    href={workspaceHref}
                    onClick={(event) => {
                      setMenuOpen(false);
                      handleLandingLinkClick(workspaceHref, event, onNavigate);
                    }}
                    className="lb-btn lb-btn--primary w-full justify-center"
                  >
                    <span>{workspaceAction.label}</span>
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <>
                    <a
                      href={guestHref}
                      onClick={(event) => {
                        setMenuOpen(false);
                        handleLandingLinkClick(guestHref, event, onNavigate);
                      }}
                      className="lb-btn lb-btn--primary w-full justify-center"
                    >
                      <span>{guestAction.label}</span>
                      <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                    </a>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        openAuthDialog({ tab: 'login', source: `landing-drawer:${pillar}` });
                      }}
                      className="lb-btn lb-btn--ghost w-full justify-center"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
