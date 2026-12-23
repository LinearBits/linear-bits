/**
 * @vitest-environment happy-dom
 */
import type { ReactElement } from 'react';
import { cleanup, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  metrics: vi.fn(),
  config: vi.fn(),
  catalog: vi.fn(),
  listResource: vi.fn(),
  listAdminUsers: vi.fn(),
  listAdminPages: vi.fn(),
  pullAdminContentCatalogSummary: vi.fn(),
  feedbackStats: vi.fn(),
  communityOverview: vi.fn(),
  billingCatalog: vi.fn(),
  fetchAdminFeatureFlags: vi.fn(),
  accessPolicy: vi.fn(),
  listComps: vi.fn(),
  fetchCompanies: vi.fn(),
  fetchMailRegistry: vi.fn(),
  auditTotal: vi.fn(),
  engagementReport: vi.fn(),
  erpRuntimeState: vi.fn(),
}));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalogSummary: mocks.pullAdminContentCatalogSummary,
}));
vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  getAdminSiteConfig: mocks.config,
  listAdminUsers: mocks.listAdminUsers,
  listAdminPages: mocks.listAdminPages,
}));
vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  fetchAdminBillingCatalog: mocks.billingCatalog,
}));
vi.mock('@linearbits/shared/feedback/adminFeedbackApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/feedback/adminFeedbackApi')>(
    '@linearbits/shared/feedback/adminFeedbackApi',
  )),
  fetchAdminFeedbackStats: mocks.feedbackStats,
}));

vi.mock('@admin/modules/data/resourceApi', () => ({
  fetchResourceCatalog: mocks.catalog,
  listResource: mocks.listResource,
}));

vi.mock('@admin/modules/community/communityApi', () => ({
  fetchCommunityOverview: mocks.communityOverview,
}));
vi.mock('@admin/modules/analytics/engagementApi', () => ({
  fetchEngagementReport: mocks.engagementReport,
}));
vi.mock('@admin/modules/access/accessApi', () => ({
  fetchAccessPolicy: mocks.accessPolicy,
}));

vi.mock('@admin/modules/companies/companiesApi', () => ({
  fetchCompanies: mocks.fetchCompanies,
}));
vi.mock('@admin/modules/comps/compsApi', () => ({
  listComps: mocks.listComps,
}));

vi.mock('@admin/modules/growth/growthApi', () => ({
  listPromoCodes: vi.fn(async () => ({
    ok: true,
    status: 200,
    data: { items: [{ stats: { converted: 2 } }, { stats: { converted: 1 } }], total: 2 },
  })),
}));
vi.mock('@admin/modules/templates/templatesApi', () => ({
  fetchMailRegistry: mocks.fetchMailRegistry,
}));
vi.mock('@admin/modules/dashboard/clientErrorsApi', () => ({
  fetchClientErrors: vi.fn(async () => ({ ok: true, rows: [], total: 4 })),
}));
vi.mock('@admin/modules/extensions/extensionsAdminApi', () => ({
  fetchAdminExtensions: async () => ({
    ok: true,
    status: 200,
    data: {
      modules: [
        {
          name: 'study-journal',
          routePrefix: '/api/ext/study-journal/',
          hasWorkers: false,
          hasHealth: true,
          privacyTables: [],
        },
      ],
      flags: [
        { key: 'ext_study_journal_enabled', effective: false },
        { key: 'ext_zig_enabled', effective: true },
      ],
      storeAvailable: true,
      storeDegraded: false,
    },
  }),
}));
vi.mock('@/lib/jobsPlatform/kpisApi', () => ({
  fetchJobsKpis: async () => ({
    ok: true,
    status: 200,
    data: {
      candidates: {
        applications: 1589,
        applications7d: 24,
        resumes: 410,
        activeExtensionTokens: 12,
      },
      outbox: { notificationDead: 1, forwardStuck: 0, emailApplyNeedsReview: 1 },
      employers: { manualPending: 1 },
    },
  }),
}));
vi.mock('@/lib/erpPlatform/runtimeStatus', () => ({
  fetchErpRuntimeState: mocks.erpRuntimeState,
}));
vi.mock('@erp-platform/api/platformApi', () => ({
  fetchPlatformTenantSummaries: async () => [
    { id: 't-1', name: 'Acme Corp', is_active: true, status: 'active' },
  ],
}));

// Partial: `migrationStatus` is a pure helper the System teaser calls directly.
vi.mock('./metricsApi', async () => ({
  ...(await vi.importActual<typeof import('./metricsApi')>('./metricsApi')),
  fetchAdminMetrics: mocks.metrics,
  fetchAuditTotal: mocks.auditTotal,
}));

// Partial: `flagStoreHealth` is a pure helper the stat calls directly, and a
// factory that replaced the whole module left it undefined.
vi.mock('@admin/modules/flags/featureFlagsApi', async () => {
  const actual = await vi.importActual<typeof import('@admin/modules/flags/featureFlagsApi')>(
    '@admin/modules/flags/featureFlagsApi',
  );
  return { ...actual, fetchAdminFeatureFlags: mocks.fetchAdminFeatureFlags };
});

function flagSnapshotResult(store: { storeAvailable: boolean; storeDegraded?: boolean }) {
  return {
    ok: true as const,
    status: 200,
    data: {
      etag: 'flags-1',
      flags: [
        { key: 'scenes', effective: true, overridden: true, version: 3 },
        { key: 'interview', effective: false, overridden: false, version: 0 },
      ],
      ...store,
    },
  };
}

import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { adminModules } from '@admin/shell/adminRegistry';
import { invalidateSharedAdminBillingCatalog } from '@admin/modules/billing/billingCatalogApi';
import { clearDashboardStatsCache, useDashboardStats } from './useDashboardStats';

function Probe({
  moduleIds,
  allowGlobalMetrics = false,
  viewerId,
}: {
  moduleIds: string[];
  allowGlobalMetrics?: boolean;
  viewerId?: string;
}) {
  const stats = useDashboardStats(moduleIds, allowGlobalMetrics, viewerId);
  return (
    <>
      {moduleIds.map((id) => (
        <output key={id} data-testid={id} data-error={stats[id]?.error ? 'yes' : 'no'}>
          {stats[id]?.label}
        </output>
      ))}
    </>
  );
}

describe('useDashboardStats', () => {
  let runtime = createTestRuntime();
  const render = (ui: ReactElement) =>
    rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

  beforeEach(() => {
    runtime = createTestRuntime();
    vi.clearAllMocks();
    clearDashboardStatsCache(runtime);
    invalidateSharedAdminBillingCatalog(runtime);
    mocks.erpRuntimeState.mockResolvedValue({ state: 'running' });
    mocks.accessPolicy.mockResolvedValue({ ok: true, data: { admins: [] } });
    mocks.listComps.mockResolvedValue({ ok: true, data: { comps: [] } });
    mocks.fetchCompanies.mockResolvedValue({
      ok: true,
      data: {
        companies: [
          { active: true, seats_used: 12 },
          { active: false, seats_used: 4 },
        ],
      },
    });
    mocks.communityOverview.mockResolvedValue({
      ok: true,
      data: {
        available: true,
        comments: { total: 12, live: 10, deleted: 2, last7d: 3, last30d: 7 },
        reactions: { orbitTotal: 0, orbitLast7d: 0, contentTotal: 0, contentLast7d: 0 },
        topEntities: [],
      },
    });
    mocks.engagementReport.mockResolvedValue({
      ok: true,
      data: { overview: { activeUsers: 9 } },
    });
    mocks.fetchMailRegistry.mockResolvedValue({
      ok: true,
      data: {
        templates: [{ id: 'password_reset' }],
        messages: [{ id: 'password_reset' }, { id: 'welcome' }],
        delivery: { configured: true, provider: 'resend' },
      },
    });
    mocks.listResource.mockResolvedValue({ rows: [], total: 0 });
    mocks.metrics.mockResolvedValue({
      ok: true,
      data: {
        users: { total: 42 },
        billing: { paid: 7 },
        ops: { revenue: { payingActive: 5 } },
        content: { problems: 382, courses: 19 },
        health: {
          dbLatencyMs: 4,
          migration: { available: true, pendingCount: 0, driftedCount: 0, unverifiedCount: 0 },
        },
      },
    });
    mocks.auditTotal.mockResolvedValue({ ok: true, total: 1280 });
    mocks.config.mockResolvedValue({ featureFlags: { jobtrace: true, learn: true } });
    mocks.catalog.mockResolvedValue([]);
    mocks.listResource.mockResolvedValue({ rows: [], total: 0 });
    mocks.listAdminUsers.mockImplementation(async (params: { plan_id?: string } = {}) => {
      if (params.plan_id === 'pro') return { rows: [], total: 5 };
      if (params.plan_id === 'starter') return { rows: [], total: 2 };
      return { rows: [], total: 42 };
    });
    mocks.listAdminPages.mockResolvedValue([{ published: true }, { published: false }]);
    mocks.pullAdminContentCatalogSummary.mockResolvedValue({ courses: 0, problems: 0 });
    mocks.feedbackStats.mockResolvedValue({ open: 3, total: 12 });
    mocks.billingCatalog.mockResolvedValue({
      plans: [
        { id: 'pro', active: true },
        { id: 'legacy', active: false },
      ],
      offers: [{ id: 'pro-monthly' }, { id: 'pro-annual' }],
      services: [],
      entitlements: [],
      grant_rules: [],
      paywalls: [],
    });
  });

  afterEach(cleanup);

  it('counts ERP tenants while the runtime runs and says when it is offline', async () => {
    const { unmount } = render(<Probe moduleIds={['erp-platform']} allowGlobalMetrics />);
    await waitFor(() =>
      expect(screen.getByTestId('erp-platform').textContent).toBe('1 ERP tenant · 1 active'),
    );
    unmount();

    clearDashboardStatsCache(runtime);
    mocks.erpRuntimeState.mockResolvedValue({ state: 'offline', reason: 'not-mounted' });
    render(<Probe moduleIds={['erp-platform']} allowGlobalMetrics />);
    await waitFor(() =>
      expect(screen.getByTestId('erp-platform').textContent).toBe('ERP runtime offline'),
    );
  });

  it('fetches only the modules visible to a full admin', async () => {
    render(<Probe moduleIds={['users', 'billing']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('users').textContent).toBe('42 registered users'),
    );
    expect(screen.getByTestId('billing').textContent).toBe('5 paying accounts');
    expect(mocks.metrics).toHaveBeenCalledTimes(1);
    expect(mocks.config).not.toHaveBeenCalled();
    expect(mocks.catalog).not.toHaveBeenCalled();
    expect(mocks.listResource).not.toHaveBeenCalled();
    expect(mocks.listAdminUsers).not.toHaveBeenCalled();
  });

  // Three storage states, matching the Flags and Site Config surfaces. Keying
  // off `storeAvailable` alone reported healthy storage during an outage that
  // was serving a stale snapshot.
  it('marks the flag teaser degraded, distinctly from unavailable and healthy', async () => {
    mocks.fetchAdminFeatureFlags.mockResolvedValue(
      flagSnapshotResult({ storeAvailable: true, storeDegraded: true }),
    );
    render(<Probe moduleIds={['flags']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('flags').textContent).toBe(
        '1/2 on · 1 override · storage degraded (stale reads)',
      ),
    );
  });

  it('leaves the flag teaser unadorned while storage is healthy', async () => {
    mocks.fetchAdminFeatureFlags.mockResolvedValue(flagSnapshotResult({ storeAvailable: true }));
    render(<Probe moduleIds={['flags']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('flags').textContent).toBe('1/2 on · 1 override'),
    );
  });

  it('still says unavailable when the store never answered', async () => {
    mocks.fetchAdminFeatureFlags.mockResolvedValue(
      flagSnapshotResult({ storeAvailable: false, storeDegraded: true }),
    );
    render(<Probe moduleIds={['flags']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('flags').textContent).toBe(
        '1/2 on · 1 override · storage unavailable',
      ),
    );
  });

  it('labels full-admin content metrics as active canonical records', async () => {
    render(<Probe moduleIds={['content']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('content').textContent).toBe(
        '382 active problems · 19 active courses',
      ),
    );
  });

  // Every card used to wait on `Promise.allSettled`, so one slow endpoint held
  // the whole launcher on "Loading…".
  it('resolves each teaser on its own instead of waiting for the slowest', async () => {
    mocks.feedbackStats.mockReturnValue(new Promise(() => {}));
    render(<Probe moduleIds={['users', 'feedback']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('users').textContent).toBe('42 registered users'),
    );
    expect(screen.getByTestId('feedback').textContent).toBe('Loading…');
  });

  it('uses scoped list endpoints instead of metrics for support/editor roles', async () => {
    render(<Probe moduleIds={['users']} />);

    await waitFor(() =>
      expect(screen.getByTestId('users').textContent).toBe('42 registered users'),
    );
    expect(mocks.metrics).not.toHaveBeenCalled();
    expect(mocks.listAdminUsers).toHaveBeenCalled();
  });

  // The Revenue card is shown on Revenue view, which is what the metrics route
  // checks. Counting paid plans through the users list needed the Accounts grant,
  // so an admin holding Revenue alone saw a permanently failed teaser.
  it('reads the Revenue teaser from metrics, never from the Accounts list', async () => {
    render(<Probe moduleIds={['billing']} />);

    await waitFor(() =>
      expect(screen.getByTestId('billing').textContent).toBe('5 paying accounts'),
    );
    expect(mocks.listAdminUsers).not.toHaveBeenCalled();
  });

  // GET /api/admin/config/site takes Site Config view, so a delegated viewer
  // reads the same live label as a manager — including a maintenance notice
  // that is on, which a fixed "read-only" placeholder used to hide from them.
  it('reads the Site Config teaser for a delegated operator', async () => {
    mocks.config.mockResolvedValue({
      homeHeroPageSlug: 'spring',
      maintenance: { enabled: true },
    });
    render(<Probe moduleIds={['config']} />);

    await waitFor(() =>
      expect(screen.getByTestId('config').textContent).toBe('hero: spring · Maintenance notice on'),
    );
    expect(screen.getByTestId('config').getAttribute('data-error')).toBe('no');
    expect(mocks.config).toHaveBeenCalledTimes(1);
  });

  it('uses the count-only catalog summary for content-editor teasers', async () => {
    mocks.pullAdminContentCatalogSummary.mockResolvedValue({ courses: 3, problems: 42 });
    render(<Probe moduleIds={['content']} />);

    await waitFor(() =>
      expect(screen.getByTestId('content').textContent).toBe(
        '42 problem items · 3 courses (incl. archived)',
      ),
    );
    expect(mocks.metrics).not.toHaveBeenCalled();
    expect(mocks.pullAdminContentCatalogSummary).toHaveBeenCalledTimes(1);
  });

  it('loads feedback and billing-catalog teasers without the metrics endpoint', async () => {
    render(<Probe moduleIds={['feedback', 'billing-catalog']} />);

    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
    );
    expect(screen.getByTestId('billing-catalog').textContent).toBe('1 plan · 2 offers');
    expect(mocks.metrics).not.toHaveBeenCalled();
    expect(mocks.feedbackStats).toHaveBeenCalledTimes(1);
    expect(mocks.billingCatalog).toHaveBeenCalledTimes(1);
  });

  // The launcher used to string-match these labels into "Needs attention", so a
  // single failed metrics call condemned four healthy modules. The flag says the
  // teaser failed; the label still says which one.
  it('flags a failed teaser as an error and keeps its specific copy', async () => {
    mocks.metrics.mockResolvedValue({ ok: false, error: 'metrics unavailable' });
    mocks.feedbackStats.mockResolvedValue(null);
    render(<Probe moduleIds={['content', 'users', 'feedback']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('content').textContent).toBe('Catalog unavailable'),
    );
    expect(screen.getByTestId('content').getAttribute('data-error')).toBe('yes');
    expect(screen.getByTestId('users').textContent).toBe('Stats unavailable');
    expect(screen.getByTestId('feedback').textContent).toBe('Feedback unavailable');
    expect(screen.getByTestId('feedback').getAttribute('data-error')).toBe('yes');
  });

  it('leaves a healthy teaser unflagged', async () => {
    render(<Probe moduleIds={['users']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('users').textContent).toBe('42 registered users'),
    );
    expect(screen.getByTestId('users').getAttribute('data-error')).toBe('no');
  });

  // A registered module with no fetcher is stuck on "Loading…" forever, because
  // every run reseeds the map from `emptyStats()`. That is invisible in review
  // and permanent in production, so the registry and the fetcher map are pinned
  // to each other here.
  // A module without a fetcher never leaves "Loading…", which the launcher
  // reads as "Checking admin systems" forever. Templates shipped that way:
  // its card rendered an empty label, which the old form of this test accepted.
  it('has a fetcher for every module the console registers', async () => {
    const ids = adminModules.map((module) => module.id);
    render(<Probe moduleIds={ids} allowGlobalMetrics />);

    await waitFor(() => {
      for (const id of ids) {
        const label = screen.getByTestId(id).textContent;
        expect(label, id).not.toBe('');
        expect(label, id).not.toBe('Loading…');
      }
    });
    expect(screen.getByTestId('templates').textContent).toBe(
      '3 mail templates · delivery via resend',
    );
    expect(screen.getByTestId('community').textContent).toBe('10 live comments · 3 this week');
    expect(screen.getByTestId('analytics').textContent).toBe('9 active users this week');
    expect(screen.getByTestId('growth').textContent).toBe('2 live promo codes · 3 converted');
    expect(screen.getByTestId('ml').textContent).toBe('Rule-based tools and anomalies');
    expect(screen.getByTestId('jobs').textContent).toBe(
      '1,589 tracked applications · 3 need attention',
    );
    expect(screen.getByTestId('errors').textContent).toBe('4 open error groups · 24 h');
    expect(screen.getByTestId('extensions').textContent).toBe('1 API module · 1 of 2 flags on');
    expect(screen.getByTestId('ext-study-journal-admin').textContent).toBe('Installed extension');
  });

  it('starts the growth teaser on its loading label', async () => {
    render(<Probe moduleIds={['growth']} allowGlobalMetrics />);

    expect(screen.getByTestId('growth').textContent).toBe('Loading…');
    await waitFor(() =>
      expect(screen.getByTestId('growth').textContent).toBe('2 live promo codes · 3 converted'),
    );
  });

  it('teases the audit log total and the system health block', async () => {
    render(<Probe moduleIds={['audit', 'system']} allowGlobalMetrics />);

    await waitFor(() => {
      expect(screen.getByTestId('audit').textContent).toBe(
        `${(1280).toLocaleString()} audited actions`,
      );
      expect(screen.getByTestId('system').textContent).toBe('DB 4ms · migrations up to date');
    });
  });

  it('flags pending migrations and a failed audit read on the teasers', async () => {
    mocks.metrics.mockResolvedValue({
      ok: true,
      data: {
        health: { dbLatencyMs: null, migration: { available: true, pendingCount: 2 } },
      },
    });
    mocks.auditTotal.mockResolvedValue({ ok: false, error: 'forbidden' });
    render(<Probe moduleIds={['audit', 'system']} allowGlobalMetrics />);

    await waitFor(() => {
      expect(screen.getByTestId('system').textContent).toBe(
        'DB not answering · migrations 2 pending',
      );
      expect(screen.getByTestId('audit').textContent).toBe('Audit log unavailable');
      expect(screen.getByTestId('audit').dataset.error).toBe('yes');
    });
  });

  it('reports an unconfigured mailer on the templates teaser', async () => {
    mocks.fetchMailRegistry.mockResolvedValue({
      ok: true,
      data: { templates: [], messages: [{ id: 'welcome' }], delivery: { configured: false } },
    });
    render(<Probe moduleIds={['templates']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('templates').textContent).toBe(
        '1 mail template · delivery not configured',
      ),
    );
  });

  // Every return to the launcher used to reset all cards to "Loading…" and
  // repeat the whole fan-out.
  it('paints cached teasers on remount and skips requests inside the TTL', async () => {
    const first = render(<Probe moduleIds={['users', 'feedback']} allowGlobalMetrics />);
    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
    );
    first.unmount();

    render(<Probe moduleIds={['users', 'feedback']} allowGlobalMetrics />);
    expect(screen.getByTestId('users').textContent).toBe('42 registered users');
    expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total');
    expect(mocks.metrics).toHaveBeenCalledTimes(1);
    expect(mocks.feedbackStats).toHaveBeenCalledTimes(1);
  });

  it('shows stale teasers at once and refreshes them after the TTL', async () => {
    const nowSpy = vi.spyOn(Date, 'now');
    try {
      nowSpy.mockReturnValue(1_000);
      const first = render(<Probe moduleIds={['feedback']} />);
      await waitFor(() =>
        expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
      );
      first.unmount();

      nowSpy.mockReturnValue(1_000 + 61_000);
      mocks.feedbackStats.mockResolvedValue({ open: 4, total: 13 });
      render(<Probe moduleIds={['feedback']} />);
      expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total');
      await waitFor(() =>
        expect(screen.getByTestId('feedback').textContent).toBe('4 open · 13 total'),
      );
      expect(mocks.feedbackStats).toHaveBeenCalledTimes(2);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('joins a teaser request still in flight instead of starting another', async () => {
    let release!: (value: { open: number; total: number }) => void;
    mocks.feedbackStats.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const first = render(<Probe moduleIds={['feedback']} />);
    first.unmount();
    render(<Probe moduleIds={['feedback']} />);
    release({ open: 1, total: 2 });

    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('1 open · 2 total'),
    );
    expect(mocks.feedbackStats).toHaveBeenCalledTimes(1);
  });

  it('keeps cached teasers per operator', async () => {
    const first = render(<Probe moduleIds={['feedback']} viewerId="owner-1" />);
    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
    );
    first.unmount();

    mocks.feedbackStats.mockReturnValue(new Promise(() => {}));
    render(<Probe moduleIds={['feedback']} viewerId="support-2" />);
    expect(screen.getByTestId('feedback').textContent).toBe('Loading…');
  });

  it('evicts older operator teasers after many account changes', async () => {
    for (let index = 0; index < 65; index += 1) {
      const view = render(<Probe moduleIds={['feedback']} viewerId={`owner-${index}`} />);
      await waitFor(() =>
        expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
      );
      view.unmount();
    }

    mocks.feedbackStats.mockReturnValue(new Promise(() => {}));
    const oldView = render(<Probe moduleIds={['feedback']} viewerId="owner-0" />);
    expect(screen.getByTestId('feedback').textContent).toBe('Loading…');
    oldView.unmount();

    render(<Probe moduleIds={['feedback']} viewerId="owner-64" />);
    expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total');
  });

  it('does not cache a failed teaser', async () => {
    mocks.feedbackStats.mockResolvedValueOnce(null);
    const first = render(<Probe moduleIds={['feedback']} />);
    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('Feedback unavailable'),
    );
    first.unmount();

    render(<Probe moduleIds={['feedback']} />);
    await waitFor(() =>
      expect(screen.getByTestId('feedback').textContent).toBe('3 open · 12 total'),
    );
    expect(mocks.feedbackStats).toHaveBeenCalledTimes(2);
  });

  // The ledger answers 50 rows by default; counting a page undercounted every
  // ledger past it. The card reads the server's filtered totals instead.
  it('counts gifts from the filtered totals, not from one page of rows', async () => {
    mocks.listComps.mockImplementation(async (params: { status?: string } = {}) => ({
      ok: true,
      status: 200,
      data: {
        comps: [{ status: params.status }],
        total: params.status === 'active' ? 140 : params.status === 'pending' ? 23 : 0,
        live: 163,
      },
    }));
    render(<Probe moduleIds={['comps']} allowGlobalMetrics />);

    await waitFor(() =>
      expect(screen.getByTestId('comps').textContent).toBe('140 active · 23 awaiting claim'),
    );
    expect(mocks.listComps).toHaveBeenCalledWith({ status: 'active', start: 0, end: 1 });
    expect(mocks.listComps).toHaveBeenCalledWith({ status: 'pending', start: 0, end: 1 });
  });
});
