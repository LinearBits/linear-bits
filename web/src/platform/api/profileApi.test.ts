import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ authRequest: vi.fn() }));
vi.mock('./platformClient', () => ({
  platformAuthRequest: platform.authRequest,
  platformFetch: vi.fn(),
  platformFetchResult: vi.fn(),
}));

import { ACCOUNT_DATA_TIMEOUT_MS, closeMyAccount, exportMyData } from './profileApi';

describe('account export', () => {
  beforeEach(() => platform.authRequest.mockReset());

  it('returns only the export for the displayed account', async () => {
    const data = { profile_id: 'profile-1', exported_at: '2026-10-06T00:00:00Z' };
    platform.authRequest.mockResolvedValueOnce({ ok: true, data });
    expect(await exportMyData('profile-1')).toEqual({ ok: true, data });
    expect(platform.authRequest).toHaveBeenCalledWith('/api/profiles/me/export', {
      method: 'GET',
      timeoutMs: ACCOUNT_DATA_TIMEOUT_MS,
    });

    platform.authRequest.mockResolvedValueOnce({
      ok: true,
      data: { ...data, profile_id: 'profile-2' },
    });
    expect(await exportMyData('profile-1')).toEqual({
      ok: false,
      error: 'The account changed. Please try again.',
    });

    platform.authRequest.mockResolvedValueOnce({
      ok: true,
      data: { exported_at: data.exported_at },
    });
    expect(await exportMyData('profile-1')).toEqual({
      ok: false,
      error: 'The account changed. Please try again.',
    });
  });
});

describe('account closure', () => {
  beforeEach(() => platform.authRequest.mockReset());

  it('accepts only the completed erasure contract before clearing the local account', async () => {
    platform.authRequest.mockResolvedValueOnce({
      ok: true,
      data: { ok: true, subscription_ended: false, sessions_terminated: true },
    });
    expect(await closeMyAccount('ada@example.com', '')).toEqual({ ok: true });
    expect(platform.authRequest).toHaveBeenCalledWith('/api/profiles/me/delete', {
      method: 'POST',
      body: JSON.stringify({ confirm: 'ada@example.com', reason: '' }),
      timeoutMs: ACCOUNT_DATA_TIMEOUT_MS,
    });

    for (const data of [
      {},
      { ok: true },
      { ok: true, subscription_ended: false, sessions_terminated: false },
    ]) {
      platform.authRequest.mockResolvedValueOnce({ ok: true, data });
      expect(await closeMyAccount('ada@example.com', '')).toEqual({
        ok: false,
        error:
          'Account closure could not be verified. Check your account status before trying again.',
      });
    }
  });
});

describe('account data deadline', () => {
  it('outlasts the 75 s the API gives export and closure', () => {
    // accountDataRouteTimeout in backend/internal/transport/http/server.go.
    expect(ACCOUNT_DATA_TIMEOUT_MS).toBeGreaterThan(75_000);
  });
});
