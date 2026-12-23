/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { DASHBOARD_CHANNELS, DASHBOARD_PRESETS, DashboardWorkbench } from './DashboardWorkbench';
import { CustomerOpsPanel } from './CustomerOpsPanel';
import { formatMoney } from '@admin/lib/format';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { clearDashboardStatsCache } from './useDashboardStats';
import { fetchAdminMetrics, fetchAuditFeed, type AdminMetrics, type AuditRow } from './metricsApi';
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import { type SiteConfig } from '@linearbits/shared/api/usersApi';
import { fetchResourceCatalog } from '@admin/modules/data/resourceApi';

const fixtures = vi.hoisted(() => ({
  metrics: (): AdminMetrics => ({
    generatedAt: '2026-07-13T00:00:00Z',
    users: { total: 10, new7d: 1, prev7d: 1, admins: 1 },
    billing: { starter: 0, pro: 0, paid: 0 },
    ops: {
      revenue: {
        mrrCents: 0,
        payingActive: 0,
        trialing: 0,
        comped: 0,
        pastDue: 0,
        canceled30d: 0,
        trialEndingIn3d: 0,
        trialsSettled: 0,
        trialsConverted: 0,
        trialConversionRate: null,
      },
      refunds: { count30d: 0, amountCents30d: 0, countAll: 0, amountCentsAll: 0 },
      support: {
        open: 0,
        awaitingUs: 0,
        neverAnswered: 0,
        oldestWaitingDays: null,
        medianFirstReplyHours: null,
        new24h: 0,
        priorityWaiting: 0,
      },
      reliability: {
        clientErrors24h: 0,
        clientErrorUsers24h: 0,
        webhookUnprocessed: 0,
        webhookLagSeconds: null,
      },
    },
    wallet: {
      periodRef: 'month:2026-07',
      allowance: 1000,
      members: 63,
      walletsClaimed: 18,
      spenders: 2,
      low: 1,
      critical: 1,
      empty: 0,
      spentTokens: 940,
      spendP50: 470,
      spendP90: 900,
      spendMax: 900,
      convertedSpenders: 1,
      byAction: [
        { actionKey: 'code_run', count: 700, tokens: 700, profiles: 2 },
        { actionKey: 'problem_unlock', count: 240, tokens: 240, profiles: 2 },
      ],
    },
    walletAvailable: true,
    runQuota: {
      dayRef: '2026-10-15',
      limit: 10,
      members: 63,
      ranToday: 9,
      runsToday: 41,
      hitLimit: 3,
      ran7d: 20,
      converted7d: 2,
    },
    runQuotaAvailable: true,
    funnel: {
      windowDays: 30,
      signups: 41,
      activated: 18,
      hitLimit: 7,
      checkoutStarted: 5,
      purchased: 2,
      payingAtStart: 10,
      canceled: 1,
      churnRate: 0.1,
      cancelReasons: { too_expensive: 1 },
    },
    funnelAvailable: true,
    content: { courses: 3, problems: 40, items: 40 },
    pages: { total: 6, published: 4 },
    auditCount: 0,
    signups: [],
    signupsAvailable: true,
    health: {
      dbLatencyMs: 1,
      pollStaleMinutes: null,
      webhookLagSeconds: null,
      schemaVersion: '042_database_lifecycle',
      migration: {
        appliedVersion: '042_database_lifecycle',
        latestVersion: '042_database_lifecycle',
        appliedCount: 42,
        totalCount: 42,
        pendingCount: 0,
        driftedCount: 0,
        unverifiedCount: 0,
        checksumTracking: true,
        available: true,
      },
      seeds: { achievements: 9, contentCourses: 3, jobSources: 5 },
      seedStatus: {
        available: true,
        achievements: {
          status: 'applied',
          rowCount: 9,
          checksumCurrent: true,
          lastRunAt: '2026-07-13T00:00:00Z',
        },
        content: {
          status: 'skipped',
          rowCount: 3,
          checksumCurrent: true,
          lastRunAt: '2026-07-13T00:00:00Z',
        },
        jobtrace: {
          status: 'applied',
          rowCount: 5,
          checksumCurrent: true,
          lastRunAt: '2026-07-13T00:00:00Z',
        },
      },
    },
  }),
  audit: (): AuditRow[] => [
    {
      id: 1,
      actor_email: 'ada@example.com',
      actor_role: 'admin',
      action: 'update',
      resource: 'pages',
      record_id: 'p-1',
      summary: 'Updated a page',
      ip: null,
      created_at: '2026-07-13T00:00:00Z',
    },
    {
      id: 2,
      actor_email: 'ada@example.com',
      actor_role: 'admin',
      action: 'config_change',
      resource: 'site_config',
      record_id: 'global',
      summary: 'Flipped a flag',
      ip: null,
      created_at: '2026-07-13T00:00:00Z',
    },
  ],
  siteConfig: (): SiteConfig => ({
    featureFlags: { jobtrace: true, interview: true, learn: true },
    maintenance: { enabled: false },
    homeHeroPageSlug: 'help',
    hubDefaultTab: 'jobs',
  }),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  return {
    ...actual,
    AdminConsoleCanvas: ({
      title,
      renderPanel,
      channels,
      barExtra,
    }: {
      title: string;
      renderPanel: (kind: string) => React.ReactNode;
      channels: { kind: string; label: string }[];
      barExtra?: React.ReactNode;
    }) => (
      <div>
        <h1>{title}</h1>
        {barExtra}
        {channels.map((c) => (
          <section key={c.kind} data-testid={`panel-${c.kind}`}>
            <h2>{c.label}</h2>
            {renderPanel(c.kind)}
          </section>
        ))}
      </div>
    ),
  };
});

vi.mock('./metricsApi', async () => {
  const actual = await vi.importActual<typeof import('./metricsApi')>('./metricsApi');
  return {
    ...actual,
    fetchAdminMetrics: vi.fn(),
    fetchAuditFeed: vi.fn(),
    fetchAuditTotal: vi.fn(async () => ({ ok: true as const, total: 3 })),
  };
});

// Partial: the module also exports pure helpers the teasers call directly
// (`flagStoreHealth`), and a factory that replaced the whole module left them
// undefined — which turned the flags teaser into a silent error card.
vi.mock('@admin/modules/flags/featureFlagsApi', async () => {
  const actual = await vi.importActual<typeof import('@admin/modules/flags/featureFlagsApi')>(
    '@admin/modules/flags/featureFlagsApi',
  );
  return {
    ...actual,
    fetchAdminFeatureFlags: vi.fn(async () => ({
      ok: true as const,
      status: 200,
      data: { flags: [], etag: 'flags-test', storeAvailable: true, storeDegraded: false },
    })),
  };
});

vi.mock('@admin/modules/templates/templatesApi', () => ({
  fetchMailRegistry: vi.fn(async () => ({
    ok: true as const,
    status: 200,
    data: {
      templates: [{ id: 'password_reset' }],
      messages: [{ id: 'password_reset' }],
      delivery: { configured: true, provider: 'resend' },
    },
  })),
}));

vi.mock('@admin/modules/growth/growthApi', () => ({
  listPromoCodes: vi.fn(async () => ({ ok: true, status: 200, data: { items: [], total: 0 } })),
}));

vi.mock('./clientErrorsApi', () => ({
  fetchClientErrors: vi.fn(async () => ({ ok: true, rows: [], total: 0 })),
  fetchClientErrorDetail: vi.fn(async () => ({ ok: true, rows: [] })),
}));

vi.mock('@admin/modules/data/resourceApi', () => ({
  fetchResourceCatalog: vi.fn(async () => [{ name: 'pages', readOnly: false }]),
  listResource: vi.fn(async () => ({ rows: [], total: 0 })),
}));

// The deck teases every module, Admin Access included, so its API is stubbed
// alongside the others rather than reaching the network.
vi.mock('@admin/modules/comps/compsApi', () => ({
  listComps: vi.fn(async () => ({ ok: true, data: { comps: [] } })),
  COMP_DURATIONS: [],
}));

vi.mock('@admin/modules/community/communityApi', () => ({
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

vi.mock('@admin/modules/analytics/engagementApi', () => ({
  fetchEngagementReport: vi.fn(async () => ({
    ok: true,
    data: { overview: { activeUsers: 0 } },
  })),
}));

vi.mock('@admin/modules/access/accessApi', () => ({
  fetchAccessPolicy: vi.fn(async () => ({
    ok: true,
    data: { allowed_domains: ['linearbits.com'], modules: [], admins: [] },
  })),
}));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalogSummary: vi.fn(async () => ({ courses: 0, problems: 0 })),
}));
vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  getAdminSiteConfig: vi.fn(),
  listAdminUsers: vi.fn(async () => ({ rows: [], total: 0 })),
  listAdminPages: vi.fn(async () => []),
}));
vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  fetchAdminBillingCatalog: vi.fn(async () => ({ plans: [], offers: [] })),
}));
vi.mock('@linearbits/shared/feedback/adminFeedbackApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/feedback/adminFeedbackApi')>(
    '@linearbits/shared/feedback/adminFeedbackApi',
  )),
  fetchAdminFeedbackStats: vi.fn(async () => ({ open: 0, total: 0 })),
}));

let mockProfile: Profile | null = null;

/** Stands in for a dirty editor elsewhere in the console. */
function DirtyOwner() {
  useUnsavedChangesWarning(true);
  return null;
}

describe('DashboardWorkbench', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    vi.clearAllMocks();
    // Teaser labels outlive a mount by design; each test starts cold.
    clearDashboardStatsCache(runtime);
    // Defaults live here, not in the module factories: a per-test override with
    // `mockResolvedValue` outlives the test that set it.
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: true, data: fixtures.metrics() });
    vi.mocked(fetchAuditFeed).mockResolvedValue({ ok: true, data: fixtures.audit() });
    vi.mocked(getAdminSiteConfig).mockResolvedValue(fixtures.siteConfig());
    mockProfile = {
      id: 'u1',
      email: 'admin@linearbits.com',
      display_name: 'Ada',
      avatar_seed: 'ada',
      is_admin: true,
      admin_role: 'owner',
      is_anonymous: false,
      xp: 0,
      level: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
  });

  afterEach(() => cleanup());

  it('renders ops overview channels for a full admin', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    expect(screen.getByText('Operations overview')).toBeTruthy();
    // Per-module teasers live on Home; the overview does not repeat them.
    expect(screen.queryByTestId('panel-kpis')).toBeNull();
    // The module directory lives in the launcher and the sidebar; the deck no
    // longer repeats it, nor the three-button Quick actions panel.
    expect(screen.queryByTestId('panel-modules')).toBeNull();
    expect(screen.queryByTestId('panel-quick')).toBeNull();
    await waitFor(() => {
      expect(screen.getByText('Maintenance notice', { exact: true })).toBeTruthy();
      expect(screen.getByText('up to date')).toBeTruthy();
      expect(screen.getByText('2/2 current')).toBeTruthy();
    });
  });

  it('headlines the metrics panel with learner, revenue and content figures', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const metrics = within(screen.getByTestId('panel-metrics'));
    await waitFor(() => expect(metrics.getByText('Users')).toBeTruthy());
    // Each figure sits in its own metric card, label and value together.
    const users = metrics.getByText('Users').closest('.admin-stat-card');
    expect(users?.textContent).toContain('10');
    expect(users?.textContent).toContain('+1 this week');
    expect(users?.getAttribute('href')).toBe('/admin/users');
    expect(metrics.getByText('10')).toBeTruthy();
    expect(metrics.getByText('+1 this week')).toBeTruthy();
    expect(metrics.getByRole('button', { name: 'About Users' })).toBeTruthy();
    expect(metrics.getByText('Active problems')).toBeTruthy();
    expect(metrics.getByText('40')).toBeTruthy();
    expect(metrics.getByText('3 active courses')).toBeTruthy();
    expect(metrics.getByText('6')).toBeTruthy();
    expect(metrics.getByText('4 published')).toBeTruthy();
  });

  // Learning used to fetch `/api/admin/metrics` for itself, so every mount made
  // the same request twice and the panel sat outside the 30s refresh.
  it('feeds the learning panel from the workbench copy of the metrics', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const learning = within(screen.getByTestId('panel-learning'));
    await waitFor(() => expect(learning.getByText('Active problems')).toBeTruthy());
    expect(learning.getByText('Active courses')).toBeTruthy();
    expect(learning.getByText('Active items')).toBeTruthy();
    // The workbench and the module teasers share the one in-flight request.
    expect(vi.mocked(fetchAdminMetrics)).toHaveBeenCalledTimes(1);
  });

  // The teasers read site config and the table catalog too; mounting the deck
  // used to send both requests twice.
  it('shares the mount reads the module teasers also make', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: /^live · / });
    await waitFor(() => expect(vi.mocked(fetchResourceCatalog)).toHaveBeenCalled());
    expect(vi.mocked(getAdminSiteConfig)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetchResourceCatalog)).toHaveBeenCalledTimes(1);
  });

  it('stamps the metrics chip with their age and refetches when clicked', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const chip = await screen.findByRole('button', { name: /^live · / });

    const before = vi.mocked(fetchAdminMetrics).mock.calls.length;
    fireEvent.click(chip);
    await waitFor(() => expect(vi.mocked(fetchAdminMetrics).mock.calls.length).toBe(before + 1));
  });

  it('shows a spinner and blocks the chip while a refresh is in flight', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const chip = await screen.findByRole('button', { name: /^live · / });

    vi.mocked(fetchAuditFeed).mockReturnValue(new Promise(() => {}));
    fireEvent.click(chip);

    const refreshing = await screen.findByRole('button', { name: 'refreshing' });
    expect(refreshing.hasAttribute('disabled')).toBe(true);
    expect(refreshing.querySelector('.lucide-loader-circle')).toBeTruthy();
  });

  // The maintenance notice is flipped from /config in this same console, so a chip
  // wired to a mount-only fetch could read "off" for hours.
  it('re-reads the site config on every deck refresh', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('off')).toBeTruthy());

    vi.mocked(getAdminSiteConfig).mockResolvedValue({
      ...fixtures.siteConfig(),
      maintenance: { enabled: true },
    });
    fireEvent.click(await screen.findByRole('button', { name: /^live · / }));

    await waitFor(() => expect(health.getByText('ON')).toBeTruthy());
    // Maintenance and drift are the two rows that need someone now; they used to
    // render in the same neutral chrome as "off" and "up to date".
    expect(health.getByText('ON').className).toContain('text-bad');
  });

  // The config read rides the 30s refresh, so once it has succeeded a later
  // failure left the chips describing a site that may already have changed —
  // while the deck advertised itself as live.
  it('says the health state is stale when a later config read fails', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('off')).toBeTruthy());

    vi.mocked(getAdminSiteConfig).mockResolvedValue(null);
    fireEvent.click(await screen.findByRole('button', { name: /^live · / }));

    await waitFor(() =>
      expect(health.getByText(/showing the previous health state/i)).toBeTruthy(),
    );
    expect(health.getByText('off')).toBeTruthy();
    expect(await screen.findByRole('button', { name: /^degraded/ })).toBeTruthy();
  });

  // The overview is the surface an operator opens to judge whether the platform
  // is healthy; a dead endpoint used to read like a healthy zero.
  it('paints a failed metrics read as an alert, not an empty state', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: false, error: 'Request failed (500)' });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const alert = await within(screen.getByTestId('panel-metrics')).findByRole('alert');
    expect(alert.textContent).toContain('Metrics unavailable: Request failed (500)');
    expect(alert.className).toContain('text-bad');
  });

  it('recovers the refresh control from a rejected deck request and marks retained data stale', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const metrics = within(screen.getByTestId('panel-metrics'));
    await waitFor(() => expect(metrics.getByText('Users')).toBeTruthy());

    vi.mocked(fetchAdminMetrics).mockRejectedValue(new Error('metrics network offline'));
    fireEvent.click(await screen.findByRole('button', { name: /^live · / }));

    await waitFor(() =>
      expect(metrics.getByRole('status').textContent).toContain('showing the previous metrics'),
    );
    const degraded = await screen.findByRole('button', { name: /^degraded/ });
    expect((degraded as HTMLButtonElement).disabled).toBe(false);
    expect(metrics.getByText('10')).toBeTruthy();
  });

  // The poll shares `load`, so the console's only manual refresh greyed itself
  // out every 30s with no operator action — and lost its age label with it.
  it('leaves the refresh chip usable while the background poll runs', async () => {
    // The interval has to be installed under the fake clock to be advanced.
    vi.useFakeTimers();
    try {
      render(
        <MemoryRouter>
          <DashboardWorkbench />
        </MemoryRouter>,
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByRole('button', { name: /^live · / })).toBeTruthy();
      const before = vi.mocked(fetchAdminMetrics).mock.calls.length;

      // Held open so the chip is judged mid-poll rather than after it settles.
      vi.mocked(fetchAuditFeed).mockReturnValue(new Promise(() => {}));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });

      expect(vi.mocked(fetchAdminMetrics).mock.calls.length).toBe(before + 1);
      const chip = screen.getByRole('button', { name: /^live · / });
      expect(chip.hasAttribute('disabled')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('flags schema drift in an alarming tone', async () => {
    const metrics = fixtures.metrics();
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: {
        ...metrics,
        health: {
          ...metrics.health,
          migration: { ...metrics.health.migration!, driftedCount: 3 },
        },
      },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('3 drifted')).toBeTruthy());
    expect(health.getByText('3 drifted').className).toContain('text-bad');
  });

  // `health.seeds.jobSources` belongs to the Jobs product, and counting it made
  // an empty content seed read as present.
  it('counts only the learn seeds when the seed-status table is unavailable', async () => {
    const metrics = fixtures.metrics();
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: {
        ...metrics,
        health: {
          ...metrics.health,
          seeds: { achievements: 9, contentCourses: 0, jobSources: 5 },
          seedStatus: { ...metrics.health.seedStatus!, available: false },
        },
      },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('1/2 ready')).toBeTruthy());
  });

  it('offers a retry when the site config cannot be loaded, and blames the load', async () => {
    vi.mocked(getAdminSiteConfig).mockResolvedValue(null);
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText(/Site config could not be loaded/)).toBeTruthy());
    // `/overview` only admits full admins, so the old "not available for your
    // role" named a cause that cannot happen here.
    expect(health.queryByText(/your role/)).toBeNull();

    vi.mocked(getAdminSiteConfig).mockResolvedValue(fixtures.siteConfig());
    fireEvent.click(health.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(health.getByText('off')).toBeTruthy());
  });

  // The config and the metrics are separate reads; a dead Site Config used to
  // blank the whole panel, hiding schema drift behind its error.
  it('keeps the database and migration chips when only the site config fails', async () => {
    vi.mocked(getAdminSiteConfig).mockResolvedValue(null);
    const metrics = fixtures.metrics();
    metrics.health.migration!.driftedCount = 2;
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: true, data: metrics });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('2 drifted')).toBeTruthy());
    expect(health.getByRole('alert').textContent).toContain('Site config could not be loaded');
    expect(health.getByText('1ms')).toBeTruthy();
    expect(health.queryByText('Maintenance notice')).toBeNull();
  });

  // The probe's own failure time used to render as a healthy latency.
  it('reports an unreachable database instead of the time the probe took to fail', async () => {
    const metrics = fixtures.metrics();
    metrics.health.dbLatencyMs = null;
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: true, data: metrics });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('unreachable')).toBeTruthy());
    expect(health.getByText('unreachable').className).toContain('text-bad');
  });

  // The metrics read often lands before the config read; the panel used to
  // flash "could not be loaded" with a Retry for a request still in flight.
  it('does not report an in-flight site config read as failed', async () => {
    // Settled before the test ends: the read is shared in flight across mounts.
    let settle: (config: ReturnType<typeof fixtures.siteConfig>) => void = () => undefined;
    vi.mocked(getAdminSiteConfig).mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('1ms')).toBeTruthy());
    expect(health.queryByRole('alert')).toBeNull();
    expect(health.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(health.getByText('Maintenance notice')).toBeTruthy();

    settle(fixtures.siteConfig());
    await waitFor(() => expect(health.getByText('off')).toBeTruthy());
  });

  // A whole metrics read fails exactly when the database is down and the
  // cached counts expire; the DB chip kept its last healthy latency, unmarked.
  it('stops vouching for the database when a later metrics read fails', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() => expect(health.getByText('1ms')).toBeTruthy());

    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: false, error: 'Request failed (503)' });
    fireEvent.click(await screen.findByRole('button', { name: /^live · / }));

    await waitFor(() => expect(health.getByText('unknown')).toBeTruthy());
    expect(health.queryByText('1ms')).toBeNull();
    expect(health.getByText('unknown').className).toContain('text-warn');
    expect(health.getByRole('status').textContent).toContain('Last metrics refresh failed');
    // The schema reading is kept, under the notice, rather than blanked.
    expect(health.getByText('up to date')).toBeTruthy();
  });

  it('says so when the metrics read fails before any health state arrived', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: false, error: 'Request failed (503)' });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() =>
      expect(health.getByRole('alert').textContent).toContain(
        'Database and schema status unavailable: Request failed (503)',
      ),
    );
    expect(health.getByText('off')).toBeTruthy();
  });

  // Every other metrics panel said when it was showing a previous poll; the
  // customer-ops tiles kept "0 need a reply" looking current.
  it('marks retained customer-ops figures stale after a failed poll', () => {
    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={fixtures.metrics()} error="Request failed (503)" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status').textContent).toContain('showing the previous figures');
    expect(screen.getByText('Needs a reply')).toBeTruthy();
  });

  it('says the refund ledger is unavailable rather than showing $0 refunded', () => {
    const metrics = fixtures.metrics();
    metrics.ops!.refunds = { ...metrics.ops!.refunds, available: false };
    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );

    const tile = screen.getByText('Refund ledger unavailable').closest('.admin-kpi-tile');
    expect(tile?.textContent).toContain('—');
    expect(tile?.textContent).not.toContain('$0');
  });

  it('says how many refunds each USD-only total leaves out', () => {
    const metrics = fixtures.metrics();
    metrics.ops!.refunds = {
      count30d: 3,
      amountCents30d: 1500,
      countAll: 9,
      amountCentsAll: 4500,
      nonUsdCount30d: 1,
      nonUsdCountAll: 4,
    };
    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );

    const tile = screen.getByText('Refunded 30d').closest('.admin-kpi-tile');
    expect(tile?.textContent).toContain(
      `3 refunds (1 non-USD not summed) · ${formatMoney(4500)} all time (4 non-USD not summed)`,
    );
  });

  it('renders the margin card from declared costs and withholds it until they are declared', () => {
    const metrics = fixtures.metrics();
    metrics.ops!.revenue = { ...metrics.ops!.revenue, mrrCents: 17000, payingActive: 10 };
    metrics.costs = {
      available: true,
      mrrCents: 17000,
      fixedCents: 3400,
      fixed: { railwayCents: 2000, linodeCents: 1200, domainsCents: 150, otherCents: 50 },
      variableCents: 1364,
      variable: { openaiCents: 321, mailCents: 250, stripeFeeCents: 793 },
      marginCents: 12236,
      inputs: {
        sendsMtd: 2500,
        resendCentsPerThousand: 100,
        stripeFeeBps: 290,
        stripeFeeFixedCents: 30,
        payingActive: 10,
      },
      usageAvailable: true,
    };
    const { unmount } = render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );
    const margin = screen.getByText('Margin / month').closest('.admin-kpi-tile');
    expect(margin?.textContent).toContain(formatMoney(12236));
    expect(margin?.textContent).toContain(`${formatMoney(17000)} MRR`);
    expect(screen.getByText('Variable costs').closest('.admin-kpi-tile')?.textContent).toContain(
      `AI ${formatMoney(321)}`,
    );
    unmount();

    metrics.costs = {
      ...metrics.costs,
      available: false,
      marginCents: 0,
      missing: ['RAILWAY_MONTHLY_CENTS'],
    };
    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );
    const withheld = screen.getByText('Margin / month').closest('.admin-kpi-tile');
    expect(withheld?.textContent).toContain('—');
    expect(withheld?.textContent).toContain('RAILWAY_MONTHLY_CENTS');
    expect(withheld?.textContent).not.toContain('$0.00');
  });

  // Money belongs to the customer-ops panel, which prices from the live plan
  // catalog; this one hardcoded $2/$5 and counted trialing accounts as paid.
  it('reports paying accounts from customer ops instead of plan access as revenue', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const metrics = within(screen.getByTestId('panel-metrics'));
    await waitFor(() => expect(metrics.getByText('Paying accounts')).toBeTruthy());
    expect(metrics.getByText('0 trialing · 0 comped')).toBeTruthy();
    expect(metrics.queryByText('MRR')).toBeNull();
  });
  // Members → ran today → hit the limit → ran this week → paid. Every share is
  // against its own base, so an operator can see where the allowance stops
  // mattering.
  it('reads the daily run allowance as a funnel', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const funnel = within(await screen.findByTestId('run-quota-funnel'));
    expect(funnel.getByText('Daily runs · 2026-10-15')).toBeTruthy();
    expect(funnel.getByText('Free allowance 10 a day')).toBeTruthy();
    expect(funnel.getByText('of 63 members · 14% · 41 runs')).toBeTruthy();
    expect(funnel.getByText("of today's runners · 33%")).toBeTruthy();
    expect(funnel.getByText('of 63 members · 32%')).toBeTruthy();
    expect(funnel.getByText("of this week's runners · 10%")).toBeTruthy();
  });

  it('reads the paid funnel against the previous step, with churn beside it', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const funnel = within(await screen.findByTestId('paid-funnel'));
    expect(funnel.getByText('Paid funnel · 30d')).toBeTruthy();
    expect(funnel.getByText('of signups · 44%')).toBeTruthy();
    expect(funnel.getByText('of activated · 39%')).toBeTruthy();
    expect(funnel.getByText('of checkouts · 40%')).toBeTruthy();
    expect(funnel.getByText(/Churn 10% · 1 of 10 paying at window start/)).toBeTruthy();
    expect(funnel.getByRole('list', { name: 'Cancel reasons' }).textContent).toContain(
      'too_expensive 1',
    );
  });

  it('says the paid funnel is missing rather than drawing zeros', async () => {
    const metricsWithoutFunnel = fixtures.metrics();
    delete metricsWithoutFunnel.funnel;
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: { ...metricsWithoutFunnel, funnelAvailable: false },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const metrics = within(screen.getByTestId('panel-metrics'));
    await waitFor(() => expect(metrics.getByText('Paid funnel metrics unavailable.')).toBeTruthy());
    expect(screen.queryByTestId('paid-funnel')).toBeNull();
  });

  it('says the daily-run block is missing rather than drawing zeros', async () => {
    const metricsWithoutQuota = fixtures.metrics();
    delete metricsWithoutQuota.runQuota;
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: { ...metricsWithoutQuota, runQuotaAvailable: false },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const metrics = within(screen.getByTestId('panel-metrics'));
    await waitFor(() => expect(metrics.getByText('Daily run metrics unavailable.')).toBeTruthy());
    expect(screen.queryByTestId('run-quota-funnel')).toBeNull();
  });

  it('marks only customer ops unavailable when that aggregate fails', () => {
    const metricsWithoutOps = fixtures.metrics();
    delete metricsWithoutOps.ops;
    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={{ ...metricsWithoutOps, opsAvailable: false }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Customer ops metrics unavailable');
  });

  // An empty series means the query failed; a blank labelled box read as "no
  // signups", which is the opposite.
  it('shows when the signup trend could not be read', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: { ...fixtures.metrics(), signupsAvailable: false },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getAllByText('Signup trend unavailable')).toHaveLength(2));
  });

  it('gives signup sparklines a readable data summary', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: {
        ...fixtures.metrics(),
        signups: [
          { date: '2026-07-12', count: 2 },
          { date: '2026-07-13', count: 5 },
        ],
      },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getAllByRole('img', { name: 'Daily signup counts: 2, 5' })).toHaveLength(2),
    );
    const chart = screen.getAllByRole('slider', { name: 'Daily signup counts by date' })[0]!;
    expect(chart.getAttribute('aria-valuetext')).toBe('2026-07-13, 5');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(chart.getAttribute('aria-valuetext')).toBe('2026-07-12, 2');
    expect(screen.getByText('2026-07-12 · 2')).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'End' });
    expect(chart.getAttribute('aria-valuenow')).toBe('2');
    fireEvent.blur(chart);
    expect(screen.queryByText('2026-07-13 · 5')).toBeNull();
    chart.getBoundingClientRect = () => new DOMRect(20, 0, 180, 40);
    fireEvent.pointerDown(chart, { clientX: 20, pointerType: 'touch' });
    fireEvent.focus(chart);
    expect(chart.getAttribute('aria-valuenow')).toBe('1');
    fireEvent.pointerMove(chart, { clientX: 210, pointerType: 'mouse' });
    expect(chart.getAttribute('aria-valuenow')).toBe('2');
  });

  it('keeps the activity feed after a failed poll and says the refresh failed', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    const activity = within(screen.getByTestId('panel-activity'));
    await waitFor(() => expect(activity.getByText('Updated a page')).toBeTruthy());

    vi.mocked(fetchAuditFeed).mockResolvedValue({ ok: false, error: 'network error' });
    fireEvent.click(await screen.findByRole('button', { name: /^live · / }));

    await waitFor(() => expect(activity.getByText(/Last refresh failed/)).toBeTruthy());
    expect(activity.getByText('Updated a page')).toBeTruthy();
  });

  it('renders publish as the correctly inflected activity verb', async () => {
    vi.mocked(fetchAuditFeed).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 3,
          actor_email: 'ada@example.com',
          actor_role: 'admin',
          action: 'publish',
          resource: 'pages',
          record_id: 'p-2',
          summary: 'Published a page',
          ip: null,
          created_at: '2026-07-13T00:00:00Z',
        },
      ],
    });

    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const activity = within(screen.getByTestId('panel-activity'));
    await waitFor(() => expect(activity.getByText('Published')).toBeTruthy());
    expect(activity.queryByText('Publishd')).toBeNull();
  });

  it('links audit rows to browsable tables and leaves audited-only resources plain', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const activity = within(screen.getByTestId('panel-activity'));
    await waitFor(() =>
      expect(activity.getByRole('link', { name: 'pages#p-1' }).getAttribute('href')).toBe(
        '/admin/data?resource=pages&open=p-1',
      ),
    );
    expect(activity.getByText(/site_config#global/)).toBeTruthy();
    expect(activity.queryByRole('link', { name: /site_config/ })).toBeNull();
    expect(
      activity.getByRole('link', { name: 'View all operation history' }).getAttribute('href'),
    ).toBe('/admin/audit');
  });

  it('opens an activity row in the details sidebar with links to the record and the log', async () => {
    render(
      <MemoryRouter>
        <AdminDetailHost resetKey="t">
          <DashboardWorkbench />
        </AdminDetailHost>
      </MemoryRouter>,
    );

    const activity = within(screen.getByTestId('panel-activity'));
    fireEvent.click(await activity.findByRole('button', { name: /Updated a page/ }));

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'Updated a page' })).toBeTruthy();
    expect(within(sidebar).getByText('pages#p-1')).toBeTruthy();
    expect(
      within(sidebar)
        .getByRole('link', { name: /Open in Audit log/ })
        .getAttribute('href'),
    ).toBe('/admin/audit?open=1');
    expect(
      within(sidebar)
        .getByRole('link', { name: /Open record/ })
        .getAttribute('href'),
    ).toBe('/admin/data?resource=pages&open=p-1');
    expect(
      activity.getByRole('button', { name: /Updated a page/ }).getAttribute('aria-current'),
    ).toBe('true');

    // J walks to the next entry, which has no browsable record.
    fireEvent.keyDown(window, { key: 'j' });
    expect(within(sidebar).getByRole('heading', { name: 'Flipped a flag' })).toBeTruthy();
    expect(within(sidebar).queryByRole('link', { name: /Open record/ })).toBeNull();
  });

  it('draws the health checks as one gauge beside the chips', async () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() =>
      expect(health.getByRole('img', { name: 'Health: All 5 checks healthy' })).toBeTruthy(),
    );
    expect(health.getByText('5/5')).toBeTruthy();
  });

  it('names the checks that need a look on the gauge', async () => {
    vi.mocked(getAdminSiteConfig).mockResolvedValue({
      ...fixtures.siteConfig(),
      maintenance: { enabled: true },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const health = within(screen.getByTestId('panel-health'));
    await waitFor(() =>
      expect(
        health.getByRole('img', {
          name: 'Health: 4 of 5 checks healthy; needs a look: Maintenance',
        }),
      ).toBeTruthy(),
    );
    expect(health.getByText('Look at Maintenance')).toBeTruthy();
  });

  it('shows retention from the acquisition block the API returns', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: {
        ...fixtures.metrics(),
        acquisition: {
          windowDays: 90,
          activated: 12,
          activityDays: { one: 5, two: 3, threeToFive: 2, sixToTen: 1, elevenPlus: 1 },
          d1: { eligible: 10, retained: 4, rate: 0.4 },
          d7: { eligible: 8, retained: 2, rate: 0.25 },
          d30: { eligible: 0, retained: 0, rate: 0 },
          freeToPro: { eligible: 11, converted: 1, rate: 1 / 11 },
          paidD30: { eligible: 2, retained: 1, rate: 0.5 },
        },
        acquisitionAvailable: true,
      },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const retention = within(await screen.findByTestId('retention'));
    expect(retention.getByText('Retention · activated in 90d')).toBeTruthy();
    expect(retention.getByText('12 activated')).toBeTruthy();
    expect(retention.getByText('of 10 back on day 1')).toBeTruthy();
    expect(retention.getByRole('img', { name: 'Day 1 retention: 40%' })).toBeTruthy();
    // A cohort too young to measure reads as missing, not as 0%.
    expect(retention.getByText('Day 30').closest('.admin-stat-card')?.textContent).toContain('—');
    expect(retention.getByText('of 11 activated while free')).toBeTruthy();
    expect(retention.getByRole('img', { name: /Active days · 90d: 5, 3, 2, 1, 1/ })).toBeTruthy();
  });

  it('says retention is unavailable rather than drawing zeros', async () => {
    vi.mocked(fetchAdminMetrics).mockResolvedValue({
      ok: true,
      data: { ...fixtures.metrics(), acquisition: null, acquisitionAvailable: false },
    });
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    const learning = within(screen.getByTestId('panel-learning'));
    await waitFor(() => expect(learning.getByText('Retention metrics unavailable.')).toBeTruthy());
    expect(screen.queryByTestId('retention')).toBeNull();
  });

  it('routes every deck handoff through the unsaved-changes guard', async () => {
    // Audit rows leave the module an operator may be editing, and
    // `beforeunload` never fires on an in-app navigation.
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <DirtyOwner />
          <DashboardWorkbench />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );

    const dialogName = /unsaved changes/i;
    const activity = within(screen.getByTestId('panel-activity'));
    fireEvent.click(await activity.findByRole('link', { name: 'pages#p-1' }));
    expect(screen.getByRole('dialog', { name: dialogName })).toBeTruthy();
  });

  it('drops the job-hub channels entirely', () => {
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('panel-hub')).toBeNull();
    expect(screen.queryByTestId('panel-autoapply')).toBeNull();
  });

  it('keeps no module-directory channel or preset', () => {
    const kinds = DASHBOARD_CHANNELS.map((channel) => channel.kind);
    expect(kinds).not.toContain('modules');
    expect(kinds).not.toContain('quick');
    expect(DASHBOARD_PRESETS.map((preset) => preset.label)).not.toContain('Modules');
    for (const preset of DASHBOARD_PRESETS) {
      for (const column of preset.columns) {
        for (const kind of column.kinds) expect(kinds).toContain(kind);
      }
    }
  });

  it('gives support no audit-log handoff without the Database grant', () => {
    mockProfile = {
      ...mockProfile!,
      id: 'support',
      email: 'support@example.com',
      display_name: 'Support',
      is_admin: false,
      admin_role: 'support',
    };
    render(
      <MemoryRouter>
        <DashboardWorkbench />
      </MemoryRouter>,
    );

    // No Database grant, so no Audit log module to send "view all" to.
    expect(screen.queryByRole('link', { name: 'View all operation history' })).toBeNull();
  });

  it('sends the support alarms to the queue they count and leaves the rest plain', () => {
    const metrics = {
      ops: {
        revenue: {
          mrrCents: 0,
          payingActive: 0,
          trialing: 0,
          comped: 0,
          pastDue: 2,
          canceled30d: 1,
          trialEndingIn3d: 0,
          trialsSettled: 0,
          trialsConverted: 0,
          trialConversionRate: null,
        },
        refunds: { count30d: 0, amountCents30d: 0, countAll: 0, amountCentsAll: 0 },
        support: {
          open: 3,
          awaitingUs: 2,
          neverAnswered: 1,
          oldestWaitingDays: 4,
          medianFirstReplyHours: 3,
          new24h: 1,
          priorityWaiting: 1,
        },
        reliability: {
          clientErrors24h: 0,
          clientErrorUsers24h: 0,
          webhookUnprocessed: 0,
          webhookLagSeconds: null,
        },
      },
    } as AdminMetrics;

    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );

    // The alarm was colour plus an aria-hidden icon, so a screen reader heard a
    // calm tile and an alarming one identically.
    expect(screen.getByRole('link', { name: /^Needs attention: Needs a reply/ })).toBeTruthy();
    expect(screen.getByText('Trialing').textContent).toBe('Trialing');

    // FeedbackWorkbench seeds its filters from ?unresolved= and ?awaiting= on
    // mount, so these land on the exact awaiting-us list the numbers counted —
    // ?unresolved=1 alone is a strictly larger queue.
    expect(screen.getByRole('link', { name: /Needs a reply/ }).getAttribute('href')).toBe(
      '/admin/feedback?unresolved=1&awaiting=1',
    );
    expect(screen.getByRole('link', { name: /Longest wait/ }).getAttribute('href')).toBe(
      '/admin/feedback?unresolved=1&awaiting=1',
    );
    // Priority waiting counts high *and* urgent; the filter takes one priority,
    // so it stays plain rather than linking to a list missing every urgent one.
    expect(screen.queryByRole('link', { name: /Priority waiting/ })).toBeNull();
    // No status filter reproduces a rolling 30-day window, so these stay plain.
    expect(screen.queryByRole('link', { name: /Payments failing/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Canceled 30d/ })).toBeNull();
  });
  // The backlog count and the lag come from independent queries, so a worker
  // that never started rendered "12" in alarm red above the words "no events yet".
  it('does not deny the backlog it is reporting', () => {
    const metrics = {
      ops: {
        revenue: {
          mrrCents: 0,
          payingActive: 0,
          trialing: 0,
          comped: 0,
          pastDue: 0,
          canceled30d: 0,
          trialEndingIn3d: 0,
          trialsSettled: 0,
          trialsConverted: 0,
          trialConversionRate: null,
        },
        refunds: { count30d: 0, amountCents30d: 0, countAll: 0, amountCentsAll: 0 },
        support: {
          open: 0,
          awaitingUs: 0,
          neverAnswered: 0,
          oldestWaitingDays: null,
          medianFirstReplyHours: null,
          new24h: 0,
          priorityWaiting: 0,
        },
        reliability: {
          clientErrors24h: 0,
          clientErrorUsers24h: 0,
          webhookUnprocessed: 12,
          webhookLagSeconds: null,
        },
      },
    } as AdminMetrics;

    render(
      <MemoryRouter>
        <CustomerOpsPanel metrics={metrics} />
      </MemoryRouter>,
    );

    expect(screen.getByText('nothing has ever been processed')).toBeTruthy();
    expect(screen.queryByText('no events yet')).toBeNull();
  });
});

it('explains every overview layout behind the view tabs', () => {
  for (const preset of DASHBOARD_PRESETS) {
    expect(preset.info?.summary, preset.id).toBeTruthy();
    expect(preset.info?.points?.length, preset.id).toBeGreaterThan(0);
  }
});

it('places every dashboard channel in at least one selectable layout', () => {
  const placedKinds = new Set(
    DASHBOARD_PRESETS.flatMap((preset) => preset.columns.flatMap((column) => column.kinds)),
  );
  expect(DASHBOARD_CHANNELS.every((channel) => placedKinds.has(channel.kind))).toBe(true);
});
