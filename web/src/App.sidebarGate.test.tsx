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
vi.mock('@/surfaces/learning/learn/tokens/useWalletStatus', () => ({
  useWalletStatus: () => ({ metered: false, level: 'ok' }),
}));
vi.mock('./shell/chrome/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('./shell/chrome/AppSidebarLearnSections', () => ({
  AppSidebarLearnSections: () => <div data-testid="learn-rail-section" />,
}));
vi.mock('./shell/chrome/tabs/AppTabStrip', () => ({
  AppTabStrip: () => <div data-testid="app-tabs" />,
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
vi.mock('./surfaces/learning/learn/studio/prefetchStudioSurfaces', () => ({}));
vi.mock('./surfaces/commerce/billing/section/BillingProblemBanner', () => ({
  BillingProblemBanner: () => null,
}));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';
import { isHeaderNavHidden, isUnifiedRailVisible } from './lib/chrome/unifiedRail';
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
/** The unified ERP rail: the global rail on the learning routes, phones included. */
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

  it("keeps Learn's own sidebar inside the unified rail on Learn routes", async () => {
    authState.value = SIGNED_IN;
    await renderFrame();
    expect(learnSectionMounted()).toBe(true);
    expect(railStartsCollapsed()).toBe(false);
    expect(isUnifiedRailVisible()).toBe(true);
    expect(isHeaderNavHidden()).toBe(true);
  });

  it("gives guests Learn's sidebar in the rail too", async () => {
    authState.value = GUEST;
    await renderFrame();
    expect(learnSectionMounted()).toBe(true);
  });

  it('mounts the unified rail on phones only while its overlay is open', async () => {
    isMobileState.value = true;
    authState.value = SIGNED_IN;
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    expect(learnSectionMounted()).toBe(false);
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(true);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(learnSectionMounted()).toBe(true);
  });

  it('gives Jobs the rail without the Learn sidebar', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'jobs';
    window.history.replaceState(null, '', '/jobs/search');
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(learnSectionMounted()).toBe(false);
    expect(railStartsCollapsed()).toBe(false);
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
      view.unmount();
    }
  });

  it('opens the rail collapsed on Dojo and keeps its document tab', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'dojo';
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(railStartsCollapsed()).toBe(true);
    expect(learnSectionMounted()).toBe(false);
    expect(tabsMounted()).toBe(true);
  });

  it('keeps the landing chrome on / and mounts the workspace rail when entering /learn', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'home';
    window.history.replaceState(null, '', '/home');
    await renderFrame();
    expect(isHeaderNavHidden()).toBe(false);
    act(() => pushAppUrl('/'));
    expect(isHeaderNavHidden()).toBe(false);
    expect(erpRailMounted()).toBe(false);
  });

  it("holds the rail's own width, not the Learn sidebar's, while its chunk loads", async () => {
    authState.value = SIGNED_IN;
    railChunk.pending = true;
    const placeholderWidth = () =>
      document.querySelector<HTMLElement>('[data-unified-rail-placeholder]')?.style.width;

    // Default behavior is Expand on hover: placeholder reserves only the 48px icon rail.
    const hoverView = await renderFrame();
    expect(placeholderWidth()).toBe('var(--studio-icon-rail-w, 3rem)');
    hoverView.unmount();

    // When pinned Expanded on a standard hub, placeholder holds the compact 13.5rem width.
    setAppSidebarBehavior('open');
    const view = await renderFrame();
    expect(placeholderWidth()).toBe('var(--studio-rail-w, 13.5rem)');
    view.unmount();

    // Even when pinned Expanded, mid-density immersive routes auto-collapse to 48px.
    nav.route = 'dojo';
    await renderFrame();
    expect(placeholderWidth()).toBe('var(--studio-icon-rail-w, 3rem)');
  });

  it('clears the rail signals when the frame unmounts', async () => {
    authState.value = SIGNED_IN;
    const view = await renderFrame();
    expect(isUnifiedRailVisible()).toBe(true);
    view.unmount();
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(false);
  });

  it('mounts the unified rail and tab strip for a verified signed-in learner on an app route', async () => {
    authState.value = SIGNED_IN;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(true);
    expect(document.querySelector('[data-app-sidebar-frame]')).toBeNull();
  });

  it('gives phones the unified rail in its drawer mode and drops the tab strip', async () => {
    isMobileState.value = true;
    authState.value = SIGNED_IN;
    chromeState.menuOpen = true;
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(false);
    expect(mobileDrawerMounted()).toBe(false);
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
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

  it('gives guests the global rail but not the tab strip', async () => {
    authState.value = GUEST;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    // The tab strip stays signed-in chrome: a guest on /pricing must not see a
    // lone "Pricing ×" tab above a marketing page.
    expect(tabsMounted()).toBe(false);
  });

  it('gives anonymous (guest-session) accounts the sidebar too', async () => {
    authState.value = {
      ...SIGNED_IN,
      isAnonymous: true,
      profile: { id: 'g1' } as AuthApi['profile'],
    };
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(tabsMounted()).toBe(false);
  });

  it('hides the persistent rail to 0px on Tier 1 full-canvas routes like Memory System and opens it on demand', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'learn-memory';
    const view = await renderFrame();
    expect(erpRailMounted()).toBe(false);
    expect(tabsMounted()).toBe(true);
    view.unmount();

    chromeState.menuOpen = true;
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(screen.getByTestId('erp-rail').getAttribute('data-mobile-open')).toBe('true');
  });

  it('keeps the learner rail and the tab strip off Jobs, which navigates from the header', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'jobs';
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(false);
  });

  it('opens rail-free routes like Memory System in the document-tab strip', async () => {
    authState.value = SIGNED_IN;
    nav.route = 'learn-memory';
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
    expect(tabsMounted()).toBe(true);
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

  it('keeps the tab strip in place while auth is still loading if the last session was signed in', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = { ...GUEST, loading: true };
    await renderFrame();
    expect(erpRailMounted()).toBe(true);
    expect(tabsMounted()).toBe(true);
  });

  it('shows no tab strip while loading when there is no signed-in hint', async () => {
    authState.value = { ...GUEST, loading: true };
    await renderFrame();
    expect(tabsMounted()).toBe(false);
  });

  it('keeps the strip for a hinted learner while the API is unreachable, drops it once verified out', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = { ...GUEST, authUnavailable: true };
    const { unmount } = await renderFrame();
    expect(tabsMounted()).toBe(true);
    unmount();
    // The server answered "nobody": the hint is a layout memory, not a session.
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

  it('renders no sidebar outside an AuthProvider', async () => {
    authState.value = null;
    await renderFrame();
    expect(sidebarMounted()).toBe(false);
  });
});
