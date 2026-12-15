import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_OK } from '@/lib/network/syncResult';

const platformFetchResult = vi.hoisted(() => vi.fn());
const platformSyncRequest = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult, platformSyncRequest }));

import {
  pullMemoryRoomStudy,
  pushMemoryRoomStudy,
  type MemoryRoomStudyRows,
} from './memoryRoomStudyApi';

const rows: MemoryRoomStudyRows = {
  notes: [{ itemId: 'two-sum', body: 'Ledger.', updatedAt: '2026-08-14T18:00:00.000Z' }],
  recall: [
    {
      itemId: 'two-sum',
      at: 1_700_000_000_000,
      grades: ['got', null],
      updatedAt: '2026-08-14T18:00:00.000Z',
    },
  ],
  drills: [{ itemId: '__house__', at: 1_700_000_000_000, kind: 'blitz', score: 0.5, rounds: 4 }],
};

beforeEach(() => {
  platformFetchResult.mockReset();
  platformSyncRequest.mockReset();
});

describe('memory room study API', () => {
  it('returns the three sections of the GET body', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: rows });

    const result = await pullMemoryRoomStudy();

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/memory-room-study');
    expect(result.ok && result.data).toEqual(rows);
  });

  it('treats a body missing a section as a dropped read, not an empty account', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { notes: [], recall: [] },
    });

    expect(await pullMemoryRoomStudy()).toEqual({
      ok: false,
      status: 200,
      error: EMPTY_RESPONSE_ERROR_MESSAGE,
    });
  });

  it('passes a failed read through untouched', async () => {
    const failure = { ok: false, status: 503, error: 'feature temporarily unavailable' };
    platformFetchResult.mockResolvedValue(failure);

    expect(await pullMemoryRoomStudy()).toBe(failure);
  });

  it('PUTs the sections as one body and threads keepalive', async () => {
    platformSyncRequest.mockResolvedValue(SYNC_OK);

    expect(await pushMemoryRoomStudy(rows, { keepalive: true })).toBe(SYNC_OK);
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/learning/memory-room-study', {
      method: 'PUT',
      body: JSON.stringify(rows),
      keepalive: true,
    });
  });
});
