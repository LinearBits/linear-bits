import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFreeSet } from './freeSetApi';

const mocks = vi.hoisted(() => ({ platformFetchStatus: vi.fn() }));
vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.platformFetchStatus,
}));

afterEach(() => {
  vi.clearAllMocks();
});

const policy = {
  settings: {
    enabled: true,
    guestTasteCount: 10,
    templateId: 'free-practice',
    keepStarterProblems: false,
    rules: {},
  },
  itemIds: ['two-sum'],
  resolvedCount: 1,
  policyVersion: 'v1',
  editable: false,
  active: true,
};

describe('fetchFreeSet', () => {
  it('accepts the complete read-only policy', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: policy });
    await expect(fetchFreeSet()).resolves.toEqual({ ok: true, status: 200, data: policy });
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith('/api/admin/learn/free-set');
  });

  it('rejects a partial response instead of treating it as an empty policy', async () => {
    const { editable: _editable, ...partial } = policy;
    mocks.platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: partial });
    const result = await fetchFreeSet();
    expect(result.ok).toBe(false);
    expect(result.status).toBe(200);
  });

  it('preserves an access refusal', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });
    await expect(fetchFreeSet()).resolves.toEqual({ ok: false, status: 403, error: 'forbidden' });
  });
});
