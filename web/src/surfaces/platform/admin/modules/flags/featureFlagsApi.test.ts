import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  fetchAdminFeatureFlags,
  hasOverride,
  overrideChangedAt,
  patchAdminFeatureFlags,
  type AdminFeatureFlagState,
} from './featureFlagsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

describe('featureFlagsApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads the versioned admin snapshot', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { flags: [], etag: 'flags-1', storeAvailable: true, storeDegraded: false },
    });

    await fetchAdminFeatureFlags();

    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/feature-flags');
  });

  it('patches only explicit changes with their expected versions and audit reason', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: { flags: [], etag: 'flags-2', storeAvailable: true, storeDegraded: false },
    });
    const changes = [{ key: 'scenes' as const, expectedVersion: 4, enabled: false }];

    await patchAdminFeatureFlags('Disabled Problem scenes from Site Config', changes);

    expect(platformAuthRequest).toHaveBeenCalledWith('/api/admin/feature-flags', {
      method: 'PATCH',
      body: JSON.stringify({
        reason: 'Disabled Problem scenes from Site Config',
        changes,
      }),
    });
  });

  it('rejects a partial or malformed success response', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { flags: [], etag: 'flags-1', storeAvailable: true } as never,
    });
    expect(await fetchAdminFeatureFlags()).toEqual({
      ok: false,
      status: 200,
      error: 'Feature flag response is invalid.',
    });

    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        flags: {},
        etag: 'flags-1',
        storeAvailable: true,
        storeDegraded: false,
      } as never,
    });
    expect((await fetchAdminFeatureFlags()).ok).toBe(false);
  });
});

describe('overrideChangedAt', () => {
  const state = (over: Partial<AdminFeatureFlagState>): AdminFeatureFlagState =>
    ({
      key: 'scenes',
      overridden: true,
      version: 3,
      updatedAt: '2026-08-21T09:00:00Z',
      ...over,
    }) as AdminFeatureFlagState;

  it('reads a real override timestamp', () => {
    expect(overrideChangedAt(state({}))).toBe('2026-08-21T09:00:00Z');
  });

  it('ignores any timestamp on a flag with no override row', () => {
    expect(overrideChangedAt(state({ overridden: false, version: 0 }))).toBeNull();
  });

  // A reset keeps a tombstone whose version keeps counting, so a flag back on
  // its default can carry any version. Only `overridden` can say which it is.
  it('treats a reset tombstone as no override, whatever its version', () => {
    const tombstone = state({ version: 5, overridden: false });
    expect(hasOverride(tombstone)).toBe(false);
    expect(overrideChangedAt(tombstone)).toBeNull();
    expect(hasOverride(state({ version: 5, overridden: true }))).toBe(true);
  });
});
