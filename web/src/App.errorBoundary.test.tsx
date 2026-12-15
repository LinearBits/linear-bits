// @vitest-environment happy-dom

import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const state = vi.hoisted(() => ({
  route: 'learn',
  hubPage: 'dashboard',
  problemFocused: false,
  activeItemId: '',
  crash: true,
  drawerCrash: false,
  drawerTried: false,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ settingsOpen: false }),
  useWorkspaceNavigation: () => ({
    route: state.route,
    hubPage: state.hubPage,
    problemFocused: state.problemFocused,
    activeItemId: state.activeItemId,
  }),
}));

vi.mock('./surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('./shell/config/MaintenanceBanner', () => ({ MaintenanceBanner: () => null }));

vi.mock('./shell/chrome/AppHeader', () => ({
  AppHeader: () => (
    <header>
      <button type="button">Explore</button>
    </header>
  ),
}));

// Keep sidebar/tabs out of this isolation test so a route throw is the only
// alert under main.
vi.mock('./shell/chrome/tabs/AppTabStrip', () => ({
  AppTabStrip: () => null,
}));

vi.mock('./shell/routing/routes', () => ({
  ROUTES: {
    learn: { label: 'My Learning' },
    profile: { label: 'Your profile' },
    workspace: { label: 'Learning Studio' },
  },
  RouteFallback: () => null,
  ErpSidebarHost: () => null,
  PlatformPaletteSync: () => null,
  Shell: () => {
    if (state.crash) throw new Error('route exploded');
    return <div>Route body</div>;
  },
  routeFeatureAvailability: () => true,
  routeNeedsCatalog: () => false,
}));

vi.mock('@/surfaces/learning/learn/scratch/drawer/QuickScratchDrawer', () => ({
  QuickScratchDrawer: () => {
    state.drawerTried = true;
    if (state.drawerCrash) throw new Error('drawer chunk exploded');
    return null;
  },
}));

vi.mock('./shell/routing/prefetchLearnChunks', () => ({ prefetchLearnBoot: () => {} }));
vi.mock('@/shell/prefetchRouteChunks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
  prefetchCatalogProvider: () =>
    Promise.resolve({ CatalogProvider: ({ children }: { children: ReactNode }) => children }),
}));
vi.mock('./surfaces/learning/learn/studio/prefetchStudioSurfaces', () => ({}));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';

function renderFrame() {
  return render(
    <AppHeaderProvider>
      <AppFrame />
    </AppHeaderProvider>,
  );
}

describe('AppFrame error isolation', () => {
  beforeEach(() => {
    state.route = 'learn';
    state.hubPage = 'dashboard';
    state.problemFocused = false;
    state.activeItemId = '';
    state.crash = true;
    state.drawerCrash = false;
    state.drawerTried = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the header and main region alive when the route body throws', async () => {
    renderFrame();

    expect(await screen.findByRole('button', { name: 'Explore' })).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('route exploded')).toBeTruthy();
  });

  it('clears the crash on navigation instead of requiring a reload', () => {
    const view = renderFrame();
    expect(screen.getByRole('alert')).toBeTruthy();

    state.crash = false;
    state.route = 'profile';
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );

    expect(screen.getByText('Route body')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('clears a workspace crash when the learner opens another problem on the same route', () => {
    state.route = 'workspace';
    state.hubPage = 'problem';
    state.problemFocused = true;
    state.activeItemId = 'prep-arrays-two-sum';
    const view = renderFrame();
    expect(screen.getByRole('alert')).toBeTruthy();

    state.crash = false;
    state.activeItemId = 'prep-arrays-three-sum';
    view.rerender(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );

    expect(screen.getByText('Route body')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the page when an on-demand overlay fails to load', async () => {
    state.crash = false;
    state.drawerCrash = true;
    renderFrame();

    await waitFor(() => expect(state.drawerTried).toBe(true));
    expect(screen.getByText('Route body')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Explore' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
