import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAdminMetrics,
  fetchAuditFeed,
  mrrTileCaption,
  nonUsdRefundNote,
  type AdminMetrics,
} from './metricsApi';

const mocks = vi.hoisted(() => ({ platformFetchStatus: vi.fn() }));

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.platformFetchStatus,
}));

function payload(): AdminMetrics {
  return {
    generatedAt: '2026-08-15T00:00:00Z',
    users: { total: 10, new7d: 1, prev7d: 1, admins: 1 },
    billing: { starter: 1, pro: 2, paid: 3 },
    content: { courses: 3, problems: 40, items: 40 },
    pages: { total: 6, published: 4 },
    auditCount: 0,
    signups: [{ date: '2026-08-14', count: 2 }],
    signupsAvailable: true,
    health: {
      dbLatencyMs: 1,
      pollStaleMinutes: null,
      webhookLagSeconds: null,
      schemaVersion: '042_database_lifecycle',
    },
  };
}

describe('fetchAdminMetrics', () => {
  afterEach(() => mocks.platformFetchStatus.mockReset());

  it('returns the payload untouched when the server sends a complete one', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: payload() });

    const res = await fetchAdminMetrics();
    expect(res.ok && res.data.signups).toEqual([{ date: '2026-08-14', count: 2 }]);
  });

  it('rejects a missing signup series instead of treating a failed read as zero signups', async () => {
    mocks.platformFetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...payload(), signups: null },
    });

    const res = await fetchAdminMetrics();
    expect(res).toEqual({ ok: false, error: 'Metrics payload incomplete' });
  });

  // A 200 with a non-JSON body falls back to `{}` in the shared client, and the
  // panels destructure `users`/`billing` straight out of it.
  it('reports an incomplete payload as an error instead of handing it to the panels', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: {} });

    expect(await fetchAdminMetrics()).toEqual({ ok: false, error: 'Metrics payload incomplete' });
  });

  it('captions MRR with an undercount warning when subscribers could not be priced', () => {
    const revenue = {
      mrrCents: 1700,
      mrrUnpriced: 2,
      payingActive: 3,
      trialing: 0,
      comped: 1,
      pastDue: 0,
      canceled30d: 0,
      trialEndingIn3d: 0,
      trialsSettled: 0,
      trialsConverted: 0,
      trialConversionRate: null,
    };
    expect(mrrTileCaption(revenue)).toEqual({
      sub: '3 paying · 1 comped · 2 unpriced — MRR is an undercount',
      alarm: true,
    });
    expect(mrrTileCaption({ ...revenue, mrrUnpriced: 0 })).toEqual({
      sub: '3 paying · 1 comped',
      alarm: false,
    });
  });

  it('names the non-USD refunds a USD-only sum leaves out', () => {
    expect(nonUsdRefundNote(2)).toBe(' (2 non-USD not summed)');
    expect(nonUsdRefundNote(0)).toBe('');
    expect(nonUsdRefundNote(undefined)).toBe('');
  });

  it('passes an API error through', async () => {
    mocks.platformFetchStatus.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'admin required',
    });

    expect(await fetchAdminMetrics()).toEqual({ ok: false, error: 'admin required' });
  });

  it('rejects a malformed activity feed instead of showing no activity', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: {} });
    expect(await fetchAuditFeed()).toEqual({
      ok: false,
      error: 'Audit feed response is invalid.',
    });
  });
});
