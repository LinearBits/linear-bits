import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_OK } from '@/lib/network/syncResult';

const platformFetch = vi.hoisted(() => vi.fn());
const platformFetchResult = vi.hoisted(() => vi.fn());
const platformSyncRequest = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformFetch,
  platformFetchResult,
  platformSyncRequest,
}));

import {
  pullMemoryRoomChoices,
  pushMemoryRoomChoices,
  type MemoryRoomChoiceRow,
} from './learningApi';

const choices: MemoryRoomChoiceRow[] = [
  { itemId: 'two-sum-sorted', roomId: 'problem-lighthouse', chosenAt: '2026-08-14T18:00:00.000Z' },
  { itemId: 'prep-design-tiny-url', roomId: 'hash-table', chosenAt: '2026-08-14T18:01:00.000Z' },
];

beforeEach(() => {
  platformFetchResult.mockReset();
  platformSyncRequest.mockReset();
});

describe('memory room choices API', () => {
  it('unwraps the choices list from the GET body', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, data: { choices } });

    const result = await pullMemoryRoomChoices();

    expect(platformFetchResult).toHaveBeenCalledWith('/api/memory-room-choices');
    expect(result.ok && result.data).toEqual(choices);
  });

  it('treats a body with no choices field as a dropped read, not an empty set', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: {} });

    const result = await pullMemoryRoomChoices();

    expect(result).toEqual({
      ok: false,
      status: 200,
      error: EMPTY_RESPONSE_ERROR_MESSAGE,
    });
  });

  it('PUTs the whole set under a choices key', async () => {
    platformSyncRequest.mockResolvedValue(SYNC_OK);

    const result = await pushMemoryRoomChoices(choices);

    expect(result).toBe(SYNC_OK);
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/memory-room-choices', {
      method: 'PUT',
      body: JSON.stringify({ choices }),
    });
  });

  it('threads keepalive for the pagehide flush', async () => {
    platformSyncRequest.mockResolvedValue(SYNC_OK);

    await pushMemoryRoomChoices(choices, { keepalive: true });

    expect(platformSyncRequest).toHaveBeenCalledWith('/api/memory-room-choices', {
      method: 'PUT',
      body: JSON.stringify({ choices }),
      keepalive: true,
    });
  });
});
