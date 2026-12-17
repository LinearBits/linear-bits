import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformSyncRequest = vi.hoisted(() => vi.fn());
const platformFetchResult = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformSyncRequest, platformFetchResult }));

import {
  pushProblemTags,
  pullCalibration,
  pullMisconceptions,
  pullPrereqAudit,
  pushReads,
} from './learningApi';

describe('learning data requests', () => {
  it('sends an empty tag set when all tags have been cleared on exit', async () => {
    await pushProblemTags([], { keepalive: true });
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/problem-tags', {
      method: 'PUT',
      keepalive: true,
      body: JSON.stringify({ items: [] }),
    });
  });

  it('refuses empty item ids and protects reserved characters in the query', async () => {
    platformFetchResult.mockClear();
    expect(await pullMisconceptions('  ')).toMatchObject({ ok: false, status: 400 });
    expect(platformFetchResult).not.toHaveBeenCalled();
    await pullMisconceptions(' a/b&c#1 ');
    expect(platformFetchResult).toHaveBeenCalledWith(
      '/api/learning/misconceptions?itemId=a%2Fb%26c%231',
    );
  });

  it('keeps unavailable calibration and prerequisite data distinct from empty results', async () => {
    const unavailable = { ok: false, status: 503 };
    platformFetchResult.mockResolvedValue(unavailable);
    expect(await pullCalibration()).toEqual(unavailable);
    expect(platformFetchResult).toHaveBeenLastCalledWith('/api/learning/calibration');
    expect(await pullPrereqAudit()).toEqual(unavailable);
    expect(platformFetchResult).toHaveBeenLastCalledWith('/api/learning/prereq-audit');
  });
});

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
