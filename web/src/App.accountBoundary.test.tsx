// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const state = vi.hoisted(() => ({
  route: 'learn',
  catalogMounts: 0,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ settingsOpen: false }),
  useWorkspaceNavigation: () => ({
    route: state.route,
    hubPage: 'dashboard',
    problemFocused: false,
    activeItemId: '',
  }),
}));

vi.mock('./surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('./shell/config/MaintenanceBanner', () => ({ MaintenanceBanner: () => null }));
// The lazy hosts read auth and site config; none of them is the boundary under test.
vi.mock('./shell/AppearanceSyncHooks', () => ({ AppearanceSyncHooks: () => null }));
vi.mock('./shell/extensions/ExtensionHooksHost', () => ({ ExtensionHooksHost: () => null }));
vi.mock('@/surfaces/commerce/billing/section/BillingProblemBanner', () => ({
  BillingProblemBanner: () => null,
}));
vi.mock('@/shell/auth/AuthDialogHost', () => ({ AuthDialogHost: () => null }));
vi.mock('@/surfaces/learning/learn/interview-setup/InterviewSetupHost', () => ({
  InterviewSetupHost: () => null,
}));
vi.mock('@/shell/search/GlobalSearchHost', () => ({ GlobalSearchHost: () => null }));
vi.mock('@/surfaces/platform/feedback/FeedbackHost', () => ({ FeedbackHost: () => null }));

vi.mock('./shell/chrome/AppHeader', async () => {
  const { useState } = await import('react');
  return {
    AppHeader: () => {
      const [taps, setTaps] = useState(0);
      return (
        <header>
          <button type="button" onClick={() => setTaps((n) => n + 1)}>
            Header taps: {taps}
          </button>
        </header>
      );
    },
  };
});

vi.mock('./shell/chrome/tabs/AppTabStrip', () => ({ AppTabStrip: () => null }));

vi.mock('./shell/routing/routes', async () => {
  const { useState } = await import('react');
  const entry = (label: string) => ({ label });
  return {
    ROUTES: {
      learn: entry('My Learning'),
      profile: entry('Your profile'),
      'reset-password': entry('Reset your password'),
      activate: entry('Activate your account'),
      redeem: entry('Claim your free access'),
      jobs: entry('Jobs'),
      erp: entry('Linear ERP'),
    },
    RouteFallback: () => null,
    ErpSidebarHost: () => null,
    PlatformPaletteSync: () => null,
    Shell: () => {
      const [taps, setTaps] = useState(0);
      return (
        <button type="button" onClick={() => setTaps((n) => n + 1)}>
          Screen taps: {taps}
        </button>
      );
    },
    routeFeatureAvailability: () => 'available',
    routeNeedsCatalog: () => true,
  };
});

vi.mock('@/surfaces/learning/learn/scratch/drawer/QuickScratchDrawer', () => ({
  QuickScratchDrawer: () => null,
}));

vi.mock('./shell/routing/prefetchLearnChunks', () => ({ prefetchLearnBoot: () => {} }));
vi.mock('@/shell/prefetchRouteChunks', async (importOriginal) => {
  const { useEffect } = await import('react');
  return {
    ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
    prefetchInterviewRoute: () => {},
    prefetchCatalogProvider: () =>
      Promise.resolve({
        CatalogProvider: ({ children }: { children: ReactNode }) => {
          useEffect(() => {
            state.catalogMounts += 1;
          }, []);
          return children;
        },
      }),
  };
});
vi.mock('./surfaces/learning/learn/studio/prefetchStudioSurfaces', () => ({}));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';

const frame = () => (
  <AppHeaderProvider>
    <AppFrame />
  </AppHeaderProvider>
);

async function renderFrameWithTappedScreen() {
  const view = render(frame());
  fireEvent.click(await screen.findByRole('button', { name: 'Screen taps: 0' }));
  fireEvent.click(screen.getByRole('button', { name: 'Header taps: 0' }));
  expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Header taps: 1' })).toBeTruthy();
  return view;
}

function publish(id: string | null, anonymous: boolean) {
  act(() => publishAccountSession({ id, anonymous }));
}

describe('AppFrame account boundary', () => {
  beforeEach(() => {
    resetAccountSessionForTests();
    state.route = 'learn';
    state.catalogMounts = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('drops the screen state when another account replaces the signed-in one', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    await renderFrameWithTappedScreen();

    publish('b', false);

    expect(screen.getByRole('button', { name: 'Screen taps: 0' })).toBeTruthy();
  });

  it('drops the screen state on sign-out', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    await renderFrameWithTappedScreen();

    publish(null, true);

    expect(screen.getByRole('button', { name: 'Screen taps: 0' })).toBeTruthy();
  });

  it('drops the screen state when a guest session replaces the account', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    await renderFrameWithTappedScreen();

    publish('g', true);

    expect(screen.getByRole('button', { name: 'Screen taps: 0' })).toBeTruthy();
  });

  it('keeps guest work on screen when the guest signs in', async () => {
    publishAccountSession({ id: 'g', anonymous: true });
    await renderFrameWithTappedScreen();

    publish('a', false);

    expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
  });

  it('keeps the screen when a signed-out visitor becomes a guest and then signs in', async () => {
    await renderFrameWithTappedScreen();

    publish('g', true);
    publish('a', false);

    expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
  });

  it('keeps the screen on a re-read of the same account', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    await renderFrameWithTappedScreen();

    publish('a', false);
    publish('a', false);

    expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
  });

  it('remounts only the screen: the chrome and the catalog provider stay', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    await renderFrameWithTappedScreen();
    await waitFor(() => expect(state.catalogMounts).toBe(1));

    publish('b', false);
    publish(null, true);

    expect(screen.getByRole('button', { name: 'Screen taps: 0' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Header taps: 1' })).toBeTruthy();
    expect(state.catalogMounts).toBe(1);
    expect(screen.getByRole('main')).toBeTruthy();
  });

  it.each(['reset-password', 'activate', 'redeem', 'jobs', 'erp'])(
    'leaves the %s screen mounted through a departure',
    async (route) => {
      state.route = route;
      publishAccountSession({ id: 'a', anonymous: false });
      await renderFrameWithTappedScreen();

      publish(null, true);

      expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
    },
  );

  it('does not remount when moving between exempt and keyed routes without a departure', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    const view = await renderFrameWithTappedScreen();

    state.route = 'jobs';
    view.rerender(frame());
    state.route = 'profile';
    view.rerender(frame());

    expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();
  });

  it('applies a departure seen on an exempt route once a keyed route opens', async () => {
    state.route = 'reset-password';
    publishAccountSession({ id: 'a', anonymous: false });
    const view = await renderFrameWithTappedScreen();
    publish(null, true);
    expect(screen.getByRole('button', { name: 'Screen taps: 1' })).toBeTruthy();

    state.route = 'learn';
    view.rerender(frame());

    expect(screen.getByRole('button', { name: 'Screen taps: 0' })).toBeTruthy();
  });
});
