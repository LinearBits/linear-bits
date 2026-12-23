// @vitest-environment happy-dom

import { act, cleanup, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_SITE_CONFIG } from './lib/siteConfig';

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
const addon = vi.hoisted(() => ({ maintenanceUnavailable: false }));
const account = vi.hoisted(() => ({
  value: null as { userId: string; isAnonymous: boolean; loading: boolean } | null,
}));
const dojoUrlSync = vi.hoisted(() => vi.fn());

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ settingsOpen: false }),
  useWorkspaceNavigation: () => ({ route: 'learn', hubPage: 'dashboard' }),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => account.value }));
vi.mock('./surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('./shell/config/MaintenanceBanner', () => ({
  MaintenanceBanner: () => {
    if (addon.maintenanceUnavailable) throw new Error('Optional maintenance chunk unavailable');
    return <div data-testid="maintenance-banner" />;
  },
}));
vi.mock('./shell/chrome/AppHeader', () => ({
  AppHeader: () => <div data-testid="app-header" />,
}));
vi.mock('./shell/config/SiteConfigProvider', () => ({
  SiteConfigProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({
    config: {
      ...DEFAULT_SITE_CONFIG,
      featureFlags: {
        ...DEFAULT_FEATURE_FLAGS,
        ...Object.fromEntries([...flags.off].map((key) => [key, false])),
      },
    },
    settled: true,
    configTrusted: true,
  }),
}));
vi.mock('./shell/AppearanceSyncHooks', () => ({ AppearanceSyncHooks: () => null }));
vi.mock('./shell/ProductSyncHooks', () => ({ ProductSyncHooks: () => null }));
vi.mock('./surfaces/platform/feedback/FeedbackHost', () => ({
  FeedbackHost: () => <div data-testid="feedback" />,
}));
vi.mock('./surfaces/commerce/billing/section/BillingProblemBanner', () => ({
  BillingProblemBanner: () => <div data-testid="billing-problem-banner-host" />,
}));
vi.mock('./shell/routing/routes', () => ({
  ROUTES: { learn: { label: 'My Learning' } },
  RouteFallback: () => null,
  ErpSidebarHost: () => null,
  PlatformPaletteSync: () => null,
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

// The hosts under test, each a marker.
vi.mock('@/shell/search/GlobalSearchHost', () => ({
  GlobalSearchHost: () => <div data-testid="global-search" />,
}));
vi.mock('@/surfaces/learning/learn/scratch/drawer/QuickScratchDrawer', () => ({
  QuickScratchDrawer: () => <div data-testid="quick-scratch" />,
}));
vi.mock('@/surfaces/learning/learn/interview-setup/InterviewSetupHost', () => ({
  InterviewSetupHost: () => <div data-testid="interview-setup" />,
}));
vi.mock('@/surfaces/learning/learn/tour/LearnTours', () => ({
  LearnTours: () => <div data-testid="learn-tour" />,
}));
vi.mock('@/surfaces/learning/learn/tour', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/tour')>()),
  isTourRoute: () => true,
  hasSeenLearnTour: () => false,
  useLearnTourReplayRequests: () => 0,
}));
vi.mock('@/store/dojo/useDojoDialogUrlSync', () => ({ useDojoDialogUrlSync: dojoUrlSync }));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';

async function renderFrame() {
  render(
    <AppHeaderProvider>
      <AppFrame />
    </AppHeaderProvider>,
  );
  await screen.findByText('Route body');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const HOSTS = ['global-search', 'quick-scratch', 'interview-setup', 'learn-tour'] as const;

describe('AppFrame feature-flagged hosts', () => {
  beforeEach(() => {
    flags.off.clear();
    addon.maintenanceUnavailable = false;
    account.value = null;
    dojoUrlSync.mockClear();
  });

  it('mounts every host while its flag is on', async () => {
    await renderFrame();
    for (const id of HOSTS) expect(await screen.findByTestId(id)).toBeTruthy();
    expect(dojoUrlSync).toHaveBeenCalled();
  });

  it('draws nothing of LinearBits around a page a company shows its customers', async () => {
    account.value = { userId: 'member-fixture', isAnonymous: false, loading: false };
    const chrome = [...HOSTS, 'app-header', 'maintenance-banner', 'billing-problem-banner-host'];
    window.history.replaceState(null, '', '/erp/sales');
    await renderFrame();
    for (const id of chrome) expect(await screen.findByTestId(id)).toBeTruthy();
    cleanup();
    dojoUrlSync.mockClear();
    for (const path of [
      '/erp/book/abc',
      '/erp/book/manage',
      '/erp/shared',
      '/erp/my/abc',
      '/erp/order/abc',
      '/erp/order/status',
    ]) {
      window.history.replaceState(null, '', path);
      await renderFrame();
      for (const id of [...chrome, 'feedback']) expect(screen.queryByTestId(id)).toBeNull();
      cleanup();
    }
    expect(dojoUrlSync).not.toHaveBeenCalled();
    window.history.replaceState(null, '', '/');
  });

  it('does not mount the billing banner host for a guest', async () => {
    await renderFrame();
    expect(screen.queryByTestId('billing-problem-banner-host')).toBeNull();
  });

  it('still mounts the billing banner host for a signed-in visitor', async () => {
    account.value = { userId: 'member-fixture', isAnonymous: false, loading: false };
    await renderFrame();
    expect(await screen.findByTestId('billing-problem-banner-host')).toBeTruthy();
  });

  it('keeps the route usable when a passive chrome host cannot render', async () => {
    addon.maintenanceUnavailable = true;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await renderFrame();
      expect(screen.getByText('Route body')).toBeTruthy();
    } finally {
      logged.mockRestore();
    }
  });

  it('mounts none of them, and binds no dojo URL sync, while their flags are off', async () => {
    for (const key of ['global_search', 'scratch', 'interview_setup', 'learn_tour', 'dojo']) {
      flags.off.add(key);
    }
    await renderFrame();
    for (const id of HOSTS) expect(screen.queryByTestId(id)).toBeNull();
    expect(dojoUrlSync).not.toHaveBeenCalled();
  });
});
