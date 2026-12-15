import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform', () => ({ platformFetchResult: vi.fn() }));

import { platformFetchResult } from '@/platform';
import {
  memoryRoomOverride,
  resetMemoryRoomOverridesForTests,
} from '@/lib/memory/memoryRoomOverrides';
import { loadMemoryRoomOverrides } from './loadMemoryRoomOverrides';

const mockFetch = vi.mocked(platformFetchResult);

describe('loadMemoryRoomOverrides', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    resetMemoryRoomOverridesForTests();
  });

  it('fetches the public mirror and seeds the override map', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        overrides: [
          {
            itemId: 'two-sum-sorted',
            roomId: 'problem',
            hidden: true,
            isDefault: false,
            sortOrder: null,
          },
        ],
      },
    });

    await loadMemoryRoomOverrides();

    expect(mockFetch).toHaveBeenCalledWith('/api/memory-room-overrides');
    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toEqual({
      itemId: 'two-sum-sorted',
      roomId: 'problem',
      hidden: true,
      isDefault: false,
      sortOrder: null,
    });
  });

  it('derives hidden from publishStatus when the two disagree', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        overrides: [
          {
            itemId: 'two-sum-sorted',
            roomId: 'problem',
            publishStatus: 'unpublished',
            hidden: false,
            isDefault: false,
            sortOrder: null,
          },
        ],
      },
    });

    await loadMemoryRoomOverrides();

    expect(memoryRoomOverride('two-sum-sorted', 'problem')?.hidden).toBe(true);
  });

  it('swallows an HTTP failure and leaves the map empty', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    await expect(loadMemoryRoomOverrides()).resolves.toBeUndefined();

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
  });

  it('swallows a thrown network error and leaves the map empty', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));

    await expect(loadMemoryRoomOverrides()).resolves.toBeUndefined();

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
  });

  it('tolerates a malformed body by treating it as no overrides', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { overrides: 'not-an-array' } as never,
    });

    await loadMemoryRoomOverrides();

    expect(memoryRoomOverride('two-sum-sorted', 'problem')).toBeUndefined();
  });
});
