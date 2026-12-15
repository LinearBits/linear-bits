import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  fetchAdminMemoryRoomOverrides,
  resetAdminMemoryRoomOverrides,
  saveAdminMemoryRoomOverrides,
  setAdminMemoryRoomPublishStatus,
  type AdminMemoryRoomWrite,
} from './memoryRoomsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(platformFetchStatus).mockResolvedValue({
    ok: true,
    status: 200,
    data: { overrides: [] },
  });
  vi.mocked(platformAuthRequest).mockResolvedValue({
    ok: true,
    status: 200,
    data: { overrides: [] },
  });
});

describe('memoryRoomsApi', () => {
  it('loads the protected admin override catalog', async () => {
    await expect(fetchAdminMemoryRoomOverrides()).resolves.toEqual([]);
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/memory-rooms');
  });

  it('defaults to an empty list when the body omits overrides', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {} as never,
    });
    await expect(fetchAdminMemoryRoomOverrides()).resolves.toEqual([]);
  });

  it('surfaces list failures to the panel', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'memory rooms unavailable',
    });
    await expect(fetchAdminMemoryRoomOverrides()).rejects.toThrow('memory rooms unavailable');
  });

  it('reads a status this build does not know as unpublished, not published', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        overrides: [
          {
            itemId: 'a',
            roomId: 'problem',
            publishStatus: 'archived',
            hidden: false,
            updatedAt: 't',
          },
        ],
      } as never,
    });
    const rows = await fetchAdminMemoryRoomOverrides();
    expect(rows[0]?.publishStatus).toBe('unpublished');
    expect(rows[0]?.hidden).toBe(true);
  });

  it('posts a single-room lifecycle transition with its reason and CAS version', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { override: {} },
    } as never);
    await setAdminMemoryRoomPublishStatus('two sum/a', 'problem', {
      publishStatus: 'in_review',
      statusNote: 'check the beam',
      reason: 'second pass on the art',
      expectedVersion: 3,
    });
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-rooms/two%20sum%2Fa/problem/status',
      {
        method: 'POST',
        body: JSON.stringify({
          publishStatus: 'in_review',
          statusNote: 'check the beam',
          reason: 'second pass on the art',
          expectedVersion: 3,
        }),
      },
    );
  });

  it('normalizes a status write the same way as a catalog fetch', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        override: {
          itemId: 'a',
          roomId: 'problem',
          publishStatus: 'in_review',
          hidden: false,
          updatedAt: 't0',
        },
      },
    } as never);
    const res = await setAdminMemoryRoomPublishStatus('a', 'problem', {
      publishStatus: 'in_review',
      statusNote: null,
      reason: 'desk pass',
      expectedVersion: 1,
    });
    expect(res).toMatchObject({
      ok: true,
      data: { override: { publishStatus: 'in_review', hidden: true } },
    });
  });

  it('sends a partial write payload with the audit reason, path-encoding the item id', async () => {
    const rooms: AdminMemoryRoomWrite[] = [
      {
        roomId: 'problem',
        publishStatus: 'unpublished',
        statusNote: null,
        isDefault: false,
        sortOrder: null,
        expectedVersion: 2,
      },
      {
        roomId: 'alt-01',
        publishStatus: 'published',
        statusNote: null,
        isDefault: true,
        sortOrder: 0,
        expectedVersion: 0,
      },
    ];
    await saveAdminMemoryRoomOverrides('two sum/a', rooms, 'Hide the noisy alternate');
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/admin/memory-rooms/two%20sum%2Fa', {
      method: 'PUT',
      body: JSON.stringify({ rooms, reason: 'Hide the noisy alternate' }),
    });
  });

  it('resets every override for an item, encoding the item id', async () => {
    const input = { reason: 'Back to the authored set', expectedVersions: { problem: 3 } };
    await resetAdminMemoryRoomOverrides('two sum/a', input);
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/admin/memory-rooms/two%20sum%2Fa', {
      method: 'DELETE',
      body: JSON.stringify(input),
    });
  });
});
