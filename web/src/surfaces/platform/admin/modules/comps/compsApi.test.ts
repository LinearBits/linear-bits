import { describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { createComp, fetchCompExport, listComps, resendComp } from './compsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));

describe('listComps', () => {
  it('rejects a malformed successful ledger response', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {} as never,
    });
    expect(await listComps()).toEqual({
      ok: false,
      status: 200,
      error: 'Could not read the gifts list',
    });
  });

  it('asks for one page and rejects a ledger without its totals', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { comps: [] } as never,
    });
    expect((await listComps({ start: 50, end: 100 })).ok).toBe(false);
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/comps?_start=50&_end=100',
    );

    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { comps: [], total: 120, live: 3 },
    });
    expect(await listComps({ start: 100, end: 150 })).toEqual({
      ok: true,
      status: 200,
      data: { comps: [], total: 120, live: 3 },
    });
  });

  it('ignores non-finite and negative pagination parameters', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { comps: [], total: 0, live: 0 },
    });
    await listComps({ start: Number.NaN, end: -10 });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe('/api/admin/comps');
  });
});

describe('createComp', () => {
  it('sends the operator intent key so a retry is not a second gift', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, id: 'c1', status: 'active', applied: true, message: 'done' },
    });

    await createComp({ email: 'ada@example.com', duration: 'month' }, 'intent-1');

    expect(vi.mocked(platformAuthRequest).mock.lastCall).toEqual([
      '/api/admin/comps',
      {
        method: 'POST',
        headers: { 'Idempotency-Key': 'intent-1' },
        body: JSON.stringify({ email: 'ada@example.com', duration: 'month' }),
      },
    ]);
  });
});

describe('ledger filters', () => {
  it('sends q and a non-default status, and normalises a null page', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { comps: null, total: 0, live: 2 } as never,
    });
    const res = await listComps({ start: 0, end: 50, q: ' ada@ ', status: 'pending' });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/comps?_start=0&_end=50&q=ada%40&status=pending',
    );
    expect(res).toEqual({ ok: true, status: 200, data: { comps: [], total: 0, live: 2 } });

    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { comps: [], total: 0, live: 0 },
    });
    await listComps({ status: 'all', q: '  ' });
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe('/api/admin/comps');
  });

  it('walks every page of the filter for an export and stops at the total', async () => {
    const gift = { id: 'g', email: 'a@b.c' };
    vi.mocked(platformAuthRequest)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { comps: Array(200).fill(gift), total: 250, live: 0 } as never,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { comps: Array(50).fill(gift), total: 250, live: 0 } as never,
      });
    const res = await fetchCompExport({ status: 'active' });
    expect(res.ok && res.data.rows.length).toBe(250);
    expect(res.ok && res.data.capped).toBe(false);
    expect(vi.mocked(platformAuthRequest).mock.lastCall?.[0]).toBe(
      '/api/admin/comps?_start=200&_end=400&status=active',
    );
  });
});

describe('resendComp', () => {
  it('posts to the resend route with the intent key', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, id: 'c1', status: 'pending', message: 'sent' },
    });
    await resendComp('c 1', 'key-1');
    const [path, init] = vi.mocked(platformAuthRequest).mock.lastCall!;
    expect(path).toBe('/api/admin/comps/c%201/resend');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['Idempotency-Key']).toBe('key-1');
  });
});
