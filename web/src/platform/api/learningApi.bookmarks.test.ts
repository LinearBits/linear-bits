import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformSyncRequest = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformSyncRequest }));

import * as learningApi from './learningApi';
import { pushBookmarkDelta, pushProblemTagDelta } from './learningApi';

describe('bookmark server acknowledgement', () => {
  beforeEach(() => platformSyncRequest.mockReset());

  it('returns the server set after rejecting a newly locked item', async () => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { itemIds: ['open-item'] },
    });

    const result = await pushBookmarkDelta({ add: ['open-item', 'locked-item'], remove: [] });
    expect(result).toMatchObject({ ok: true, value: ['open-item'] });
  });

  it('preserves an existing locked bookmark returned by the server', async () => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { itemIds: ['open-item', 'previously-saved-locked-item'] },
    });

    const result = await pushBookmarkDelta({ add: ['open-item'], remove: [] });
    expect(result).toMatchObject({
      ok: true,
      value: ['open-item', 'previously-saved-locked-item'],
    });
  });

  it.each([undefined, {}, { itemIds: [''] }, { itemIds: [12] }])(
    'rejects a malformed acknowledgement: %j',
    async (value) => {
      platformSyncRequest.mockResolvedValue({
        ok: true,
        retryable: false,
        status: 200,
        code: 'synced',
        value,
      });

      await expect(pushBookmarkDelta({ add: ['open-item'], remove: [] })).resolves.toMatchObject({
        ok: false,
        status: 502,
      });
    },
  );
});

describe('bookmark writes', () => {
  it('offers no full-list PUT that would wipe bookmarks saved on other devices', () => {
    expect('pushBookmarks' in learningApi).toBe(false);
  });
});

describe('set delta requests', () => {
  beforeEach(() => platformSyncRequest.mockReset());
  const synced = (value: unknown) => ({
    ok: true,
    retryable: false,
    status: 200,
    code: 'synced',
    value,
  });

  it('PATCHes the bookmark delta and returns the resulting server set', async () => {
    platformSyncRequest.mockResolvedValue(synced({ itemIds: ['kept', 'new'] }));

    const result = await pushBookmarkDelta({ add: ['new'], remove: ['gone'] }, { keepalive: true });

    expect(platformSyncRequest).toHaveBeenCalledWith('/api/bookmarks', {
      method: 'PATCH',
      body: JSON.stringify({ add: ['new'], remove: ['gone'] }),
      keepalive: true,
    });
    expect(result).toMatchObject({ ok: true, value: ['kept', 'new'] });
  });

  it('rejects a malformed bookmark delta acknowledgement', async () => {
    platformSyncRequest.mockResolvedValue(synced({ itemIds: [''] }));
    await expect(pushBookmarkDelta({ add: ['a'], remove: [] })).resolves.toMatchObject({
      ok: false,
      status: 502,
    });
  });

  it('PATCHes the problem tag delta and returns the resulting rows', async () => {
    const rows = [{ itemId: 'two-sum', tags: ['tricky'] }];
    platformSyncRequest.mockResolvedValue(synced({ items: rows }));
    const delta = { add: rows, remove: [{ itemId: 'two-sum', tags: ['revisit'] }] };

    const result = await pushProblemTagDelta(delta);

    expect(platformSyncRequest).toHaveBeenCalledWith('/api/problem-tags', {
      method: 'PATCH',
      body: JSON.stringify(delta),
    });
    expect(result).toMatchObject({ ok: true, value: rows });

    platformSyncRequest.mockResolvedValue(synced({}));
    await expect(pushProblemTagDelta(delta)).resolves.toMatchObject({ ok: false, status: 502 });
  });
});
