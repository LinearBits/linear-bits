/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BookOpenIcon, BriefcaseIcon, CompassIcon, Gamepad2Icon, LayersIcon } from 'lucide-react';
import { AppHeader } from './AppHeader';
import { AppHeaderActions, AppHeaderProvider, useAppHeader } from '@/shell/AppHeaderContext';

const goHome = vi.fn();
const setTheme = vi.fn();
const openGlobalSearch = vi.fn();
const setMenuOpen = vi.fn();
const chromeState = vi.hoisted(() => ({ menuOpen: false }));
const navState = vi.hoisted(() => ({ route: undefined as string | undefined }));
const navigateToAppUrl = vi.hoisted(() => vi.fn());
const viewer = vi.hoisted(() => ({ signedIn: false }));
const viewport = vi.hoisted(() => ({ width: 1440 }));

vi.mock('@/shell/sidebarViewer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/sidebarViewer')>()),
  useSidebarViewer: () => viewer.signedIn,
  useSidebarCarriesMap: () =>
    viewer.signedIn && navState.route !== 'home' && navState.route !== 'jobs',
}));

vi.mock('@/lib/utils/useMediaQuery', () => ({
  useIsMobile: () => viewport.width <= 767,
  useMediaQuery: (query: string) => {
    if (query.includes('639')) return viewport.width <= 639;
    if (query.includes('767')) return viewport.width <= 767;
    if (query.includes('1023')) return viewport.width <= 1023;
    if (query.includes('1439')) return viewport.width <= 1439;
    return viewport.width <= 1279;
  },
}));

const flags = vi.hoisted(() => ({ off: new Set<string>(), settled: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
  useFeatureGate: () => (keys: readonly string[]) =>
    keys.length === 0 || (flags.settled && keys.every((key) => !flags.off.has(key))),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    goHome,
    route: navState.route,
    navigateToAppUrl,
  }),
  useWorkspaceAppearance: () => ({
    theme: 'light',
    setTheme,
  }),
  useOptionalWorkspaceChrome: () => ({
    menuOpen: chromeState.menuOpen,
    setMenuOpen,
  }),
  useWorkspaceChrome: () => ({
    menuOpen: chromeState.menuOpen,
    setMenuOpen,
  }),
}));

vi.mock('@/shell/search/searchEvents', () => ({
  openGlobalSearch: (trigger?: HTMLElement) => openGlobalSearch(trigger),
}));

vi.mock('@/shell/search/SearchTrigger', () => ({
  SearchTrigger: () => (
    <button tabIndex={0} type="button">
      Search trigger
    </button>
  ),
}));

const authState = vi.hoisted(() => ({
  configured: true,
  profile: null as { id: string } | null,
  userId: null as string | null,
  isAnonymous: true,
  impersonating: false,
}));

vi.mock('@/shell/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/auth')>()),
  useAuth: () => authState,
  useAuthOptional: () => authState,
  AuthButton: ({ compact }: { compact?: boolean }) => (
    <button tabIndex={0} type="button" data-compact={Boolean(compact)}>
      Sign in
    </button>
  ),
}));

const notificationCenterMounts = vi.hoisted(() => ({ count: 0 }));
vi.mock('./NotificationCenter', async () => {
  const { useState } = await import('react');
  return {
    NotificationCenter: () => {
      const [mount] = useState(() => ++notificationCenterMounts.count);
      return <span data-testid="notification-center">{mount}</span>;
    },
  };
});

vi.mock('./HeaderQuickActions', () => ({
  HeaderQuickActions: ({ mode }: { mode: string }) => (
    <div role="group" aria-label="Quick actions">
      {mode}
    </div>
  ),
}));

vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistry: () => ({
    primary: [
      ...(authState.profile && !authState.isAnonymous
        ? [
            {
              id: 'my-learning',
              label: 'My Learning',
              icon: LayersIcon,
              tier: 'core' as const,
              active: navState.route === 'learn',
              onSelect: vi.fn(),
            },
          ]
        : []),
      {
        id: 'courses',
        label: 'Courses',
        icon: BookOpenIcon,
        tier: 'core' as const,
        active: navState.route === 'course',
        activeArea: navState.route === 'workspace',
        onSelect: vi.fn(),
        menuLabel: 'Courses and problems',
        menu: [
          {
            id: 'course-map',
            label: 'Courses',
            icon: BookOpenIcon,
            active: navState.route === 'course',
            sameAsParent: true,
            onSelect: vi.fn(),
          },
          {
            id: 'library',
            label: 'Problems',
            icon: LayersIcon,
            active: navState.route === 'workspace',
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'plans',
        label: 'Practice',
        icon: BookOpenIcon,
        tier: 'core' as const,
        active: navState.route === 'plans',
        onSelect: vi.fn(),
      },
      {
        id: 'memory-language',
        label: 'BigO City',
        icon: BookOpenIcon,
        skin: 'memory' as const,
        tier: 'core' as const,
        active: navState.route === 'memory-language',
        onSelect: vi.fn(),
        menu: [
          {
            id: 'memory-rooms',
            label: 'Memory Rooms',
            icon: BookOpenIcon,
            active: false,
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'tools',
        label: 'More Tools',
        icon: CompassIcon,
        skin: 'tools' as const,
        tier: 'secondary' as const,
        active: navState.route === 'dojo',
        onSelect: vi.fn(),
        menu: [
          {
            id: 'dojo',
            label: 'Algorithm Arcade',
            menuGroup: 'Practice & Arcade',
            icon: Gamepad2Icon,
            active: navState.route === 'dojo',
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'jobs',
        label: 'Jobs',
        badge: 'Career',
        icon: BriefcaseIcon,
        skin: 'jobs' as const,
        tier: 'secondary' as const,
        active: navState.route === 'jobs',
        onSelect: vi.fn(),
      },
    ],
    sidebar: [],
    groups: [
      {
        id: 'support',
        label: 'Help & support',
        items: [
          {
            id: 'feedback',
            label: 'Send feedback',
            icon: BookOpenIcon,
            active: false,
            onSelect: vi.fn(),
          },
        ],
      },
    ],
  }),
}));

function Harness({ children }: { children?: React.ReactNode }) {
  return (
    <AppHeaderProvider>
      <AppHeader />
      {children}
    </AppHeaderProvider>
  );
}

function PageWithHeader(props: Parameters<typeof useAppHeader>[0]) {
  useAppHeader(props);
  return null;
}

describe('AppHeader', () => {
  beforeEach(() => {
    goHome.mockClear();
    setTheme.mockClear();
    openGlobalSearch.mockClear();
    setMenuOpen.mockClear();
    navigateToAppUrl.mockClear();
    chromeState.menuOpen = false;
    viewport.width = 1440;
    navState.route = undefined;
    viewer.signedIn = false;
    authState.configured = true;
    authState.profile = null;
    authState.userId = null;
    authState.isAnonymous = true;
    authState.impersonating = false;
    flags.off.clear();
    flags.settled = true;
  });

  it('stays static on scroll without attaching data-scrolled state', () => {
    const { container } = render(
      <>
        <Harness />
        <main id="main-content">
          <section data-testid="page" style={{ overflowY: 'auto' }} />
        </main>
      </>,
    );
    const header = container.querySelector('header')!;
    const page = screen.getByTestId('page');
    page.scrollTop = 120;
    fireEvent.scroll(page);
    expect(header.hasAttribute('data-scrolled')).toBe(false);
  });

  it('always keeps the LinearBits brand anchor across Landing, Learn, Jobs, Mobile, and SEO routes', () => {
    for (const route of ['home', 'learn', 'jobs', 'mobile', 'about']) {
      navState.route = route;
      const { unmount } = render(<Harness />);
      const brand = screen.getByRole('link', { name: 'LinearBits home' });
      expect(brand.querySelector('.brand-wordmark')?.textContent).toBe('LinearBits');
      expect(screen.queryByText('LinearJob')).toBeNull();
      expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'More Tools' })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Jobs/ })).toBeTruthy();
      expect(brand.getAttribute('href')).toBe('/');
      fireEvent.click(brand);
      unmount();
    }
    expect(navigateToAppUrl).toHaveBeenCalledTimes(5);
    expect(navigateToAppUrl).toHaveBeenNthCalledWith(5, '/');
    expect(goHome).not.toHaveBeenCalled();
  });

  it("takes guests and members alike to the platform at '/', not Learn's /home", () => {
    for (const signedIn of [false, true]) {
      navigateToAppUrl.mockClear();
      authState.isAnonymous = !signedIn;
      authState.profile = signedIn ? { id: 'u1' } : null;
      navState.route = 'learn';
      const { unmount } = render(<Harness />);
      const brand = screen.getByRole('link', { name: 'LinearBits home' });
      expect(brand.getAttribute('href')).toBe('/');
      fireEvent.click(brand);
      expect(navigateToAppUrl).toHaveBeenCalledExactlyOnceWith('/');
      fireEvent.click(brand, { metaKey: true });
      expect(navigateToAppUrl).toHaveBeenCalledOnce();
      unmount();
    }
    expect(goHome).not.toHaveBeenCalled();
  });

  it("marks the brand current only on the platform page, not on Learn's /home landing", () => {
    navState.route = 'home';
    window.history.replaceState(null, '', '/');
    const { unmount } = render(<Harness />);
    expect(screen.getByRole('link', { name: 'LinearBits home' }).getAttribute('aria-current')).toBe(
      'page',
    );
    unmount();

    window.history.replaceState(null, '', '/home');
    render(<Harness />);
    expect(
      screen.getByRole('link', { name: 'LinearBits home' }).getAttribute('aria-current'),
    ).toBeNull();
    window.history.replaceState(null, '', '/');
  });

  it('keeps primary nav clean with zero header subbar on workspace routes', () => {
    navState.route = 'jobs';
    authState.profile = { id: 'u1' };
    authState.isAnonymous = false;

    const { container } = render(<Harness />);

    expect(container.querySelector('.app-header__subbar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Search trigger' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Switch to dark theme' })).toBeNull();
  });

  it('renders unified primary nav and Try a free room CTA for guests on Landing and SEO routes', () => {
    for (const route of ['home', 'about', 'pricing']) {
      navState.route = route;
      navigateToAppUrl.mockClear();
      const { unmount } = render(<Harness />);
      expect(screen.getByRole('button', { name: 'Courses' })).toBeTruthy();
      // Problems is a door in the Courses pill's menu, behind its caret.
      expect(screen.getByRole('button', { name: 'Courses and problems' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Practice' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();
      const cta = screen.getByRole('button', { name: 'Try a free room' });
      fireEvent.click(cta);
      expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=prep-arrays-two-sum');
      unmount();
    }
  });

  it('starts a fresh notification center when the signed-in account changes', async () => {
    authState.profile = { id: 'user-a' };
    authState.userId = 'user-a';
    authState.isAnonymous = false;
    const { rerender } = render(<Harness />);
    const first = (await screen.findByTestId('notification-center')).textContent;

    authState.profile = { id: 'user-b' };
    authState.userId = 'user-b';
    rerender(<Harness />);
    await waitFor(() => {
      expect(screen.getByTestId('notification-center').textContent).not.toBe(first);
    });
  });

  it('hides the duplicate guest CTA once signed in (My Learning lives directly in the header)', () => {
    navState.route = 'home';
    authState.profile = { id: 'user-1' };
    authState.isAnonymous = false;
    render(<Harness />);

    expect(screen.getByRole('button', { name: 'My Learning' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try a free room' })).toBeNull();
  });

  it('uses icon search and keeps readable primary pills from 1024 through 1279', () => {
    viewport.width = 1100;
    render(<Harness />);

    expect(screen.getByRole('button', { name: 'Search workspace' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Search trigger' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();

    const trigger = screen.getByRole('button', { name: 'Search workspace' });
    expect(trigger.getAttribute('aria-keyshortcuts')).toBe('Meta+K Control+K');
    fireEvent.click(trigger);
    expect(openGlobalSearch).toHaveBeenCalledWith(trigger);
  });

  it('drops search controls while the global_search flag is off', () => {
    flags.off.add('global_search');
    render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Search trigger' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Search workspace' })).toBeNull();
  });

  it('offers search only when the shell can mount its search host', () => {
    flags.settled = false;
    const { rerender } = render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Search trigger' })).toBeNull();

    flags.settled = true;
    rerender(<Harness />);
    expect(screen.getByRole('button', { name: 'Search trigger' })).toBeTruthy();
  });

  it.each([
    [320, true, 'true'],
    [320, false, 'false'],
    [768, true, 'false'],
  ])('sets account compactness at %ipx for signed-in=%s to %s', (width, signedIn, compact) => {
    viewport.width = width;
    authState.profile = signedIn ? { id: 'user-1' } : null;
    authState.isAnonymous = !signedIn;
    render(<Harness />);

    expect(screen.getByRole('button', { name: 'Sign in' }).getAttribute('data-compact')).toBe(
      compact,
    );
  });

  it('opens the single unified mobile drawer below 768px without a dead course shelf entry', async () => {
    viewport.width = 390;
    viewer.signedIn = true;
    navState.route = 'learn';
    render(<Harness />);

    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Switch to dark theme' })).toBeNull();

    const menuBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    fireEvent.click(menuBtn);

    const drawer = await screen.findByRole('dialog', { name: 'Global navigation' });
    expect(within(drawer).getByRole('button', { name: 'BigO City' })).toBeTruthy();
    expect(within(drawer).getByRole('button', { name: /Jobs/ })).toBeTruthy();
    expect(within(drawer).getByRole('button', { name: 'Dark theme' })).toBeTruthy();
    expect(within(drawer).queryByRole('button', { name: 'Search' })).toBeNull();

    expect(within(drawer).queryByRole('button', { name: /Browse course shelf/ })).toBeNull();
  });

  it('offers no course shelf button on Learn tablets, which navigate from the header alone', () => {
    viewport.width = 900;
    viewer.signedIn = true;
    navState.route = 'plans';
    render(<Harness />);

    expect(screen.queryByRole('button', { name: 'Open course shelf' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeTruthy();
  });

  it('opens workspace navigation directly on Jobs phones', () => {
    viewport.width = 390;
    viewer.signedIn = true;
    navState.route = 'jobs';
    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="apps" />
      </AppHeaderProvider>,
    );

    const opener = screen.getByRole('button', { name: 'Open workspace navigation' });
    expect(opener.getAttribute('aria-controls')).toBe('app-workspace-navigation');
    fireEvent.click(opener);
    expect(setMenuOpen).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('dialog', { name: 'Global navigation' })).toBeNull();
  });

  it("opens Learn's rail from the header while the map is closed", () => {
    viewport.width = 390;
    viewer.signedIn = false;
    navState.route = 'learn';
    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="learn" />
      </AppHeaderProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open workspace navigation' }));
    expect(setMenuOpen).toHaveBeenCalledWith(true);
  });

  it('makes all public navigation available in the drawer on portrait tablets', async () => {
    viewport.width = 834;
    navState.route = 'home';
    render(<Harness />);

    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('dialog', { name: 'Global navigation' })).toBeTruthy();
  });

  it('drops the tablet shelf button beside the unified rail and keeps center navigation on tablets', () => {
    viewport.width = 900;
    viewer.signedIn = true;
    navState.route = 'plans';
    render(
      <AppHeaderProvider>
        <AppHeader unifiedRail="learn" workspaceLabel="Tech Prep" />
      </AppHeaderProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Open course shelf' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open navigation menu' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();
  });

  it('supports desktopNavHidden, onBack, AppHeaderActions, variant compact, and variant none', () => {
    const onBack = vi.fn();
    const { container, rerender } = render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden />
        <PageWithHeader
          title="Pricing"
          variant="compact"
          onBack={onBack}
          backLabel="Back to home"
        />
        <AppHeaderActions>
          <button tabIndex={0} type="button">
            Page action
          </button>
        </AppHeaderActions>
      </AppHeaderProvider>,
    );

    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(container.querySelector('.app-header--compact')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Page action' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(onBack).toHaveBeenCalledOnce();

    rerender(
      <AppHeaderProvider>
        <AppHeader />
        <PageWithHeader variant="none" />
      </AppHeaderProvider>,
    );
    expect(screen.queryByRole('link', { name: 'LinearBits home' })).toBeNull();
  });

  it('renders a static workspace label beside the brand and launcher with guest-only theme toggle', () => {
    window.history.replaceState(null, '', '/jobs');
    const { container } = render(
      <AppHeaderProvider>
        <AppHeader
          desktopNavHidden
          workspaceLabel="Linear Jobs"
          appLauncher={<span data-testid="launcher" />}
        />
        <PageWithHeader title="Two Sum" />
      </AppHeaderProvider>,
    );
    expect(container.querySelector('.app-header__location')?.textContent).toBe('Linear Jobs');
    expect(screen.getByTestId('launcher')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'App sections' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /LinearBits on GitHub/i })).toBeNull();
  });

  it('renders the Learn breadcrumb beside quick actions without duplicate header nav pills', () => {
    window.history.replaceState(null, '', '/learn/map');
    authState.profile = { id: 'u-1' };
    authState.userId = 'u-1';
    authState.isAnonymous = false;
    const { container } = render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="learn" workspaceLabel="Tech Prep" />
        <PageWithHeader title="Courses" />
      </AppHeaderProvider>,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Tech Prep' })).toBeTruthy();
    expect(within(crumbs).getByText('Courses').getAttribute('aria-current')).toBe('page');
    expect(container.querySelector('.app-header__quick')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Switch to dark theme' })).toBeNull();
    expect(screen.queryByRole('link', { name: /LinearBits on GitHub/i })).toBeNull();
  });

  it('centers the wide command bar in the empty header center on signed-in ERP desktop', () => {
    window.history.replaceState(null, '', '/erp/workspace');
    authState.profile = { id: 'u-1' };
    authState.userId = 'u-1';
    authState.isAnonymous = false;
    viewport.width = 1440;
    const { container } = render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="apps" workspaceLabel="Linear ERP" />
      </AppHeaderProvider>,
    );
    expect(container.querySelector('.app-header__command-center')).toBeTruthy();
    expect(container.querySelector('.app-header__quick')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Search trigger' })).toHaveLength(1);
  });

  it('names the page and keeps Learn navigation centered when the rail is hidden (e.g. Studio / Memory)', () => {
    window.history.replaceState(null, '', '/learn/studio?item=prep-arrays-trap-most-water');
    const { container } = render(
      <AppHeaderProvider>
        <AppHeader unifiedRail="apps" sidebarHidden workspaceLabel="Tech Prep" />
        <PageWithHeader title="Two Sum" />
      </AppHeaderProvider>,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link').getAttribute('href')).toBe('/learn');
    expect(within(crumbs).getByText('Two Sum').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();
    expect(container.querySelector('.app-header__quick')).toBeNull();
  });

  it('puts quick actions, not navigation, in the center of workspace routes', async () => {
    window.history.replaceState(null, '', '/jobs');
    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Linear Jobs" appLauncher={<span />} />
      </AppHeaderProvider>,
    );
    expect(await screen.findByRole('group', { name: 'Quick actions' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'App sections' })).toBeNull();
    expect(screen.getByText('Linear Jobs')).toBeTruthy();
  });

  it('leaves quick actions out on phones and where the header carries navigation', () => {
    const { container, rerender } = render(
      <AppHeaderProvider>
        <AppHeader />
      </AppHeaderProvider>,
    );
    expect(container.querySelector('.app-header__quick')).toBeNull();

    viewport.width = 390;
    rerender(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="learn" />
      </AppHeaderProvider>,
    );
    expect(container.querySelector('.app-header__quick')).toBeNull();
  });

  it('keeps the plain page label where the header carries no app launcher', () => {
    window.history.replaceState(null, '', '/admin');
    navState.route = 'admin';
    const { container } = render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Admin console" />
      </AppHeaderProvider>,
    );
    expect(screen.queryByTestId('app-context')).toBeNull();
    expect(container.querySelector('.app-header__location')?.textContent).toBe('Admin console');
  });

  it('toggles dark and light theme on desktop', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(setTheme).toHaveBeenCalledWith('dark');
  });

  it('omits Linear ERP from the desktop header and keeps the Tech Prep return link on ERP pages', async () => {
    const { DEFAULT_SITE_CONFIG } = await import('@/lib/siteConfig');
    const { SiteConfigContext } = await import('@/platform/config/siteConfigContext');
    const erpOnConfig = {
      ...DEFAULT_SITE_CONFIG,
      featureFlags: { ...DEFAULT_SITE_CONFIG.featureFlags, erp: true },
    };
    const erpOffConfig = {
      ...DEFAULT_SITE_CONFIG,
      featureFlags: { ...DEFAULT_SITE_CONFIG.featureFlags, erp: false },
    };

    window.history.pushState(null, '', '/learn');
    const { rerender } = render(
      <SiteConfigContext.Provider
        value={{
          config: erpOnConfig,
          loading: false,
          settled: true,
          error: null,
          fromRemote: false,
          configTrusted: true,
          refresh: async () => {},
        }}
      >
        <AppHeaderProvider>
          <AppHeader desktopNavHidden unifiedRail="learn" />
        </AppHeaderProvider>
      </SiteConfigContext.Provider>,
    );

    expect(screen.queryByRole('link', { name: 'Linear ERP' })).toBeNull();

    window.history.pushState(null, '', '/erp/workspace');
    rerender(
      <SiteConfigContext.Provider
        value={{
          config: erpOffConfig,
          loading: false,
          settled: true,
          error: null,
          fromRemote: false,
          configTrusted: true,
          refresh: async () => {},
        }}
      >
        <AppHeaderProvider>
          <AppHeader desktopNavHidden unifiedRail="apps" />
        </AppHeaderProvider>
      </SiteConfigContext.Provider>,
    );
    expect(screen.queryByRole('link', { name: '← Tech Prep' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try a free room' })).toBeNull();

    window.history.pushState(null, '', '/learn');
    rerender(
      <SiteConfigContext.Provider
        value={{
          config: erpOffConfig,
          loading: false,
          settled: true,
          error: null,
          fromRemote: false,
          configTrusted: true,
          refresh: async () => {},
        }}
      >
        <AppHeaderProvider>
          <AppHeader desktopNavHidden unifiedRail="learn" />
        </AppHeaderProvider>
      </SiteConfigContext.Provider>,
    );
    expect(screen.queryByRole('link', { name: 'Linear ERP' })).toBeNull();
  });

  it('shows the slide-over workspace toggle button on desktop Tier 1 hidden-sidebar pages', () => {
    viewport.width = 1440;
    chromeState.menuOpen = false;
    setMenuOpen.mockClear();

    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="apps" sidebarHidden />
      </AppHeaderProvider>,
    );

    const toggle = screen.getByRole('button', { name: 'Open workspace navigation' });
    expect(toggle.getAttribute('aria-controls')).toBe('app-workspace-navigation');
    fireEvent.click(toggle);
    expect(setMenuOpen).toHaveBeenCalledWith(true);
  });

  it('renders the compact GitHub button in desktop tools and collapses its label on narrow viewports', () => {
    viewport.width = 1440;
    const { rerender } = render(<Harness />);
    const wideLink = screen.getByRole('link', { name: /LinearBits on GitHub/i });
    expect(wideLink.getAttribute('href')).toBe('https://github.com/LinearBits/linear-bits');
    expect(wideLink.className).not.toContain('lb-gh-btn--icon-only');

    viewport.width = 1100;
    rerender(<Harness />);
    const narrowLink = screen.getByRole('link', { name: /LinearBits on GitHub/i });
    expect(narrowLink.className).toContain('lb-gh-btn--icon-only');
  });

  it('never renders Learn navigation pills or mobile drawer outside Learn mode', () => {
    for (const path of ['/erp/interview/tok-1', '/jobs/r/abcdefghij12']) {
      window.history.replaceState(null, '', path);
      navState.route = path.startsWith('/erp') ? 'erp' : 'jobs';
      viewport.width = 1440;
      const desktop = render(<Harness />);
      expect(screen.queryByRole('navigation', { name: 'Primary' }), path).toBeNull();
      expect(screen.queryByRole('button', { name: 'Courses' }), path).toBeNull();
      expect(screen.queryByRole('button', { name: 'Practice' }), path).toBeNull();
      desktop.unmount();

      viewport.width = 390;
      const phone = render(<Harness />);
      expect(screen.queryByRole('button', { name: 'Open navigation menu' }), path).toBeNull();
      phone.unmount();
    }
    window.history.replaceState(null, '', '/');
  });

  it('uses ultra-compact chrome density by default without rendering a header density toggle button', () => {
    const { container } = render(<Harness />);
    const header = container.querySelector('header')!;
    expect(header.getAttribute('data-chrome-density')).toBe('ultra');
    expect(screen.queryByRole('button', { name: /ultra-compact/i })).toBeNull();
  });
});
