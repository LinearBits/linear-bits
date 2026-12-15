import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ platformFetchStatus: vi.fn() }));

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.platformFetchStatus,
}));

import { fetchPrereqAudit } from './prereqAuditApi';

afterEach(() => {
  vi.clearAllMocks();
});

describe('fetchPrereqAudit', () => {
  it('passes through the backend audit contract', async () => {
    const data = {
      contractVersion: 1,
      policyVersion: 'prereq-audit-v1',
      weakCount: 0,
      edges: [],
      suggestions: [],
      sampleSize: 0,
      sampleTruncated: false,
    };
    mocks.platformFetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data,
    });

    await expect(fetchPrereqAudit()).resolves.toEqual({ ok: true, status: 200, data });
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith('/api/learning/prereq-audit');
  });

  it('surfaces a failed request as an error result', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });

    await expect(fetchPrereqAudit()).resolves.toEqual({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
  });
});
