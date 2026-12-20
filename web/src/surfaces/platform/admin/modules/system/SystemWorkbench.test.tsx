/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { SystemWorkbench, systemTabFromParam } from './SystemWorkbench';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const jobs = {
  generatedAt: '2026-10-21T12:00:00Z',
  migrations: {
    available: true,
    appliedVersion: '306_pro_problem_library_split',
    latestVersion: '306_pro_problem_library_split',
    appliedCount: 306,
    totalCount: 306,
    pendingCount: 0,
    driftedCount: 0,
    upToDate: true,
  },
  seeds: [
    {
      name: 'content',
      status: 'applied',
      row_count: 381,
      checksum_current: true,
      last_run_at: null,
    },
  ],
  problemStats: { available: true, watermark: null, refreshed_at: '2026-10-21T11:55:00Z' },
  platformReports: { available: false, runs: null, deliveries: null },
  mailOutbox: {
    available: true,
    pending: 3,
    retrying: 1,
    dead_lettered_7d: 2,
    delivered_24h: 40,
    oldest_pending_at: '2026-10-21T11:00:00Z',
    last_error: 'resend status 429',
  },
  calendlyOutbox: { available: false },
};

const OWNER_ID = '3f2a9b1c-6d4e-4f8a-9c1d-7b2e5a6f8d90';

const alerts = {
  rows: [
    {
      key: 'stripe_backlog',
      last_fired_at: '2026-10-21T10:00:00Z',
      last_message: 'Stripe webhooks backing up',
      fire_count: 4,
      updated_at: '2026-10-21T10:00:00Z',
    },
    {
      key: 'probe_failed',
      last_fired_at: '2026-10-20T10:00:00Z',
      last_message: 'Public probe failed',
      fire_count: 1,
      updated_at: '2026-10-20T10:00:00Z',
      acknowledged_at: '2026-10-20T11:00:00Z',
      acknowledged_by: OWNER_ID,
    },
  ],
  total: 2,
  available: true,
  acknowledgements: true,
};
// Swapped per test so a refetch can answer differently from the first load.
let alertsNow: typeof alerts = alerts;

const mail = {
  rows: [
    {
      id: 11,
      event: 'review_digest',
      workspace: 'candidate',
      cadence: 'daily',
      to: 'ada@example.com',
      subject: 'Your reviews for today',
      status: 'failed',
      attempts: 5,
      last_error: 'mailbox unavailable',
      created_at: '2026-10-21T09:00:00Z',
      scheduled_for: '2026-10-21T09:00:00Z',
      next_attempt_at: null,
      delivered_at: null,
      dead_lettered_at: '2026-10-21T10:00:00Z',
      suppressed_at: null,
    },
  ],
  total: 1,
  available: true,
  summary: { statuses: { failed: 1 }, sendsByDay: [], lifecycle: {}, kinds: ['review_digest'] },
};

function respond(path: string, init?: { method?: string }) {
  const ok = (data: unknown) => Promise.resolve({ ok: true as const, status: 200, data });
  if (init?.method === 'POST' && path.endsWith('/acknowledge')) {
    const key = decodeURIComponent(path.split('/').at(-2) ?? '');
    const row = alertsNow.rows.find((r) => r.key === key) ?? alertsNow.rows[0]!;
    return ok({
      row: { ...row, acknowledged_at: '2026-10-21T12:00:00Z', acknowledged_by: OWNER_ID },
    });
  }
  if (path.startsWith('/api/admin/system/alerts') && path.includes('unacknowledged=1')) {
    return ok({ ...alertsNow, rows: alertsNow.rows.slice(0, 1), total: 1 });
  }
  if (path.startsWith('/api/admin/system/jobs')) return ok(jobs);
  if (path.startsWith('/api/admin/system/alerts')) return ok(alertsNow);
  if (path.startsWith('/api/admin/system/mail')) return ok(mail);
  if (path.startsWith('/api/admin/system/webhooks'))
    return ok({ rows: null, total: 0, available: false, provider: 'resend', summary: {} });
  if (path.startsWith('/api/admin/system/ai-spend'))
    return ok({ rows: null, total: 0, available: true, days: 30, summary: null });
  return Promise.resolve({ ok: false as const, status: 404, error: 'not found' });
}

let lastSearch = '';
function LocationProbe() {
  lastSearch = useLocation().search;
  return null;
}

function renderAt(search = '', { detailHost = false } = {}) {
  const workbench = detailHost ? (
    <AdminDetailHost resetKey="t">
      <SystemWorkbench />
    </AdminDetailHost>
  ) : (
    <SystemWorkbench />
  );
  return render(
    <MemoryRouter initialEntries={[`/system${search}`]}>
      <ToastProvider>{workbench}</ToastProvider>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('SystemWorkbench', () => {
  beforeEach(() => {
    alertsNow = alerts;
    vi.mocked(platformAuthRequest).mockReset();
    vi.mocked(platformAuthRequest).mockImplementation(((path: string, init?: { method?: string }) =>
      respond(path, init)) as typeof platformAuthRequest);
    downloadCsvMock.mockReset();
    recordExportMock.mockReset();
    recordExportMock.mockResolvedValue(undefined);
  });
  afterEach(() => cleanup());

  it('links to the ERP Health tab inside the console instead of leaving it', () => {
    renderAt();
    expect(screen.getByRole('link', { name: 'ERP health' }).getAttribute('href')).toBe(
      '/admin/erp?tab=health',
    );
  });

  it('maps unknown tab params to the overview', () => {
    expect(systemTabFromParam(null)).toBe('overview');
    expect(systemTabFromParam('mail')).toBe('mail');
    expect(systemTabFromParam('../etc')).toBe('overview');
  });

  it('renders the overview tiles and recent alerts from the jobs snapshot', async () => {
    renderAt();
    expect(await screen.findByText('Up to date')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'System' })).toBeTruthy();
    expect(screen.getByText('4 open')).toBeTruthy();
    expect(screen.getByText(/resend status 429/)).toBeTruthy();
    expect(await screen.findByText('stripe_backlog')).toBeTruthy();
    expect(screen.getByText('Platform reports are not recorded here.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('says recent alerts are loading while the jobs snapshot is already shown', async () => {
    let releaseAlerts: () => void = () => undefined;
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) =>
      path.startsWith('/api/admin/system/alerts')
        ? new Promise<unknown>((resolve) => {
            releaseAlerts = () => resolve(respond(path, init));
          })
        : respond(path, init)) as typeof platformAuthRequest);
    renderAt();
    expect(await screen.findByText('Up to date')).toBeTruthy();
    expect(screen.getByText('Loading alerts…')).toBeTruthy();
    releaseAlerts();
    expect(await screen.findByText('stripe_backlog')).toBeTruthy();
    expect(screen.queryByText('Loading alerts…')).toBeNull();
  });

  it('opens a recent alert in the details sidebar and acknowledges it there', async () => {
    renderAt('', { detailHost: true });
    const alertsList = await screen.findByRole('list', { name: 'Recent alerts' });
    fireEvent.click(within(alertsList).getByRole('button', { name: /stripe_backlog/ }));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'stripe_backlog' })).toBeTruthy();
    expect(within(sidebar).getByText('Stripe webhooks backing up')).toBeTruthy();
    expect(within(sidebar).getByText('Not yet')).toBeTruthy();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Acknowledge' }));
    await waitFor(() =>
      expect(vi.mocked(platformAuthRequest)).toHaveBeenCalledWith(
        '/api/admin/system/alerts/stripe_backlog/acknowledge',
        { method: 'POST' },
      ),
    );
    await waitFor(() => expect(within(sidebar).getByText(/by profile 3f2a9b1c…8d90/)).toBeTruthy());
    expect(within(sidebar).queryByRole('button', { name: 'Acknowledge' })).toBeNull();
  });

  it('opens a seed row in the details sidebar', async () => {
    renderAt('', { detailHost: true });
    const table = await screen.findByRole('table', { name: 'Bootstrap seeds' });
    fireEvent.click(within(table).getByRole('row', { name: /content/ }));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'content' })).toBeTruthy();
    expect(within(sidebar).getByText('checksum current')).toBeTruthy();
  });

  it('switches tabs through the URL and lists the mail outbox with toned badges', async () => {
    renderAt('?q=stale');
    fireEvent.click(screen.getByRole('tab', { name: 'Mail' }));
    await waitFor(() => expect(lastSearch).toBe('?tab=mail'));

    const table = await screen.findByRole('table', { name: 'Mail outbox' });
    const row = within(table).getByRole('row', { name: /ada@example\.com/ });
    const badge = within(row).getByText('failed');
    expect(badge.className).toContain('text-bad');
    expect(vi.mocked(platformAuthRequest).mock.calls.map((c) => c[0])).toContain(
      '/api/admin/system/mail?_start=0&_end=50',
    );

    fireEvent.click(row);
    await waitFor(() => expect(lastSearch).toContain('open=11'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('mailbox unavailable')).toBeTruthy();
    // What the API withholds sits one click away, not in the layout.
    expect(within(sheet).queryByText(/message body/)).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: 'What is not shown here' }));
    expect(within(sheet).getByText(/message body/)).toBeTruthy();
  });

  it('puts mail filters in the URL and sends them to the API', async () => {
    renderAt('?tab=mail');
    await screen.findByRole('table', { name: 'Mail outbox' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
      target: { value: 'failed' },
    });
    await waitFor(() => expect(lastSearch).toContain('status=failed'));
    await waitFor(() =>
      expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
        '/api/admin/system/mail?_start=0&_end=50&status=failed',
      ),
    );
  });

  it('shows a calm empty state when the webhook table is absent', async () => {
    renderAt('?tab=webhooks&provider=resend');
    expect(
      await screen.findByText('Resend webhook receipts is not recorded in this database'),
    ).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders AI spend totals with null slices normalised', async () => {
    renderAt('?tab=spend');
    expect(await screen.findByRole('table', { name: 'Spend by feature' })).toBeTruthy();
    expect(screen.getAllByText('No AI calls in this window.').length).toBeGreaterThan(0);
    expect(screen.getByText('$0.00')).toBeTruthy();
  });

  it('trends spend by day and opens a feature in the details sidebar', async () => {
    const total = { calls: 4, prompt_tokens: 30, completion_tokens: 10 };
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) =>
      path.startsWith('/api/admin/system/ai-spend')
        ? Promise.resolve({
            ok: true as const,
            status: 200,
            data: {
              rows: [],
              total: 0,
              available: true,
              days: 7,
              summary: {
                total: { key: 'total', ...total, cost_cents: 200 },
                by_source: [{ key: 'taster', ...total, cost_cents: 200 }],
                by_model: [{ key: 'claude', ...total, cost_cents: 200 }],
                by_day: [
                  {
                    key: '2026-10-21',
                    calls: 3,
                    prompt_tokens: 20,
                    completion_tokens: 5,
                    cost_cents: 150,
                  },
                  {
                    key: '2026-10-20',
                    calls: 1,
                    prompt_tokens: 10,
                    completion_tokens: 5,
                    cost_cents: 50,
                  },
                ],
              },
            },
          })
        : respond(path, init)) as typeof platformAuthRequest);
    renderAt('?tab=spend&days=7', { detailHost: true });
    expect(await screen.findByRole('img', { name: /Spend · 7d: 50, 150/ })).toBeTruthy();
    expect(screen.getByText('peak 10-21 · $1.50')).toBeTruthy();

    const table = screen.getByRole('table', { name: 'Spend by feature' });
    fireEvent.click(within(table).getByRole('row', { name: /taster/ }));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'taster' })).toBeTruthy();
    expect(within(sidebar).getByText('$0.50')).toBeTruthy();
    expect(within(sidebar).getAllByText('100%').length).toBe(2);
  });

  it('offers a retry when a list fails to load', async () => {
    vi.mocked(platformAuthRequest).mockImplementation(((path: string) =>
      path.startsWith('/api/admin/system/alerts')
        ? Promise.resolve({ ok: false as const, status: 500, error: 'alerts list failed' })
        : respond(path)) as typeof platformAuthRequest);
    renderAt('?tab=alerts');
    expect(await screen.findByText('alerts list failed')).toBeTruthy();
    vi.mocked(platformAuthRequest).mockImplementation(((path: string) =>
      respond(path)) as typeof platformAuthRequest);
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(await screen.findByRole('table', { name: 'Ops alerts' })).toBeTruthy();
  });

  it('exports the mail outbox after the audit row, walking 200-row pages of the filter', async () => {
    renderAt('?tab=mail&status=failed');
    await screen.findByRole('table', { name: 'Mail outbox' });
    fireEvent.click(screen.getByRole('button', { name: 'Export mail CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(vi.mocked(platformAuthRequest).mock.calls.map((c) => c[0])).toContain(
      '/api/admin/system/mail?_start=0&_end=200&status=failed',
    );
    expect(recordExportMock).toHaveBeenCalledWith(
      'system_mail',
      1,
      expect.objectContaining({ status: 'failed' }),
    );
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('mail-outbox');
    expect(downloadCsvMock.mock.calls[0]![2]).toHaveLength(1);
  });

  it('builds no mail file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderAt('?tab=mail');
    await screen.findByRole('table', { name: 'Mail outbox' });
    fireEvent.click(screen.getByRole('button', { name: 'Export mail CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/audit down/)).toBeTruthy();
  });

  it('exports webhooks and alerts through the same audited flow', async () => {
    renderAt('?tab=alerts');
    await screen.findByRole('table', { name: 'Ops alerts' });
    fireEvent.click(screen.getByRole('button', { name: 'Export alerts CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenCalledWith('system_alerts', 2, expect.anything());
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('ops-alerts');
  });

  it('exports the loaded AI spend rows after the audit row', async () => {
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) =>
      path.startsWith('/api/admin/system/ai-spend')
        ? Promise.resolve({
            ok: true as const,
            status: 200,
            data: {
              rows: [
                {
                  day: '2026-10-21',
                  source: 'taster',
                  model: 'claude',
                  kind: 'chat',
                  calls: 3,
                  prompt_tokens: 10,
                  completion_tokens: 5,
                  cost_cents: 1.5,
                },
              ],
              total: 1,
              available: true,
              days: 7,
              summary: null,
            },
          })
        : respond(path, init)) as typeof platformAuthRequest);
    renderAt('?tab=spend&days=7');
    await screen.findByRole('table', { name: 'Daily spend' });
    fireEvent.click(screen.getByRole('button', { name: 'Export AI spend CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenCalledWith('system_ai_spend', 1, { days: 7 });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('ai-spend');
  });

  it('dismisses a failed Stripe webhook so it stops paging and keeps it listed', async () => {
    const failed = {
      event_id: 'evt_dead_1',
      provider: 'stripe',
      event_type: 'invoice.paid',
      status: 'failed',
      error: 'HTTP 500: gone',
      processed_at: '2026-10-19T10:00:00Z',
      dismissed_at: null,
      dismissed_by: null,
    };
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) => {
      if (init?.method === 'POST' && path.endsWith('/dismiss')) {
        return Promise.resolve({
          ok: true as const,
          status: 200,
          data: {
            row: {
              ...failed,
              dismissed_at: '2026-10-21T12:00:00Z',
              dismissed_by: 'admin@linearbits.com',
            },
          },
        });
      }
      if (path.startsWith('/api/admin/system/webhooks')) {
        return Promise.resolve({
          ok: true as const,
          status: 200,
          data: { rows: [failed], total: 1, available: true, provider: 'stripe', summary: {} },
        });
      }
      return respond(path, init);
    }) as typeof platformAuthRequest);
    renderAt('?tab=webhooks&open=evt_dead_1');
    const dismiss = await screen.findByRole('button', { name: 'Dismiss' });
    fireEvent.click(dismiss);
    await waitFor(() =>
      expect(platformAuthRequest).toHaveBeenCalledWith(
        '/api/admin/system/webhooks/evt_dead_1/dismiss',
        { method: 'POST' },
      ),
    );
    const table = screen.getByRole('table', { name: 'Stripe webhook events' });
    const row = within(table).getByRole('row', { name: /evt_dead_1/ });
    expect(await within(row).findByText('dismissed')).toBeTruthy();
    expect(within(row).getByText('failed')).toBeTruthy();
    // The sheet's dismiss step is gone (the toast has its own Dismiss button).
    expect(screen.queryByText(/Dismiss it once you have handled it/)).toBeNull();
    expect(screen.getByText(/by admin@linearbits\.com/)).toBeTruthy();
  });

  it('shows a webhook that failed again after its dismissal as paging after a refresh', async () => {
    let failed = {
      event_id: 'evt_dead_1',
      provider: 'stripe',
      event_type: 'invoice.paid',
      status: 'failed',
      error: 'HTTP 500: gone',
      processed_at: '2026-10-19T10:00:00Z',
      dismissed_at: null as string | null,
      dismissed_by: null as string | null,
    };
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) => {
      if (init?.method === 'POST' && path.endsWith('/dismiss')) {
        return Promise.resolve({
          ok: true as const,
          status: 200,
          data: {
            row: {
              ...failed,
              dismissed_at: '2026-10-21T12:00:00Z',
              dismissed_by: 'admin@linearbits.com',
            },
          },
        });
      }
      if (path.startsWith('/api/admin/system/webhooks')) {
        return Promise.resolve({
          ok: true as const,
          status: 200,
          data: { rows: [failed], total: 1, available: true, provider: 'stripe', summary: {} },
        });
      }
      return respond(path, init);
    }) as typeof platformAuthRequest);
    renderAt('?tab=webhooks&open=evt_dead_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    const table = screen.getByRole('table', { name: 'Stripe webhook events' });
    expect(
      await within(within(table).getByRole('row', { name: /evt_dead_1/ })).findByText('dismissed'),
    ).toBeTruthy();

    // Stripe retried, it failed again, and the server cleared the dismissal.
    failed = { ...failed, processed_at: '2026-10-22T09:00:00Z' };
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() =>
      expect(
        within(within(table).getByRole('row', { name: /evt_dead_1/ })).queryByText('dismissed'),
      ).toBeNull(),
    );
  });

  it('offers Dismiss for a Stripe webhook stuck processing past its claim lease, not a live claim', async () => {
    const processing = (id: string, ageMs: number) => ({
      event_id: id,
      provider: 'stripe',
      event_type: 'invoice.paid',
      status: 'processing',
      error: '',
      processed_at: new Date(Date.now() - ageMs).toISOString(),
      dismissed_at: null,
      dismissed_by: null,
    });
    const rows = [processing('evt_stuck_1', 2 * 60 * 60_000), processing('evt_live_1', 60_000)];
    vi.mocked(platformAuthRequest).mockImplementation(((
      path: string,
      init?: { method?: string },
    ) => {
      if (path.startsWith('/api/admin/system/webhooks')) {
        return Promise.resolve({
          ok: true as const,
          status: 200,
          data: { rows, total: rows.length, available: true, provider: 'stripe', summary: {} },
        });
      }
      return respond(path, init);
    }) as typeof platformAuthRequest);
    const live = renderAt('?tab=webhooks&open=evt_live_1');
    expect(await screen.findByText('What is not shown here')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
    live.unmount();

    renderAt('?tab=webhooks&open=evt_stuck_1');
    expect(await screen.findByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('acknowledges an alert through its own route and shows who saw it', async () => {
    renderAt('?tab=alerts');
    const table = await screen.findByRole('table', { name: 'Ops alerts' });
    const open = within(table).getByRole('row', { name: /stripe_backlog/ });
    expect(within(open).getByText('open')).toBeTruthy();
    const seen = within(table).getByRole('row', { name: /probe_failed/ });
    expect(within(seen).getByText('acknowledged')).toBeTruthy();
    expect(within(seen).queryByRole('button', { name: /Acknowledge/ })).toBeNull();

    fireEvent.click(within(open).getByRole('button', { name: 'Acknowledge stripe_backlog' }));
    await waitFor(() =>
      expect(vi.mocked(platformAuthRequest)).toHaveBeenCalledWith(
        '/api/admin/system/alerts/stripe_backlog/acknowledge',
        { method: 'POST' },
      ),
    );
    await waitFor(() => expect(within(open).getByText('acknowledged')).toBeTruthy());
    expect(within(open).queryByRole('button', { name: /Acknowledge/ })).toBeNull();
    // The row click still opens the sheet; the sheet names the acknowledger by
    // a short profile id, never an email.
    fireEvent.click(open);
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/by profile 3f2a9b1c…8d90/)).toBeTruthy();
    expect(within(sheet).queryByText(/@/)).toBeNull();
  });

  it('fires again after ack shows Acknowledge again', async () => {
    renderAt('?tab=alerts');
    const table = await screen.findByRole('table', { name: 'Ops alerts' });
    const row = within(table).getByRole('row', { name: /stripe_backlog/ });
    fireEvent.click(within(row).getByRole('button', { name: 'Acknowledge stripe_backlog' }));
    await waitFor(() => expect(within(row).getByText('acknowledged')).toBeTruthy());

    // The alert fires again after the acknowledgement: the stamp stays on the
    // row but is now older than last_fired_at, so the alert is open again.
    alertsNow = {
      ...alerts,
      rows: [
        {
          ...alerts.rows[0]!,
          last_fired_at: '2026-10-21T13:00:00Z',
          updated_at: '2026-10-21T13:00:00Z',
          fire_count: 5,
          acknowledged_at: '2026-10-21T12:00:00Z',
          acknowledged_by: OWNER_ID,
        },
        alerts.rows[1]!,
      ],
    };
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    const refreshed = await screen.findByRole('table', { name: 'Ops alerts' });
    await waitFor(() =>
      expect(
        within(within(refreshed).getByRole('row', { name: /stripe_backlog/ })).getByText('open'),
      ).toBeTruthy(),
    );
    const again = within(refreshed).getByRole('row', { name: /stripe_backlog/ });
    expect(within(again).getByRole('button', { name: 'Acknowledge stripe_backlog' })).toBeTruthy();
    // The previously acknowledged alert is untouched by the merge.
    expect(
      within(within(refreshed).getByRole('row', { name: /probe_failed/ })).getByText(
        'acknowledged',
      ),
    ).toBeTruthy();
  });

  it('hides the Seen column and disables the filter before migration 308', async () => {
    alertsNow = {
      ...alerts,
      acknowledgements: false,
      rows: alerts.rows.map((r) => ({ ...r, acknowledged_at: null, acknowledged_by: '' })),
    } as unknown as typeof alerts;
    renderAt('?tab=alerts');
    const table = await screen.findByRole('table', { name: 'Ops alerts' });
    expect(within(table).queryByRole('columnheader', { name: 'Seen' })).toBeNull();
    expect(within(table).queryByRole('button', { name: /Acknowledge/ })).toBeNull();
    const toggle = screen.getByRole('checkbox', { name: 'Unacknowledged only' });
    expect((toggle as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('note').textContent).toMatch(/migration 308/);
  });

  it('sends the unacknowledged filter to the API and keeps it in the URL', async () => {
    renderAt('?tab=alerts');
    await screen.findByRole('table', { name: 'Ops alerts' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Unacknowledged only' }));
    await waitFor(() => expect(lastSearch).toContain('unacknowledged=1'));
    await waitFor(() =>
      expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
        '/api/admin/system/alerts?_start=0&_end=50&unacknowledged=1',
      ),
    );
    const table = await screen.findByRole('table', { name: 'Ops alerts' });
    await waitFor(() =>
      expect(within(table).queryByRole('row', { name: /probe_failed/ })).toBeNull(),
    );
    expect(within(table).getByRole('row', { name: /stripe_backlog/ })).toBeTruthy();
  });
});
