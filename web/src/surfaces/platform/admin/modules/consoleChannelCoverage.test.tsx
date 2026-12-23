/**
 * @vitest-environment happy-dom
 *
 * Every console workbench declares its panels twice — a `CHANNELS` table for
 * the canvas and a `case` arm in its own `renderPanel` switch — and nothing
 * links the two. This mounts each workbench behind the shared canvas probe,
 * waits for it to get PAST its loading gate (a workbench that answers every
 * kind with a spinner would pass this vacuously), and fails naming any declared
 * channel whose arm returned nothing.
 *
 * A new workbench belongs in the table below; a new channel needs nothing here.
 */
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { pullAdminContentCatalogSummary } from '@linearbits/shared/api/contentApi';
import {
  getAdminSiteConfig,
  listAdminPages,
  listAdminUsers,
} from '@linearbits/shared/api/adminUsersApi';
import { fetchAdminBillingCatalog } from '@linearbits/shared/billing/adminApi';
import { fetchAdminFeedbackStats } from '@linearbits/shared/feedback/adminFeedbackApi';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { ToastProvider } from '@admin/shell/ToastProvider';
import {
  resetConsoleChannelProbe,
  unreachableConsoleChannels,
  unrenderedConsoleChannels,
} from '@admin/test/consoleChannels';
import { makeFlagSnapshot, serveFlagSnapshot } from './flags/__fixtures__/flagSnapshot';
import { fetchFlagHistory } from './flags/flagsHistoryApi';
import {
  fetchAdminBillingCatalogResult,
  fetchCreditPacksResult,
} from './billing/billingCatalogApi';
import { fetchCompanies, fetchSeatPricing } from './companies/companiesApi';
import { listComps } from './comps/compsApi';
import { fetchAdminMetrics, fetchAuditFeed } from './dashboard/metricsApi';
import { fetchResourceCatalog, listResource } from './data/resourceApi';
import { fetchAccessPolicy } from './access/accessApi';
import { BillingWorkbench } from './billing/BillingWorkbench';
import { BillingCatalogWorkbench } from './billing/BillingCatalogWorkbench';
import { CompaniesWorkbench } from './companies/CompaniesWorkbench';
import { CompsWorkbench } from './comps/CompsWorkbench';
import { ConfigWorkbench } from './config/ConfigWorkbench';
import { DashboardWorkbench } from './dashboard/DashboardWorkbench';
import { FlagsWorkbench } from './flags/FlagsWorkbench';

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  const { ConsoleCanvasProbe } = await import('@admin/test/consoleChannels');
  return { ...actual, AdminConsoleCanvas: ConsoleCanvasProbe };
});

vi.mock('@linearbits/shared/api/billingApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/billingApi')>(
    '@linearbits/shared/api/billingApi',
  )),
  fetchBillingCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalogSummary: vi.fn(),
}));
vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  listAdminUsers: vi.fn(),
  getAdminUser: vi.fn(),
  getAdminSiteConfig: vi.fn(),
  listAdminPages: vi.fn(),
  putAdminSiteConfig: vi.fn(),
}));
// The dashboard's module teasers fan out across half the console's APIs; the
// setup's network guard turns any one that is left real into a failure.
vi.mock('@linearbits/shared/feedback/adminFeedbackApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/feedback/adminFeedbackApi')>(
    '@linearbits/shared/feedback/adminFeedbackApi',
  )),
  fetchAdminFeedbackStats: vi.fn(),
}));

// Partial mocks throughout: these modules also export pure helpers the panels
// call directly, and replacing a whole module leaves those undefined — which
// takes the render down instead of failing one assertion.
// `usePlanOptions` and the dashboard teasers read the catalog from billing/adminApi
// and billing/api, different modules from the one the catalog workbench uses.
vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  fetchAdminBillingCatalog: vi.fn(async () => null),
}));
vi.mock('@linearbits/shared/billing/api', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/api')>(
    '@linearbits/shared/billing/api',
  )),
  fetchBillingCatalog: vi.fn(async () => null),
}));

vi.mock('./flags/featureFlagsApi', async () => {
  const actual =
    await vi.importActual<typeof import('./flags/featureFlagsApi')>('./flags/featureFlagsApi');
  return { ...actual, fetchAdminFeatureFlags: vi.fn(), patchAdminFeatureFlags: vi.fn() };
});

vi.mock('./flags/flagsHistoryApi', async () => {
  const actual =
    await vi.importActual<typeof import('./flags/flagsHistoryApi')>('./flags/flagsHistoryApi');
  return { ...actual, fetchFlagHistory: vi.fn() };
});

vi.mock('./billing/billingCatalogApi', () => ({
  fetchAdminBillingCatalogResult: vi.fn(),
  fetchCreditPacksResult: vi.fn(),
  readSharedAdminBillingCatalog: vi.fn(async () => null),
  invalidateSharedAdminBillingCatalog: vi.fn(),
}));

vi.mock('./billing/UsageLimitsPanel', () => ({
  UsageLimitsPanel: () => <p>Usage limits</p>,
}));
vi.mock('./billing/TokenPricesPanel', () => ({
  TokenPricesPanel: () => <p>Token prices</p>,
}));
vi.mock('./billing/ContentAccessPanel', () => ({
  ContentAccessPanel: () => <p>Content access</p>,
}));
vi.mock('./billing/PlanFeaturesPanel', () => ({
  PlanFeaturesPanel: () => <p>Pro features</p>,
}));

vi.mock('./billing/tokenEconomyApi', () => ({
  fetchTokenPrices: vi.fn(async () => ({ ok: true, status: 200, data: [] })),
  updateTokenPrice: vi.fn(),
  fetchLearnTokenWallet: vi.fn(async () => ({ ok: false, status: 503, error: 'offline in test' })),
  adjustLearnTokens: vi.fn(),
}));

vi.mock('./billing/revenueLedgersApi', async () => {
  const actual = await vi.importActual<typeof import('./billing/revenueLedgersApi')>(
    './billing/revenueLedgersApi',
  );
  const page = async () => ({ ok: true, status: 200, data: { rows: [], total: 0 } });
  return {
    ...actual,
    fetchRefundLedger: vi.fn(async () => ({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, totals: [] },
    })),
    fetchUnifiedRevenueLedger: vi.fn(async () => ({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, totals: [] },
    })),
    fetchSubscriptionEvents: vi.fn(async () => ({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, types: [] },
    })),
    fetchPastDueQueue: vi.fn(page),
    fetchPayingSeries: vi.fn(async () => ({ ok: false, status: 503, error: 'offline in test' })),
  };
});

vi.mock('./companies/companiesApi', () => ({
  fetchCompanies: vi.fn(),
  fetchSeatPricing: vi.fn(),
}));

vi.mock('./comps/compsApi', async () => {
  const actual = await vi.importActual<typeof import('./comps/compsApi')>('./comps/compsApi');
  return { ...actual, listComps: vi.fn(), createComp: vi.fn(), revokeComp: vi.fn() };
});

vi.mock('./dashboard/metricsApi', async () => {
  const actual =
    await vi.importActual<typeof import('./dashboard/metricsApi')>('./dashboard/metricsApi');
  return {
    ...actual,
    fetchAdminMetrics: vi.fn(),
    fetchAuditFeed: vi.fn(),
    fetchAuditTotal: vi.fn(async () => ({ ok: true as const, total: 0 })),
  };
});

vi.mock('./dashboard/clientErrorsApi', () => ({
  fetchClientErrors: vi.fn(async () => ({ ok: false, status: 503, error: 'offline in test' })),
  fetchClientErrorDetail: vi.fn(async () => ({ ok: false, status: 503, error: 'offline in test' })),
}));

vi.mock('./data/resourceApi', async () => {
  const actual = await vi.importActual<typeof import('./data/resourceApi')>('./data/resourceApi');
  return { ...actual, fetchResourceCatalog: vi.fn(), listResource: vi.fn() };
});

vi.mock('./community/communityApi', () => ({
  fetchCommunityOverview: vi.fn(async () => ({
    ok: true,
    data: {
      available: true,
      comments: { total: 0, live: 0, deleted: 0, last7d: 0, last30d: 0 },
      reactions: { orbitTotal: 0, orbitLast7d: 0, contentTotal: 0, contentLast7d: 0 },
      topEntities: [],
    },
  })),
}));

vi.mock('@/lib/jobsPlatform/kpisApi', () => ({
  fetchJobsKpis: vi.fn(async () => ({
    ok: false,
    status: 503,
    error: 'Jobs is not served in this test',
  })),
}));

vi.mock('./growth/growthApi', async () => ({
  ...(await vi.importActual<typeof import('./growth/growthApi')>('./growth/growthApi')),
  listPromoCodes: vi.fn(async () => ({ ok: true, data: { items: [], total: 0 } })),
}));

vi.mock('./analytics/engagementApi', () => ({
  fetchEngagementReport: vi.fn(async () => ({
    ok: true,
    data: { overview: { activeUsers: 0 } },
  })),
}));

vi.mock('./access/accessApi', async () => {
  const actual = await vi.importActual<typeof import('./access/accessApi')>('./access/accessApi');
  return { ...actual, fetchAccessPolicy: vi.fn() };
});

vi.mock('./config/DailyReportSettingsPanel', () => ({
  DailyReportSettingsPanel: () => <p>Daily report settings</p>,
}));

vi.mock('./billing/BillingGrantLifecycle', () => ({
  BillingGrantLifecycle: () => <p>Active grants</p>,
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ refresh: vi.fn() }),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({
    profile: { id: 'admin-1', email: 'admin@linearbits.com', admin_role: 'owner', is_admin: true },
  }),
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: () => true,
  useAdminModulePermission: () => true,
  useAdminRole: () => 'owner',
  useIsPlatformOwner: () => true,
}));

vi.mock('./templates/templatesApi', () => ({
  fetchMailRegistry: vi.fn(async () => ({
    ok: true as const,
    status: 200,
    data: { templates: [], messages: [], delivery: null },
  })),
}));

/**
 * One workbench, and the thing on screen that proves its data arrived.
 *
 * `settled` is the non-vacuity guard: four of these six answer every kind with
 * a spinner or a retry while their first read is in flight, so asserting before
 * it resolves would pass without a single `case` arm being reached.
 */
const WORKBENCHES: readonly {
  name: string;
  element: ReactElement;
  settled: () => Promise<unknown>;
}[] = [
  {
    name: 'BillingWorkbench',
    element: <BillingWorkbench />,
    settled: () => screen.findByRole('button', { name: /ada@example\.com/i }),
  },
  {
    name: 'BillingCatalogWorkbench',
    element: <BillingCatalogWorkbench />,
    settled: () => screen.findAllByText('No rows.'),
  },
  {
    name: 'CompaniesWorkbench',
    element: <CompaniesWorkbench />,
    settled: () => screen.findByText('No company has a plan yet.'),
  },
  {
    name: 'CompsWorkbench',
    element: <CompsWorkbench />,
    settled: () => screen.findByText('No free access has been given yet.'),
  },
  {
    name: 'ConfigWorkbench',
    element: <ConfigWorkbench />,
    settled: () => screen.findByRole('form', { name: 'Layout configuration' }),
  },
  {
    name: 'DashboardWorkbench',
    element: <DashboardWorkbench />,
    settled: () => screen.findByText(/Metrics unavailable/),
  },
  {
    name: 'FlagsWorkbench',
    element: <FlagsWorkbench />,
    // Settled once the flag snapshot has been read and rendered, not on a copy
    // line: the settle condition must not depend on a sentence in a panel body.
    settled: () => screen.findAllByRole('switch'),
  },
];

describe('console channel coverage', () => {
  let probeRuntime = createTestRuntime();

  beforeEach(() => {
    probeRuntime = createTestRuntime();
    resetConsoleChannelProbe(probeRuntime);
    serveFlagSnapshot(makeFlagSnapshot());
    vi.mocked(fetchFlagHistory).mockResolvedValue({ ok: true, data: { rows: [], total: 0 } });
    vi.mocked(listAdminUsers).mockResolvedValue({
      rows: [
        {
          id: 'u1',
          email: 'ada@example.com',
          display_name: 'Ada',
          plan_id: 'pro',
        },
      ],
      total: 1,
    } as Awaited<ReturnType<typeof listAdminUsers>>);
    vi.mocked(getAdminSiteConfig).mockResolvedValue({});
    vi.mocked(listAdminPages).mockResolvedValue([]);
    vi.mocked(fetchAdminBillingCatalog).mockResolvedValue(null);
    vi.mocked(fetchAdminFeedbackStats).mockResolvedValue(null);
    vi.mocked(pullAdminContentCatalogSummary).mockResolvedValue(null);
    // Every list empty rather than absent: the panels must get past "Loading
    // catalog…" for their arms to run at all.
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        services: [],
        entitlements: [],
        plans: [],
        offers: [],
        plan_prices: [],
        grant_rules: [],
        paywalls: [],
      },
    });
    vi.mocked(fetchCreditPacksResult).mockResolvedValue({ ok: true, status: 200, data: [] });
    vi.mocked(fetchCompanies).mockResolvedValue({
      ok: true,
      status: 200,
      data: { companies: [] },
    });
    vi.mocked(fetchSeatPricing).mockResolvedValue({
      ok: true,
      status: 200,
      data: { stripe_ready: true, prices: [] },
    });
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [], total: 0, live: 0 },
    });
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: false, error: 'offline in test' });
    vi.mocked(fetchAuditFeed).mockResolvedValue({ ok: false, error: 'offline in test' });
    vi.mocked(fetchResourceCatalog).mockResolvedValue([]);
    vi.mocked(listResource).mockResolvedValue({ rows: [], total: 0 });
    vi.mocked(fetchAccessPolicy).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'offline in test',
    });
  });

  afterEach(() => {
    cleanup();
    resetConsoleChannelProbe(probeRuntime);
    vi.clearAllMocks();
  });

  for (const workbench of WORKBENCHES) {
    it(`${workbench.name} renders a panel for every channel it declares`, async () => {
      render(
        <RuntimeProvider runtime={probeRuntime}>
          <MemoryRouter>
            <ToastProvider>{workbench.element}</ToastProvider>
          </MemoryRouter>
        </RuntimeProvider>,
      );

      await workbench.settled();

      expect(unrenderedConsoleChannels(probeRuntime)).toEqual([]);
      // …and every one of those panels is reachable from some view tab.
      expect(unreachableConsoleChannels(probeRuntime)).toEqual([]);
    });
  }
});
