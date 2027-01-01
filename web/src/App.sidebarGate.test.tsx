// @vitest-environment happy-dom

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { AuthApi } from './platform/session/authContext';
import { STORAGE_KEYS } from './store/storageKeys';

const nav = vi.hoisted(() => ({ route: 'learn' as string, problemFocused: false }));
const authState = vi.hoisted(() => ({ value: null as Partial<AuthApi> | null }));
const isMobileState = vi.hoisted(() => ({ value: false }));
const chromeState = vi.hoisted(() => ({ menuOpen: false }));
// While set, the rail stands for an ERP shell chunk that has not loaded yet.
const railChunk = vi.hoisted(() => ({ pending: false, never: new Promise<never>(() => {}) }));

vi.mock('@/lib/utils/useMediaQuery', () => ({
  useIsMobile: () => isMobileState.value,
  useMediaQuery: () => isMobileState.value,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({
    settingsOpen: false,
    menuOpen: chromeState.menuOpen,
    setMenuOpen: vi.fn(),
  }),
  useWorkspaceNavigation: () => ({
    route: nav.route,
    hubPage: 'dashboard',
    problemFocused: nav.problemFocused,
  }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState.value,
}));

vi.mock('./surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('./shell/config/MaintenanceBanner', () => ({ MaintenanceBanner: () => null }));
// The wallet notice gate reads the token wallet, which a signed-in viewer would
// fetch; this test is about the rail, and the header that normally pays for
// that read is stubbed out above.
vi.mock('./surfaces/learning/learn/tokens/useWalletStatus', () => ({
  useWalletStatus: () => ({ metered: false, level: 'ok' }),
}));
vi.mock('./shell/chrome/AppHeader', () => ({
  AppHeader: ({
    desktopNavHidden,
    unifiedRail,
  }: {
    desktopNavHidden?: boolean;
    unifiedRail?: string | null;
  }) => (
    <div
      data-testid="app-header"
      data-desktop-nav-hidden={String(Boolean(desktopNavHidden))}
      data-unified-rail={unifiedRail ?? ''}
    />
  ),
}));
vi.mock('./shell/chrome/AppSidebarLearnSections', () => ({
  AppSidebarLearnSections: ({ finderOnly }: { finderOnly?: boolean }) => (
    <div data-testid={finderOnly ? 'learn-page-finder' : 'learn-rail-section'} />
  ),
}));
vi.mock('./shell/config/SiteConfigProvider', () => ({
  SiteConfigProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {}, settled: true }),
}));
// Lazy hosts with their own provider needs (auth, stores) — irrelevant here.
vi.mock('./shell/AppearanceSyncHooks', () => ({ AppearanceSyncHooks: () => null }));
vi.mock('./shell/ProductSyncHooks', () => ({
  ProductSyncHooks: ({ enabled }: { enabled: boolean }) => (
    <div data-enabled={String(enabled)} data-testid="product-sync" />
  ),
}));
vi.mock('./surfaces/platform/feedback/FeedbackHost', () => ({ FeedbackHost: () => null }));
vi.mock('@/shell/search/GlobalSearchHost', () => ({
  GlobalSearchHost: ({
    audienceKey,
    authLoading,
  }: {
    audienceKey: string;
    authLoading: boolean;
  }) => (
    <div
      data-testid="search-host"
      data-audience-key={audienceKey}
      data-auth-loading={authLoading}
    />
  ),
}));

vi.mock('./shell/routing/routes', () => ({
  ROUTES: {
    learn: { label: 'My Learning', sync: true },
    home: { label: 'Landing' },
    onboarding: { label: 'Get started', chrome: 'none' },
    'learn-memory': { label: 'Memory System', sync: true },
    certifications: { label: 'Certifications' },
    jobs: { label: 'Jobs' },
    erp: { label: 'Linear ERP' },
    dojo: { label: 'Dojo' },
  },
  RouteFallback: () => null,
  PlatformPaletteSync: () => null,
  ErpSidebarHost: ({
    mobileOpen,
    defaultCollapsed,
    learnSection,
  }: {
    mobileOpen: boolean;
    defaultCollapsed?: boolean;
    learnSection?: ReactNode;
  }) => {
    if (railChunk.pending) throw railChunk.never;
    return (
      <div
        data-default-collapsed={String(Boolean(defaultCollapsed))}
        data-mobile-open={String(mobileOpen)}
        data-testid="erp-rail"
      >
        {learnSection}
      </div>
    );
  },
  Shell: () => <div>Route body</div>,
  routeFeatureAvailability: () => 'available',
  routeNeedsCatalog: () => false,
}));

vi.mock('./shell/routing/prefetchLearnChunks', () => ({ prefetchLearnBoot: () => {} }));
vi.mock('@/shell/prefetchRouteChunks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
  prefetchCatalogProvider: () =>
    Promise.resolve({ CatalogProvider: ({ children }: { children: ReactNode }) => children }),
}));
vi.mock('./surfaces/learning/panels/prefetchStudioSurfaces', () => ({}));
vi.mock('./surfaces/commerce/billing/section/BillingProblemBanner', () => ({
  BillingProblemBanner: () => null,
}));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';
import {
  isHeaderNavHidden,
  isHeaderThemeHidden,
  isUnifiedRailVisible,
} from './lib/chrome/unifiedRail';
import { pushAppUrl } from './lib/navigation/appRoute';
import {
  resetAppSidebarPrefsForTests,
  setAppSidebarBehavior,
} from './store/user-prefs/appSidebarPrefs';

const SIGNED_IN: Partial<AuthApi> = {
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: false,
  profile: { id: 'u1' } as AuthApi['profile'],
};
const GUEST: Partial<AuthApi> = {
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
  profile: null,
};

/**
 * React 19 holds a resolved Suspense boundary for up to this long after the
 * last fallback showed (react-dom's FALLBACK_THROTTLE_MS), so a lazy chrome
 * chunk can be loaded yet not revealed on the next tick.
 */
const SUSPENSE_REVEAL_THROTTLE_MS = 300;

/** Render the frame and let the lazy chrome chunks (all mocked) resolve. */
async function renderFrame() {
  const view = render(
    <AppHeaderProvider>
      <AppFrame />
    </AppHeaderProvider>,
  );
  await screen.findByText('Route body');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, SUSPENSE_REVEAL_THROTTLE_MS + 50));
  });
  return view;
}

const sidebarMounted = () => screen.queryAllByTestId('app-sidebar').length > 0;
/** The unified workspace rail shared by Learn, Jobs, ERP, and admin. */
const erpRailMounted = () => screen.queryAllByTestId('erp-rail').length > 0;
const mobileDrawerMounted = () => screen.queryAllByTestId('app-mobile-drawer').length > 0;
const tabsMounted = () => screen.queryAllByTestId('app-tabs').length > 0;
const learnSectionMounted = () => screen.queryAllByTestId('learn-rail-section').length > 0;
const railStartsCollapsed = () =>
  screen.getByTestId('erp-rail').getAttribute('data-default-collapsed') === 'true';

describe('AppFrame sidebar gate', () => {
  beforeEach(() => {
    nav.route = 'learn';
    nav.problemFocused = false;
    authState.value = null;
    isMobileState.value = false;
    chromeState.menuOpen = false;
    railChunk.pending = false;
    localStorage.clear();
    resetAppSidebarPrefsForTests();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => {
    localStorage.clear();
    resetAppSidebarPrefsForTests();
  });

  it("keeps Learn's own section inside the workspace rail and moves header nav pills out of the header on desktop", async () => {
    for (const auth of [SIGNED_IN, GUEST, { ...GUEST, loading: true }]) {
      authState.value = auth;
      const view = await renderFrame();
      expect(erpRailMounted()).toBe(true);
      expect(learnSectionMounted()).toBe(true);
      expect(railStartsCollapsed()).toBe(false);
      expect(isUnifiedRailVisible()).toBe(true);
      expect(isHeaderNavHidden()).toBe(true);
      expect(isHeaderThemeHidden()).toBe(true);
      view.unmount();
    }
  });

  it('mounts the Learn rail on phones only while its overlay is open', async () => {
    isMobileState.value = true;
    authState.value = SIGNED_IN;
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(true);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(learnSectionMounted()).toBe(true);
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
  });

  it('opens the rail collapsed on Dojo without the Learn section', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'dojo';
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(railStartsCollapsed()).toBe(true);
    expect(learnSectionMounted()).toBe(false);
    expect(screen.getByTestId('learn-page-finder')).toBeTruthy();
    expect(tabsMounted()).toBe(false);
  });

  it('hides the rail in an open Memory world and opens it on demand', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'learn-memory';
    window.history.replaceState(null, '', '/learn/memory/worlds/big-o-city');
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
    expect(screen.getByTestId('learn-page-finder')).toBeTruthy();
  });

  it('mounts the unified rail on ERP phones only while its overlay is open', async () => {
    isMobileState.value = true;
    authState.value = SIGNED_IN;
    nav.route = 'erp';
    window.history.replaceState(null, '', '/erp/dashboard');
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(true);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(learnSectionMounted()).toBe(false);
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
  });

  it('gives Jobs the rail without the Learn sidebar', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'jobs';
    window.history.replaceState(null, '', '/jobs/search');
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(learnSectionMounted()).toBe(false);
    expect(railStartsCollapsed()).toBe(false);
    expect(screen.queryByTestId('learn-page-finder')).toBeNull();
  });

  it('keeps the rail off the public Jobs pages', async () => {
    authState.value = GUEST;
    nav.route = 'jobs';
    for (const path of [
      '/jobs/r/abcdefghij12',
      '/jobs/legal/browser-extension-privacy',
      '/jobs/support/browser-extension',
    ]) {
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      expect(erpRailMounted()).toBe(false);
      expect(isUnifiedRailVisible()).toBe(false);
      expect(isHeaderNavHidden()).toBe(false);
      expect(screen.getByRole('main').id).toBe('main-content');
      view.unmount();
    }
  });

  it('keeps landing chrome rail-free on /home and / and mounts the rail on Jobs and Learn', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'home';
    window.history.replaceState(null, '', '/home');
    const view = await renderFrame();
    expect(isHeaderNavHidden()).toBe(false);
    act(() => pushAppUrl('/'));
    expect(isHeaderNavHidden()).toBe(false);
    expect(erpRailMounted()).toBe(false);

    nav.route = 'jobs';
    window.history.replaceState(null, '', '/jobs/search');
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );
    expect(erpRailMounted()).toBe(true);
    expect(isHeaderNavHidden()).toBe(true);

    nav.route = 'learn';
    window.history.replaceState(null, '', '/learn');
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );
    expect(erpRailMounted()).toBe(true);
    expect(isHeaderNavHidden()).toBe(true);
    expect(isHeaderThemeHidden()).toBe(true);
  });

  it("holds the rail's own width while its chunk loads", async () => {
    authState.value = SIGNED_IN;
    nav.route = 'erp';
    window.history.replaceState(null, '', '/erp/dashboard');
    railChunk.pending = true;
    const placeholderWidth = () =>
      document.querySelector<HTMLElement>('[data-unified-rail-placeholder]')?.style.width;

    // Default behavior is Expand on hover: placeholder reserves only the 48px icon rail.
    const hoverView = await renderFrame();
    expect(placeholderWidth()).toBe('var(--studio-icon-rail-w, 3rem)');
    hoverView.unmount();

    // When pinned Expanded, placeholder holds the compact 13.5rem width.
    setAppSidebarBehavior('open');
    await renderFrame();
    expect(placeholderWidth()).toBe('var(--studio-rail-w, 13.5rem)');
  });

  it('clears the rail signals when the frame unmounts', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'jobs';
    window.history.replaceState(null, '', '/jobs/search');
    const view = await renderFrame();
    expect(isUnifiedRailVisible()).toBe(true);
    expect(isHeaderNavHidden()).toBe(true);
    view.unmount();
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(false);
  });

  it('mounts neither the legacy sidebar nor a tab strip for a verified signed-in learner', async () => {
    authState.value = SIGNED_IN;
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(false);
    expect(mobileDrawerMounted()).toBe(false);
    expect(document.querySelector('[data-app-sidebar-frame]')).toBeNull();
  });

  it('passes the current account session to search when identity changes', async () => {
    authState.value = { ...SIGNED_IN, userId: 'u1', identityEpoch: 1 };
    const view = await renderFrame();
    expect(screen.getByTestId('search-host').getAttribute('data-audience-key')).toBe(
      JSON.stringify(['u1', 1]),
    );

    authState.value = { ...SIGNED_IN, userId: 'u2', identityEpoch: 2, loading: true };
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('search-host').getAttribute('data-audience-key')).toBe(
      JSON.stringify(['u2', 2]),
    );
    expect(screen.getByTestId('search-host').getAttribute('data-auth-loading')).toBe('true');
  });

  it('keeps the product sync driver mounted across public routes without leaving it active', async () => {
    authState.value = SIGNED_IN;
    const view = await renderFrame();
    expect(screen.getByTestId('product-sync').getAttribute('data-enabled')).toBe('true');

    nav.route = 'home';
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('product-sync').getAttribute('data-enabled')).toBe('false');

    nav.route = 'learn';
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('product-sync').getAttribute('data-enabled')).toBe('true');
  });

  it('gives guests and anonymous accounts the rail but no tab strip on Learn', async () => {
    for (const auth of [
      GUEST,
      { ...SIGNED_IN, isAnonymous: true, profile: { id: 'g1' } as AuthApi['profile'] },
    ]) {
      authState.value = auth;
      const view = await renderFrame();
      // The tab strip stays signed-in chrome: a guest on /pricing must not see a
      // lone "Pricing ×" tab above a marketing page.
      expect(tabsMounted()).toBe(false);
      expect(erpRailMounted()).toBe(true);
      view.unmount();
    }
  });

  it('hides the persistent rail to 0px on ERP full-canvas routes and opens it on demand', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'erp';
    window.history.replaceState(null, '', '/erp/workflow/canvas/w1');
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
  });

  it('keeps the learner rail and the tab strip off Jobs, which navigates from the rail', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'jobs';
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(false);
  });

  it('does not mount a tab strip or the Learn section on Memory System', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'learn-memory';
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(false);
  });

  it('never mounts the sidebar on marketing or own-chrome routes, even signed in', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'home';
    const { unmount } = await renderFrame();
    expect(sidebarMounted()).toBe(false);
    unmount();
    nav.route = 'onboarding';
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
  });

  it('mounts the rail but no tabs while auth is loading for a hinted learner', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = { ...GUEST, loading: true };
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(tabsMounted()).toBe(false);
  });

  it('shows no tab strip while loading when there is no signed-in hint', async () => {
    authState.value = { ...GUEST, loading: true };
    await renderFrame();
    expect(tabsMounted()).toBe(false);
  });

  it('keeps the retired tab strip unmounted even for a hinted learner when the API is unreachable', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = { ...GUEST, authUnavailable: true };
    const { unmount } = await renderFrame();
    expect(tabsMounted()).toBe(false);
    unmount();
    localStorage.removeItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT);
    authState.value = GUEST;
    await renderFrame();
    expect(tabsMounted()).toBe(false);
  });

  it('ignores the hint once the verdict is in: a settled guest gets no tab strip', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = GUEST;
    await renderFrame();
    expect(tabsMounted()).toBe(false);
  });

  it('keeps AppHeader and the rail off /home, Jobs landing/shared résumé, and ERP public/guest routes', async () => {
    authState.value = GUEST;
    nav.route = 'home';
    for (const path of ['/', '/home']) {
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      expect(screen.queryByTestId('app-header')).toBeNull();
      expect(erpRailMounted()).toBe(false);
      view.unmount();
    }

    nav.route = 'jobs';
    for (const path of ['/jobs', '/jobs/overview', '/jobs/r/abcdefghij12']) {
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      expect(screen.queryByTestId('app-header'), path).toBeNull();
      expect(erpRailMounted(), path).toBe(false);
      view.unmount();
    }

    nav.route = 'erp';
    for (const path of [
      '/erp',
      '/erp/site',
      '/erp/product/pos',
      '/erp/pricing',
      '/erp/interview/guest-tok',
      '/erp/workflow/shared/guest-tok',
      '/erp/accept-invite?token=inv-1',
      '/erp/onboarding',
      '/erp/customer-signup',
      '/erp/stop-emails#secret',
    ]) {
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      expect(screen.queryByTestId('app-header'), path).toBeNull();
      expect(erpRailMounted(), path).toBe(false);
      view.unmount();
    }
  });

  it('mounts AppHeader with desktopNavHidden on ERP workspace and keeps Learn header nav visible across Learn workspace routes', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'erp';
    for (const path of ['/erp/workspace', '/erp/dashboard', '/erp?tenant=t-1']) {
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      const header = screen.getByTestId('app-header');
      expect(header.getAttribute('data-desktop-nav-hidden'), path).toBe('true');
      expect(header.getAttribute('data-unified-rail'), path).toBe('apps');
      view.unmount();
    }

    for (const [route, path, expectedRail] of [
      ['learn', '/learn', 'learn'],
      ['dojo', '/learn/dojo', 'apps'],
      ['learn-memory', '/learn/memory', 'apps'],
    ] as const) {
      nav.route = route;
      window.history.replaceState(null, '', path);
      const view = await renderFrame();
      const header = screen.getByTestId('app-header');
      expect(header.getAttribute('data-desktop-nav-hidden'), path).toBe('true');
      expect(header.getAttribute('data-unified-rail'), path).toBe(expectedRail);
      view.unmount();
    }
  });

  it('renders no sidebar outside an AuthProvider', async () => {
    authState.value = null;
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
  });
});
