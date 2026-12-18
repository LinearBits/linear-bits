/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BookOpen, Briefcase, Compass, Gamepad2, Layers } from 'lucide-react';
import { AppHeader } from './AppHeader';
import {
  AppHeaderActions,
  AppHeaderModuleNav,
  AppHeaderPageBar,
  AppHeaderProvider,
  useAppHeader,
} from '@/shell/AppHeaderContext';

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
  SearchTrigger: () => <button type="button">Search trigger</button>,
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
    <button type="button" data-compact={Boolean(compact)}>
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

vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistry: () => ({
    primary: [
      ...(authState.profile && !authState.isAnonymous
        ? [
            {
              id: 'my-learning',
              label: 'My Learning',
              icon: Layers,
              tier: 'core' as const,
              active: navState.route === 'learn',
              onSelect: vi.fn(),
            },
          ]
        : []),
      {
        id: 'courses',
        label: 'Courses',
        icon: BookOpen,
        tier: 'core' as const,
        active: navState.route === 'course',
        activeArea: navState.route === 'workspace',
        onSelect: vi.fn(),
        menuLabel: 'Courses and problems',
        menu: [
          {
            id: 'course-map',
            label: 'Courses',
            icon: BookOpen,
            active: navState.route === 'course',
            sameAsParent: true,
            onSelect: vi.fn(),
          },
          {
            id: 'library',
            label: 'Problems',
            icon: Layers,
            active: navState.route === 'workspace',
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'plans',
        label: 'Practice',
        icon: BookOpen,
        tier: 'core' as const,
        active: navState.route === 'plans',
        onSelect: vi.fn(),
      },
      {
        id: 'memory-language',
        label: 'BigO City',
        icon: BookOpen,
        skin: 'memory' as const,
        tier: 'core' as const,
        active: navState.route === 'memory-language',
        onSelect: vi.fn(),
        menu: [
          {
            id: 'memory-rooms',
            label: 'Memory Rooms',
            icon: BookOpen,
            active: false,
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'tools',
        label: 'More Tools',
        icon: Compass,
        skin: 'tools' as const,
        tier: 'secondary' as const,
        active: navState.route === 'dojo',
        onSelect: vi.fn(),
        menu: [
          {
            id: 'dojo',
            label: 'Algorithm Arcade',
            menuGroup: 'Practice & Arcade',
            icon: Gamepad2,
            active: navState.route === 'dojo',
            onSelect: vi.fn(),
          },
        ],
      },
      {
        id: 'jobs',
        label: 'Jobs',
        badge: 'Career',
        icon: Briefcase,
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
            icon: BookOpen,
            active: false,
            onSelect: vi.fn(),
          },
        ],
      },
    ],
  }),
}));

vi.mock('./AppContextSlot', () => ({
  AppContextIdentitySlot: ({
    fallbackLabel,
    pageTitle,
    sectionsInline,
  }: {
    fallbackLabel?: string | null;
    pageTitle?: string | null;
    sectionsInline?: boolean;
  }) => (
    <button
      type="button"
      className="app-context__trigger"
      aria-label="App sections menu"
      data-testid="app-context"
      data-fallback={fallbackLabel ?? ''}
      data-page-title={pageTitle ?? ''}
      data-inline={String(Boolean(sectionsInline))}
    />
  ),
  AppContextSectionsSlot: () => (
    <nav aria-label="App sections" className="app-context-tabs">
      <a href="/learn/map" aria-current="page">
        Current section
      </a>
    </nav>
  ),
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

  it('responds to page scrolling without following nested panels or navigation', async () => {
    const { container } = render(
      <>
        <Harness />
        <main id="main-content">
          <section data-testid="page" style={{ overflowY: 'auto' }}>
            <div data-testid="panel" style={{ overflowY: 'auto' }} />
          </section>
        </main>
        <aside data-testid="sidebar" style={{ overflowY: 'auto' }} />
      </>,
    );
    const header = container.querySelector('header')!;
    const page = screen.getByTestId('page');
    page.scrollTop = 120;
    fireEvent.scroll(page);
    fireEvent.scroll(screen.getByTestId('panel'));
    await waitFor(() => expect(header.hasAttribute('data-scrolled')).toBe(true));
    fireEvent.scroll(screen.getByTestId('panel'));
    fireEvent.scroll(screen.getByTestId('sidebar'));
    expect(header.hasAttribute('data-scrolled')).toBe(true);
    page.scrollTop = 0;
    fireEvent.scroll(page);
    await waitFor(() => expect(header.hasAttribute('data-scrolled')).toBe(false));
  });

  it('always keeps the LinearBits brand anchor across Landing, Learn, Jobs, Mobile, and SEO routes', () => {
    for (const route of ['home', 'learn', 'jobs', 'mobile', 'company-prep']) {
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

  it('puts Jobs navigation beside the brand and tools while keeping page toolbars separate', () => {
    navState.route = 'jobs';
    authState.profile = { id: 'u1' };
    authState.isAnonymous = false;

    const { container } = render(
      <Harness>
        <AppHeaderModuleNav>
          <nav aria-label="Jobs workspace" />
        </AppHeaderModuleNav>
        <AppHeaderPageBar>Page tools</AppHeaderPageBar>
      </Harness>,
    );

    const row = container.querySelector('.app-header__inner')!;
    expect(row.contains(screen.getByRole('navigation', { name: 'Jobs workspace' }))).toBe(true);
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Search trigger' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy();

    const subbar = container.querySelector('.app-header__subbar')!;
    expect(subbar.contains(screen.getByText('Page tools'))).toBe(true);
    expect(subbar.querySelector('nav')).toBeNull();
  });

  it('renders unified primary nav and Try a free room CTA for guests on Landing and SEO routes', () => {
    for (const route of ['home', 'company-prep', 'pricing']) {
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

  it('opens the single unified mobile drawer below 768px and preserves course shelf access', async () => {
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

    fireEvent.click(within(drawer).getByRole('button', { name: /Browse course shelf/ }));
    expect(setMenuOpen).toHaveBeenCalledWith(true);
  });

  it('offers the course shelf button on tablet viewports when sidebar nav is present', () => {
    viewport.width = 900;
    viewer.signedIn = true;
    navState.route = 'plans';
    render(<Harness />);

    const shelfBtn = screen.getByRole('button', { name: 'Open course shelf' });
    fireEvent.click(shelfBtn);
    expect(setMenuOpen).toHaveBeenCalledWith(true);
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

  it('drops the tablet shelf button beside the unified rail, which is already on screen', () => {
    viewport.width = 900;
    viewer.signedIn = true;
    navState.route = 'plans';
    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden unifiedRail="learn" />
      </AppHeaderProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Open course shelf' })).toBeNull();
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
          <button type="button">Page action</button>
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

  it('names the current app beside the launcher and puts its sections in the centre', () => {
    const { rerender } = render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Course map" appLauncher={<span />} />
        <PageWithHeader title="Two Sum" />
      </AppHeaderProvider>,
    );
    const identity = screen.getByTestId('app-context');
    expect(identity.dataset['fallback']).toBe('Two Sum');
    expect(identity.dataset['pageTitle']).toBe('Two Sum');
    expect(identity.dataset['inline']).toBe('true');
    expect(screen.getByRole('navigation', { name: 'App sections' })).toBeTruthy();

    viewport.width = 900;
    rerender(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Course map" appLauncher={<span />} />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('app-context').dataset['inline']).toBe('false');
    expect(screen.queryByRole('navigation', { name: 'App sections' })).toBeNull();
  });

  it("leaves the centre to a module's own header navigation", () => {
    render(
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Jobs" appLauncher={<span />} />
        <AppHeaderModuleNav>
          <nav aria-label="Jobs" />
        </AppHeaderModuleNav>
      </AppHeaderProvider>,
    );
    expect(screen.getByRole('navigation', { name: 'Jobs' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'App sections' })).toBeNull();
    expect(screen.getByTestId('app-context').dataset['inline']).toBe('false');
  });

  it('keeps focus within the app sections when the header crosses the tablet breakpoint', async () => {
    const visibleRects = [new DOMRect(0, 0, 20, 20)] as unknown as DOMRectList;
    const clientRects = vi
      .spyOn(HTMLElement.prototype, 'getClientRects')
      .mockReturnValue(visibleRects);
    const header = () => (
      <AppHeaderProvider>
        <AppHeader desktopNavHidden workspaceLabel="Course map" appLauncher={<span />} />
      </AppHeaderProvider>
    );
    try {
      const { rerender } = render(header());
      const section = screen.getByRole('link', { name: 'Current section' });
      section.focus();
      expect(document.activeElement).toBe(section);

      viewport.width = 800;
      rerender(header());

      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'App sections menu' }),
        ),
      );

      viewport.width = 1440;
      rerender(header());
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Current section' })),
      );
    } finally {
      clientRects.mockRestore();
    }
  });

  it('keeps the plain page label where the header carries no app launcher', () => {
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
    const toLearn = screen.getByRole('link', { name: '← Tech Prep' });
    expect(toLearn.getAttribute('href')).toBe('/learn');
    fireEvent.click(toLearn);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn');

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

  it('uses ultra-compact chrome density by default without rendering a header density toggle button', () => {
    const { container } = render(<Harness />);
    const header = container.querySelector('header')!;
    expect(header.getAttribute('data-chrome-density')).toBe('ultra');
    expect(screen.queryByRole('button', { name: /ultra-compact/i })).toBeNull();
  });
});
