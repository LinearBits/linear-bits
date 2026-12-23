import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: vi.fn(),
  platformAuthRequest: vi.fn(),
}));

import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  memoryRoomOverride,
  resetMemoryRoomOverridesForTests,
} from '@/lib/memory/memoryRoomOverrides';
import { setPlatformDefaultMemoryRoom } from '@/platform/api/memoryRoomDefaultApi';

const metadata = vi.mocked(platformFetchStatus);
const save = vi.mocked(platformAuthRequest);
let runtime = createTestRuntime();

beforeEach(() => {
  runtime = createTestRuntime();
  metadata.mockReset();
  save.mockReset();
  resetMemoryRoomOverridesForTests(
    [
      {
        itemId: 'other-problem',
        roomId: 'problem',
        hidden: false,
        isDefault: false,
        sortOrder: null,
      },
    ],
    runtime,
  );
});

describe('setPlatformDefaultMemoryRoom', () => {
  it('uses the saved version, sends an audit reason, and updates only this problem', async () => {
    metadata.mockResolvedValue({ ok: true, status: 200, data: { version: 4 } });
    save.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        overrides: [
          {
            itemId: 'n-queens',
            roomId: 'problem',
            hidden: false,
            isDefault: false,
            sortOrder: null,
          },
          {
            itemId: 'n-queens',
            roomId: 'problem-extended',
            hidden: false,
            isDefault: true,
            sortOrder: null,
          },
        ],
      },
    });

    await setPlatformDefaultMemoryRoom('n-queens', 'problem-extended', 'Clearer room', runtime);

    expect(save).toHaveBeenCalledWith('/api/admin/memory-rooms/n-queens/problem-extended/default', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Clearer room', expectedVersion: 4 }),
    });
    expect(memoryRoomOverride('n-queens', 'problem-extended', runtime)?.isDefault).toBe(true);
    expect(memoryRoomOverride('other-problem', 'problem', runtime)).toBeTruthy();
  });

  it('keeps the current mirror when a stale write is rejected', async () => {
    metadata.mockResolvedValue({ ok: true, status: 200, data: { version: null } });
    save.mockResolvedValue({ ok: false, status: 409, error: 'conflict' });

    await expect(
      setPlatformDefaultMemoryRoom('n-queens', 'problem-extended', 'Clearer room', runtime),
    ).rejects.toThrow('conflict');
    expect(memoryRoomOverride('other-problem', 'problem', runtime)).toBeTruthy();
    expect(memoryRoomOverride('n-queens', 'problem-extended', runtime)).toBeUndefined();
  });
});
