import { describe, expect, it, vi } from 'vitest';
import { fetchAccountQuery, PlatformQueryError } from '../query/accountQuery';
import { userSettingsQuery } from './userSettingsQueries';

const getUserSettings = vi.hoisted(() => vi.fn());
vi.mock('../userSettingsApi', () => ({ getUserSettings }));

describe('userSettingsQuery', () => {
  it('reads a missing document as null and a failure as an error', async () => {
    getUserSettings.mockResolvedValueOnce({ ok: false, status: 404, error: 'none' });
    expect(await fetchAccountQuery(userSettingsQuery)).toBeNull();

    getUserSettings.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(fetchAccountQuery(userSettingsQuery)).rejects.toBeInstanceOf(PlatformQueryError);

    getUserSettings.mockResolvedValueOnce({ ok: true, status: 200, data: { theme: 'dark' } });
    expect(await fetchAccountQuery(userSettingsQuery)).toEqual({ theme: 'dark' });
  });
});
