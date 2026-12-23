import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  memoryRoomOverride,
  resetMemoryRoomOverridesForTests,
} from '@/lib/memory/memoryRoomOverrides';
import {
  problemVerifiedAt,
  resetProblemVerificationsForTests,
} from '@/lib/problem/problemVerificationStore';
import {
  readStaffProblemAccess,
  readStaffRoomStates,
  saveProblemVerification,
  saveStaffProblemAccess,
  setStaffRoomStatus,
} from './problemStaffApi';

const api = vi.hoisted(() => ({ fetchStatus: vi.fn(), authRequest: vi.fn() }));

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: api.fetchStatus,
  platformAuthRequest: api.authRequest,
}));

let runtime = createTestRuntime();

afterEach(() => {
  api.fetchStatus.mockReset();
  api.authRequest.mockReset();
  resetMemoryRoomOverridesForTests(undefined, runtime);
  resetProblemVerificationsForTests(undefined, runtime);
  runtime = createTestRuntime();
});

const deskRow = (itemId: string, roomId: string, publishStatus: string, version: number) => ({
  itemId,
  roomId,
  publishStatus,
  hidden: publishStatus !== 'published',
  isDefault: false,
  sortOrder: null,
  version,
  statusNote: null,
});

describe('problemStaffApi', () => {
  it('keys the desk rows of one problem by room and mirrors them to learners', async () => {
    api.fetchStatus.mockResolvedValue({
      ok: true,
      data: {
        overrides: [
          deskRow('two-sum', 'problem', 'unpublished', 3),
          deskRow('three-sum', 'problem', 'published', 1),
        ],
      },
    });
    const rooms = await readStaffRoomStates('two-sum', runtime);
    expect([...rooms.keys()]).toEqual(['problem']);
    expect(rooms.get('problem')?.version).toBe(3);
    expect(memoryRoomOverride('two-sum', 'problem', runtime)?.hidden).toBe(true);
    expect(memoryRoomOverride('three-sum', 'problem', runtime)).toBeUndefined();
  });

  it('sends the room’s own version and the audit reason with a status change', async () => {
    api.authRequest.mockResolvedValue({
      ok: true,
      data: { override: deskRow('two-sum', 'problem', 'published', 4) },
    });
    api.fetchStatus.mockResolvedValue({
      ok: true,
      data: { overrides: [deskRow('two-sum', 'problem', 'published', 4)] },
    });
    await setStaffRoomStatus(
      'two-sum',
      'problem',
      {
        publishStatus: 'published',
        reason: 'Painting fixed',
        expectedVersion: 3,
        statusNote: null,
      },
      runtime,
    );
    const [path, init] = api.authRequest.mock.calls[0]!;
    expect(path).toBe('/api/admin/memory-rooms/two-sum/problem/status');
    expect(JSON.parse(String(init.body))).toEqual({
      publishStatus: 'published',
      reason: 'Painting fixed',
      expectedVersion: 3,
      statusNote: null,
    });
    expect(memoryRoomOverride('two-sum', 'problem', runtime)?.hidden).toBe(false);
  });

  it('surfaces a refused write instead of reporting success', async () => {
    api.authRequest.mockResolvedValue({
      ok: false,
      error: 'verification changed since it was read',
    });
    await expect(
      saveProblemVerification('two-sum', { verified: true, note: '', expectedVersion: 0 }, runtime),
    ).rejects.toThrow('verification changed');
    expect(problemVerifiedAt('two-sum', runtime)).toBeNull();
  });

  it('finds the content-access problem behind a learner item by its placement', async () => {
    api.fetchStatus.mockResolvedValue({
      ok: true,
      data: {
        problems: [
          {
            id: 'other',
            isPro: false,
            effectivePro: false,
            placements: [{ itemId: 'other-item' }],
          },
          {
            id: 'p-two-sum',
            isPro: true,
            effectivePro: true,
            inheritedFrom: ['Arrays'],
            placements: [{ itemId: 'prep-arrays-two-sum' }, { itemId: 'two-sum' }],
          },
        ],
      },
    });
    await expect(readStaffProblemAccess('two-sum')).resolves.toEqual({
      problemId: 'p-two-sum',
      isPro: true,
      effectivePro: true,
      foreignRequirement: false,
      inheritedFrom: ['Arrays'],
    });
    await expect(readStaffProblemAccess('missing')).resolves.toBeNull();
  });

  it('prefers the row that owns the placement over a row that only shares the id', async () => {
    api.fetchStatus.mockResolvedValue({
      ok: true,
      data: {
        problems: [
          { id: 'subsets', isPro: false, effectivePro: false, placements: [] },
          { id: 'p-subsets', isPro: true, effectivePro: true, placements: [{ itemId: 'subsets' }] },
        ],
      },
    });
    await expect(readStaffProblemAccess('subsets')).resolves.toMatchObject({
      problemId: 'p-subsets',
    });
  });

  it('switches one problem’s own plan paywall with a reason', async () => {
    api.authRequest.mockResolvedValue({ ok: true, data: { ok: true } });
    await saveStaffProblemAccess('p-two-sum', false, 'Free set');
    const [path, init] = api.authRequest.mock.calls[0]!;
    expect(path).toBe('/api/admin/learn/content-access');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({
      problems: [{ problemId: 'p-two-sum', isPro: false }],
      reason: 'Free set',
    });
  });
});
