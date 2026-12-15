import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import { fetchClientErrorDetail, fetchClientErrors, triageClientError } from './clientErrorsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: vi.fn(),
  platformAuthRequest: vi.fn(),
}));

describe('client error API', () => {
  beforeEach(() => {
    vi.mocked(platformFetchStatus).mockReset();
    vi.mocked(platformAuthRequest).mockReset();
  });

  it('rejects a partial list instead of reporting a clean window', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { total: 4 } as never,
    });
    expect(await fetchClientErrors('24h')).toEqual({
      ok: false,
      error: 'Client error list response is invalid.',
    });
  });

  it('rejects a missing report list instead of showing empty detail', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: {} });
    expect(await fetchClientErrorDetail('fingerprint', '24h')).toEqual({
      ok: false,
      error: 'Client error detail response is invalid.',
    });
  });

  it('posts a triage and reads the stored state from the {triage} envelope', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        triage: {
          fingerprint: 'fp-1',
          status: 'muted',
          note: 'known flake',
          updatedBy: 'owner-1',
          updatedAt: '2026-10-22T10:00:00Z',
        },
      },
    });
    expect(await triageClientError('fp 1', { status: 'resolved', note: '  fixed  ' })).toEqual({
      ok: true,
      status: 'muted',
      note: 'known flake',
    });
    expect(vi.mocked(platformAuthRequest).mock.calls[0]).toEqual([
      '/api/admin/client-errors/fp%201/triage',
      { method: 'POST', body: JSON.stringify({ status: 'resolved', note: 'fixed' }) },
    ]);
  });

  it('falls back to the requested triage when the envelope is missing', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
    expect(await triageClientError('fp-1', { status: 'resolved' })).toEqual({
      ok: true,
      status: 'resolved',
      note: '',
    });
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: false, status: 403, error: 'nope' });
    expect(await triageClientError('fp-1', { status: 'open' })).toEqual({
      ok: false,
      error: 'nope',
    });
  });
});
