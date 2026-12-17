import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import {
  acknowledgeSystemAlert,
  ageLabel,
  alertAcknowledged,
  collectSystemRows,
  fetchSystemAISpend,
  fetchSystemAlerts,
  fetchSystemJobs,
  fetchSystemMail,
  fetchSystemWebhooks,
  formatSpendCents,
  normalizePage,
  normalizeMailRow,
  shortProfileId,
  SYSTEM_TONE_CLASS,
  systemStatusTone,
} from './systemApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));

const ok = (data: unknown) => ({ ok: true as const, status: 200, data });

beforeEach(() => vi.mocked(platformAuthRequest).mockReset());

describe('systemStatusTone', () => {
  it('tones failures bad, in-flight warn and completions good', () => {
    expect(SYSTEM_TONE_CLASS[systemStatusTone('failed')]).toContain('text-bad');
    expect(SYSTEM_TONE_CLASS[systemStatusTone('retrying')]).toContain('text-warn');
    expect(SYSTEM_TONE_CLASS[systemStatusTone('Sent')]).toContain('text-good');
    expect(SYSTEM_TONE_CLASS[systemStatusTone('suppressed')]).toBe('');
    expect(systemStatusTone('failed')).toBe('bad');
    expect(systemStatusTone('retrying')).toBe('warn');
    expect(systemStatusTone('pending')).toBe('warn');
    expect(systemStatusTone('processing')).toBe('warn');
    expect(systemStatusTone('Sent')).toBe('good');
    expect(systemStatusTone('processed')).toBe('good');
    expect(systemStatusTone('suppressed')).toBe('neutral');
  });
});

describe('normalizePage', () => {
  it('turns a Go null slice into [] and keeps available', () => {
    expect(normalizePage({ rows: null, total: 0, available: false }, normalizeMailRow)).toEqual({
      rows: [],
      total: 0,
      available: false,
    });
  });

  it('rejects a body without a numeric total or with a non-array rows', () => {
    expect(normalizePage({ rows: [] }, normalizeMailRow)).toBeNull();
    expect(normalizePage({ rows: {}, total: 1 }, normalizeMailRow)).toBeNull();
    expect(normalizePage('nope', normalizeMailRow)).toBeNull();
  });

  it('treats a missing available flag as available', () => {
    expect(normalizePage({ rows: [], total: 0 }, normalizeMailRow)?.available).toBe(true);
  });
});

describe('fetchSystemMail', () => {
  it('builds the page query and normalises rows and the summary', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({
        rows: [
          { id: 7, event: 'review_digest', to: 'ada@example.com', status: 'failed', attempts: 3 },
        ],
        total: 120,
        available: true,
        summary: {
          statuses: { failed: 2, bogus: 'x' },
          sendsByDay: null,
          lifecycle: null,
          kinds: null,
        },
      }),
    );
    const res = await fetchSystemMail({ page: 2, q: ' ada ', status: 'failed', kind: '' });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/system/mail?_start=100&_end=150&q=ada&status=failed',
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.rows[0]).toMatchObject({
      id: 7,
      event: 'review_digest',
      status: 'failed',
      attempts: 3,
      last_error: '',
      delivered_at: null,
    });
    expect(res.data.summary).toEqual({
      statuses: { failed: 2 },
      sendsByDay: [],
      lifecycle: {},
      kinds: [],
    });
  });

  it('passes an error through and flags a malformed body', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'platform owner required',
    });
    expect(await fetchSystemMail()).toEqual({
      ok: false,
      status: 403,
      error: 'platform owner required',
    });
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(ok({}));
    expect(await fetchSystemMail()).toEqual({
      ok: false,
      status: 200,
      error: 'Could not read the mail outbox',
    });
  });
});

describe('fetchSystemWebhooks', () => {
  it('defaults to stripe and sends the provider', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({ rows: null, total: 0, available: true, summary: null }),
    );
    const res = await fetchSystemWebhooks({ provider: 'nope' as never });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/system/webhooks?_start=0&_end=50&provider=stripe',
    );
    expect(res.ok && res.data).toEqual({
      rows: [],
      total: 0,
      available: true,
      provider: 'stripe',
      summary: {},
    });
  });

  it('defaults a missing status to processed (resend ledger rows)', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({ rows: [{ event_id: 'evt_1', event_type: 'email.sent' }], total: 1 }),
    );
    const res = await fetchSystemWebhooks({ provider: 'resend' });
    expect(res.ok && res.data.rows[0]?.status).toBe('processed');
  });
});

describe('fetchSystemAlerts', () => {
  it('ignores a status filter and clamps page size', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(ok({ rows: [], total: 0 }));
    await fetchSystemAlerts({ pageSize: 999, q: 'stripe', status: 'failed' });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/system/alerts?_start=0&_end=200&q=stripe',
    );
  });
});

describe('fetchSystemAISpend', () => {
  it('clamps days and normalises the summary', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({
        rows: [
          {
            day: '2026-10-21',
            source: 'resume',
            model: 'm',
            kind: 'chat',
            calls: 2,
            cost_cents: 1.5,
          },
        ],
        total: 1,
        days: 90,
        summary: { total: { key: 'total', calls: 2, cost_cents: 1.5 }, by_source: null },
      }),
    );
    const res = await fetchSystemAISpend(400);
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/system/ai-spend?days=90',
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.summary.total.calls).toBe(2);
    expect(res.data.summary.by_source).toEqual([]);
    expect(res.data.summary.by_model).toEqual([]);
    expect(res.data.rows[0]?.prompt_tokens).toBe(0);
  });
});

describe('fetchSystemJobs', () => {
  it('requires the migrations block and fills absent sections', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(ok({ seeds: [] }));
    expect((await fetchSystemJobs()).ok).toBe(false);

    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({
        migrations: {
          available: true,
          appliedVersion: '306',
          latestVersion: '306',
          upToDate: true,
        },
        seeds: null,
        mailOutbox: { available: true, pending: 2, oldest_pending_at: '2026-10-21T00:00:00Z' },
      }),
    );
    const res = await fetchSystemJobs();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.migrations.upToDate).toBe(true);
    expect(res.data.seeds).toEqual([]);
    expect(res.data.mailOutbox).toMatchObject({ available: true, pending: 2, retrying: 0 });
    expect(res.data.calendlyOutbox.available).toBe(false);
    expect(res.data.platformReports).toEqual({ available: false, runs: [], deliveries: {} });
  });
});

describe('formatting helpers', () => {
  it('formats fractional cents', () => {
    expect(formatSpendCents(0)).toBe('$0.00');
    expect(formatSpendCents(150)).toBe('$1.50');
    expect(formatSpendCents(0.25)).toBe('$0.0025');
  });

  it('labels ages in whole units', () => {
    const now = Date.parse('2026-10-21T12:00:00Z');
    expect(ageLabel(null, now)).toBe('—');
    expect(ageLabel('nope', now)).toBe('—');
    expect(ageLabel('2026-10-21T11:59:30Z', now)).toBe('30s');
    expect(ageLabel('2026-10-21T11:15:00Z', now)).toBe('45m');
    expect(ageLabel('2026-10-21T06:00:00Z', now)).toBe('6h');
    expect(ageLabel('2026-10-18T12:00:00Z', now)).toBe('3d');
  });
});

const OWNER_ID = '3f2a9b1c-6d4e-4f8a-9c1d-7b2e5a6f8d90';

describe('alerts acknowledgement', () => {
  it('normalises both key styles for the acknowledgement fields', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue(
      ok({
        rows: [
          { key: 'a', acknowledged_at: '2026-10-21T10:00:00Z', acknowledged_by: OWNER_ID },
          { key: 'b', acknowledgedAt: '2026-10-21T11:00:00Z', acknowledgedBy: OWNER_ID },
          { key: 'c' },
        ],
        total: 3,
        available: true,
        acknowledgements: true,
      }),
    );
    const res = await fetchSystemAlerts({ unacknowledged: true, q: 'x' });
    expect(vi.mocked(platformAuthRequest).mock.calls[0]![0]).toBe(
      '/api/admin/system/alerts?_start=0&_end=50&q=x&unacknowledged=1',
    );
    if (!res.ok) throw new Error(res.error);
    expect(res.data.acknowledgements).toBe(true);
    expect(res.data.rows.map((r) => [r.acknowledged_at, r.acknowledged_by])).toEqual([
      ['2026-10-21T10:00:00Z', OWNER_ID],
      ['2026-10-21T11:00:00Z', OWNER_ID],
      [null, ''],
    ]);
  });

  it('reports acknowledgements as unavailable before migration 308, available otherwise', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(
      ok({ rows: [], total: 0, available: true, acknowledgements: false }),
    );
    const before = await fetchSystemAlerts();
    expect(before.ok && before.data.acknowledgements).toBe(false);
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(ok({ rows: [], total: 0 }));
    const legacy = await fetchSystemAlerts();
    expect(legacy.ok && legacy.data.acknowledgements).toBe(true);
  });

  it('counts an alert as acknowledged only when the stamp is not older than the last firing', () => {
    const fired = '2026-10-21T10:00:00Z';
    expect(alertAcknowledged({ acknowledged_at: null, last_fired_at: fired })).toBe(false);
    expect(
      alertAcknowledged({ acknowledged_at: '2026-10-21T09:59:59Z', last_fired_at: fired }),
    ).toBe(false);
    expect(alertAcknowledged({ acknowledged_at: fired, last_fired_at: fired })).toBe(true);
    expect(
      alertAcknowledged({ acknowledged_at: '2026-10-21T10:00:01Z', last_fired_at: fired }),
    ).toBe(true);
  });

  it('compares stamps as instants, so fractional seconds of unequal width order correctly', () => {
    // As strings "…00.5Z" < "…00.52Z"; as instants it is the later one.
    expect(
      alertAcknowledged({
        acknowledged_at: '2026-10-21T10:00:00.5Z',
        last_fired_at: '2026-10-21T10:00:00.52Z',
      }),
    ).toBe(false);
    expect(
      alertAcknowledged({
        acknowledged_at: '2026-10-21T10:00:00.52Z',
        last_fired_at: '2026-10-21T10:00:00.5Z',
      }),
    ).toBe(true);
    expect(
      alertAcknowledged({
        acknowledged_at: '2026-10-21T10:00:00.500Z',
        last_fired_at: '2026-10-21T10:00:00.5Z',
      }),
    ).toBe(true);
    // An unreadable stamp on either side reads as open.
    expect(
      alertAcknowledged({ acknowledged_at: 'nope', last_fired_at: '2026-10-21T10:00:00Z' }),
    ).toBe(false);
    expect(
      alertAcknowledged({ acknowledged_at: '2026-10-21T10:00:00Z', last_fired_at: 'nope' }),
    ).toBe(false);
  });

  it('shortens a profile id for display and leaves short ids alone', () => {
    expect(shortProfileId(OWNER_ID)).toBe('3f2a9b1c…8d90');
    expect(shortProfileId('owner')).toBe('owner');
    expect(shortProfileId('')).toBe('');
  });

  it('posts the acknowledgement and reads the stored row from the {row} envelope', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue(
      ok({
        row: {
          key: 'stripe backlog',
          last_fired_at: '2026-10-21T10:00:00Z',
          last_message: 'Stripe webhooks backing up',
          fire_count: 4,
          updated_at: '2026-10-21T12:00:00Z',
          acknowledged_at: '2026-10-21T12:00:00Z',
          acknowledged_by: OWNER_ID,
        },
      }),
    );
    const res = await acknowledgeSystemAlert('stripe backlog');
    expect(vi.mocked(platformAuthRequest).mock.calls[0]).toEqual([
      '/api/admin/system/alerts/stripe%20backlog/acknowledge',
      { method: 'POST' },
    ]);
    if (!res.ok) throw new Error(res.error);
    expect(res.data).toEqual({
      key: 'stripe backlog',
      last_fired_at: '2026-10-21T10:00:00Z',
      last_message: 'Stripe webhooks backing up',
      fire_count: 4,
      updated_at: '2026-10-21T12:00:00Z',
      acknowledged_at: '2026-10-21T12:00:00Z',
      acknowledged_by: OWNER_ID,
    });
    expect(alertAcknowledged(res.data)).toBe(true);
  });

  it('fills the key and a stamp when the body carries no row', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce(ok({ ok: true }));
    const bare = await acknowledgeSystemAlert('stripe backlog');
    if (!bare.ok) throw new Error(bare.error);
    expect(bare.data.key).toBe('stripe backlog');
    expect(bare.data.acknowledged_at).toBeTruthy();
  });
});

describe('collectSystemRows', () => {
  it('walks 200-row pages until a short page and reports the cap', async () => {
    const pages = vi.fn(async ({ page }: { page: number; pageSize: number }) => ({
      ok: true as const,
      status: 200,
      data: {
        rows: Array.from({ length: page === 0 ? 200 : 20 }, (_, i) => page * 200 + i),
        total: 220,
        available: true,
      },
    }));
    const res = await collectSystemRows(pages);
    if (!res.ok) throw new Error(res.error);
    expect(pages).toHaveBeenCalledTimes(2);
    expect(pages.mock.calls[1]![0]).toEqual({ page: 1, pageSize: 200 });
    expect(res.data.rows).toHaveLength(220);
    expect(res.data.capped).toBe(false);

    const capped = await collectSystemRows(pages, 100);
    if (!capped.ok) throw new Error(capped.error);
    expect(capped.data.rows).toHaveLength(100);
    expect(capped.data.capped).toBe(true);
  });

  it('returns the first failed page untouched', async () => {
    const res = await collectSystemRows(async () => ({
      ok: false as const,
      status: 503,
      error: 'db down',
    }));
    expect(res).toEqual({ ok: false, status: 503, error: 'db down' });
  });
});
