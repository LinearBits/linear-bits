import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());
const platformAuthRequest = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult, platformAuthRequest }));

import {
  getCoachingShares,
  getEligibleEducators,
  getLearnerAssignments,
  removeCoachingShare,
  saveCoachingShare,
} from './coachingApi';

describe('coaching consent client', () => {
  beforeEach(() => {
    platformFetchResult.mockReset();
    platformAuthRequest.mockReset();
  });

  it('loads eligible educators and only active sharing grants', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { educators: [{ id: 'coach-1', displayName: 'Coach Ada' }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { shares: [{ educatorId: 'coach-1', scopes: ['progress'] }] },
      });

    await expect(getEligibleEducators()).resolves.toEqual([
      { id: 'coach-1', displayName: 'Coach Ada' },
    ]);
    await expect(getCoachingShares()).resolves.toEqual([
      { educatorId: 'coach-1', scopes: ['progress'] },
    ]);
  });

  it('treats legacy educators 403 as an empty list', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
    await expect(getEligibleEducators()).resolves.toEqual([]);
  });

  it('treats legacy sharing 403 as an empty list', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
    await expect(getCoachingShares()).resolves.toEqual([]);
  });

  it('requests bounded learner-assignment pages with an opaque cursor', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [], nextCursor: 'next' },
    });

    await getLearnerAssignments();
    await getLearnerAssignments('page/2+opaque');

    expect(platformFetchResult).toHaveBeenNthCalledWith(1, '/api/assignments?limit=50');
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      '/api/assignments?limit=50&cursor=page%2F2%2Bopaque',
    );
  });

  it('sends only explicit aggregate scopes and uses a separate revoke action', async () => {
    platformAuthRequest.mockResolvedValue({ ok: true, data: {} });
    await saveCoachingShare('coach/1', ['progress', 'reviews']);
    await removeCoachingShare('coach/1');

    expect(platformAuthRequest).toHaveBeenNthCalledWith(1, '/api/coaching/sharing/coach%2F1', {
      method: 'PUT',
      body: JSON.stringify({ scopes: ['progress', 'reviews'] }),
    });
    expect(platformAuthRequest).toHaveBeenNthCalledWith(2, '/api/coaching/sharing/coach%2F1', {
      method: 'DELETE',
    });
  });
});
