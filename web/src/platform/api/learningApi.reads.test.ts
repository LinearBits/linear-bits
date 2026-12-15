import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformSyncRequest = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformSyncRequest }));

import { pushReads } from './learningApi';

const readAt = '2026-10-06T10:00:00.000Z';
const reads = [
  { itemId: 'free-lesson', readAt },
  { itemId: 'locked-lesson', readAt },
];

describe('lesson-read acknowledgement', () => {
  beforeEach(() => platformSyncRequest.mockReset());

  it('returns only the rows accepted by the server', async () => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { reads: [reads[0]] },
    });

    const result = await pushReads(reads);
    expect(result).toMatchObject({ ok: true, value: [reads[0]] });
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/reads', {
      method: 'PUT',
      body: JSON.stringify({ reads }),
    });
  });

  it.each([
    undefined,
    {},
    { reads: [{ itemId: 'other-account-lesson', readAt }] },
    { reads: [{ itemId: 'free-lesson', readAt: 'invalid' }] },
  ])('rejects an incomplete or foreign acknowledgement: %j', async (value) => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value,
    });

    await expect(pushReads(reads)).resolves.toMatchObject({ ok: false, status: 502 });
  });
});
