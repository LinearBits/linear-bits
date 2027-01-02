// @vitest-environment happy-dom

import { createElement } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => ({
  value: null as null | {
    configured: boolean;
    loading: boolean;
    isAnonymous: boolean;
    userId: string | null;
    identityEpoch: number;
  },
}));

const apiMocks = vi.hoisted(() => ({
  fetchStudyLists: vi.fn(),
  createStudyListApi: vi.fn(),
  updateStudyListApi: vi.fn(),
  deleteStudyListApi: vi.fn(),
  mutateStudyListItemApi: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authMock.value,
}));

vi.mock('@/platform/api/studyListsApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/studyListsApi')>();
  return {
    ...actual,
    fetchStudyLists: (...args: unknown[]) => apiMocks.fetchStudyLists(...args),
    createStudyListApi: (...args: unknown[]) => apiMocks.createStudyListApi(...args),
    updateStudyListApi: (...args: unknown[]) => apiMocks.updateStudyListApi(...args),
    deleteStudyListApi: (...args: unknown[]) => apiMocks.deleteStudyListApi(...args),
    mutateStudyListItemApi: (...args: unknown[]) => apiMocks.mutateStudyListItemApi(...args),
  };
});

import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { setMarksSyncActive, setSyncActive } from '@/store/persistence/sync/syncSession';
import {
  createStudyList,
  deleteStudyList,
  exportStudyListJson,
  getStudyListsSnapshot,
  parseStudyListJson,
  resetStudyListsForTests,
  syncStudyLists,
  toggleStudyListItem,
  updateStudyList,
  type StudyListRecord,
} from './studyLists';

const LOCAL_STORAGE_KEY = 'linear-pad:study-lists:v1';

describe('studyLists store', () => {
  beforeEach(() => {
    localStorage.clear();
    setSyncActive(false);
    setMarksSyncActive(false);
    resetAccountSessionForTests();
    resetStudyListsForTests();
    authMock.value = null;
    apiMocks.fetchStudyLists.mockReset();
    apiMocks.createStudyListApi.mockReset();
    apiMocks.updateStudyListApi.mockReset();
    apiMocks.deleteStudyListApi.mockReset();
    apiMocks.mutateStudyListItemApi.mockReset();
  });

  afterEach(() => {
    cleanup();
    setSyncActive(false);
    setMarksSyncActive(false);
    resetAccountSessionForTests();
  });

  it('creates, toggles items, updates metadata, exports/parses JSON, and deletes lists locally', async () => {
    const created = await createStudyList({
      title: 'FAANG Must-Dos',
      color: 'violet',
      itemIds: ['prep-arrays-two-sum'],
    });
    expect(created).not.toBeNull();
    expect(created!.title).toBe('FAANG Must-Dos');
    expect(created!.itemIds).toEqual(['prep-arrays-two-sum']);

    const added = await toggleStudyListItem(created!.id, 'lru-cache-core', 'toggle');
    expect(added?.itemIds).toEqual(['prep-arrays-two-sum', 'lru-cache-core']);

    const removed = await toggleStudyListItem(created!.id, 'prep-arrays-two-sum', 'toggle');
    expect(removed?.itemIds).toEqual(['lru-cache-core']);

    const renamed = await updateStudyList(created!.id, {
      title: 'Onsite Final Review',
      color: 'emerald',
    });
    expect(renamed?.title).toBe('Onsite Final Review');
    expect(renamed?.color).toBe('emerald');

    const json = exportStudyListJson(renamed!);
    const parsed = parseStudyListJson(json);
    expect(parsed).toMatchObject({
      title: 'Onsite Final Review',
      color: 'emerald',
      itemIds: ['lru-cache-core'],
    });

    expect(await deleteStudyList(created!.id)).toBe(true);
    expect(await deleteStudyList(created!.id)).toBe(false);
  });

  it('never leaks signed-in cloud study lists into localStorage and restores guest lists on sign-out', async () => {
    const guestList = await createStudyList({
      title: 'Guest Local Prep',
      color: 'amber',
      itemIds: ['two-sum-sorted'],
    });
    expect(guestList).not.toBeNull();
    const savedGuestRaw = localStorage.getItem(LOCAL_STORAGE_KEY);
    expect(savedGuestRaw).toContain('Guest Local Prep');

    // Sign in as User A and hydrate cloud lists.
    publishAccountSession({ id: 'user-a', anonymous: false });
    setMarksSyncActive(true);
    const cloudRecord: StudyListRecord = {
      id: 'cloud-a-1',
      title: 'Confidential Cloud List A',
      description: 'Private to user-a',
      color: 'rose',
      itemIds: ['lru-cache-core'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    apiMocks.fetchStudyLists.mockResolvedValueOnce({
      ok: true,
      data: { lists: [cloudRecord] },
    });

    await syncStudyLists(false, 'user-a:1');
    expect(getStudyListsSnapshot().source).toBe('cloud');
    expect(getStudyListsSnapshot().lists.map((l) => l.title)).toEqual([
      'Confidential Cloud List A',
    ]);

    // Mutate cloud lists (create + toggle) and confirm localStorage remains untouched.
    apiMocks.createStudyListApi.mockResolvedValueOnce({
      ok: true,
      data: {
        list: {
          ...cloudRecord,
          id: 'cloud-a-2',
          title: 'Second Private Cloud List',
        },
      },
    });
    await createStudyList({ title: 'Second Private Cloud List', color: 'blue' });
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBe(savedGuestRaw);
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).not.toContain('Confidential Cloud List A');
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).not.toContain('Second Private Cloud List');

    // Sign out: cloud state is wiped from memory and guest localStorage lists return.
    setMarksSyncActive(false);
    publishAccountSession({ id: null, anonymous: true });
    announceAccountStateCleared();

    const afterSignOut = getStudyListsSnapshot();
    expect(afterSignOut.source).toBe('local');
    expect(afterSignOut.ownerKey).toBe('guest');
    expect(afterSignOut.lists.map((l) => l.title)).toEqual(['Guest Local Prep']);
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBe(savedGuestRaw);
  });

  it('ignores stale in-flight fetchStudyLists responses after sign-out or account switch', async () => {
    await createStudyList({ title: 'Guest Baseline', itemIds: ['two-sum-sorted'] });

    let resolveUserA!: (value: { ok: boolean; data: { lists: StudyListRecord[] } }) => void;
    apiMocks.fetchStudyLists.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUserA = resolve;
        }),
    );

    publishAccountSession({ id: 'user-a', anonymous: false });
    setMarksSyncActive(true);
    const pendingSyncA = syncStudyLists(false, 'user-a:1');

    // User A signs out while fetchStudyLists is still in flight.
    setMarksSyncActive(false);
    publishAccountSession({ id: null, anonymous: true });

    resolveUserA({
      ok: true,
      data: {
        lists: [
          {
            id: 'leaked-a',
            title: 'Stale User A List',
            description: '',
            color: 'blue',
            itemIds: ['merge-k-lists'],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });
    await pendingSyncA;

    expect(getStudyListsSnapshot().source).toBe('local');
    expect(getStudyListsSnapshot().lists.map((l) => l.title)).toEqual(['Guest Baseline']);
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).not.toContain('Stale User A List');
  });

  it('hydrates once per signed-in ownerKey across multiple subscribers without refetch storms', async () => {
    publishAccountSession({ id: 'user-a', anonymous: false });
    setSyncActive(true);
    authMock.value = {
      configured: true,
      loading: false,
      isAnonymous: false,
      userId: 'user-a',
      identityEpoch: 1,
    };
    apiMocks.fetchStudyLists.mockResolvedValue({
      ok: true,
      data: {
        lists: [
          {
            id: 'cloud-1',
            title: 'Graphs Loop',
            description: '',
            color: 'emerald',
            itemIds: ['two-sum-sorted'],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });

    function Probe() {
      useSyncedStudyLists();
      return null;
    }

    let first!: ReturnType<typeof render>;
    await act(async () => {
      first = render(createElement('div', null, createElement(Probe), createElement(Probe)));
      await Promise.resolve();
    });
    expect(apiMocks.fetchStudyLists).toHaveBeenCalledTimes(1);

    // Navigating / mounting new subscribers for the same signedInKey must NOT refetch.
    first.unmount();
    let second!: ReturnType<typeof render>;
    await act(async () => {
      second = render(
        createElement(
          'div',
          null,
          createElement(Probe),
          createElement(Probe),
          createElement(Probe),
        ),
      );
      await Promise.resolve();
    });
    expect(apiMocks.fetchStudyLists).toHaveBeenCalledTimes(1);

    // Switching to User B triggers exactly one fresh hydration for the new ownerKey.
    publishAccountSession({ id: 'user-b', anonymous: false });
    authMock.value = {
      configured: true,
      loading: false,
      isAnonymous: false,
      userId: 'user-b',
      identityEpoch: 2,
    };
    await act(async () => {
      second.rerender(createElement('div', null, createElement(Probe), createElement(Probe)));
      await Promise.resolve();
    });
    expect(apiMocks.fetchStudyLists).toHaveBeenCalledTimes(2);
  });

  it('re-hydrates Free/Starter accounts when setMarksSyncActive(true) resolves asynchronously and never falls back to guest localStorage on cloud create failure', async () => {
    await createStudyList({ title: 'Guest Only', itemIds: ['two-sum-sorted'] });
    const savedGuestRaw = localStorage.getItem(LOCAL_STORAGE_KEY);

    publishAccountSession({ id: 'free-user', anonymous: false });
    authMock.value = {
      configured: true,
      loading: false,
      isAnonymous: false,
      userId: 'free-user',
      identityEpoch: 1,
    };
    apiMocks.fetchStudyLists.mockResolvedValueOnce({
      ok: true,
      data: {
        lists: [
          {
            id: 'free-cloud-1',
            title: 'Free Tier Cloud List',
            description: '',
            color: 'blue',
            itemIds: ['lru-cache-core'],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });

    function Probe() {
      useSyncedStudyLists();
      return null;
    }

    // Mount before setMarksSyncActive(true) has resolved (active === false, marksActive === false).
    await act(async () => {
      render(createElement(Probe));
      await Promise.resolve();
    });
    expect(apiMocks.fetchStudyLists).toHaveBeenCalledTimes(0);

    // Async marks-sync activation must notify subscribers and trigger cloud hydration.
    await act(async () => {
      setMarksSyncActive(true);
      await Promise.resolve();
    });
    expect(apiMocks.fetchStudyLists).toHaveBeenCalledTimes(1);
    expect(getStudyListsSnapshot().source).toBe('cloud');
    expect(getStudyListsSnapshot().lists.map((l) => l.title)).toEqual(['Free Tier Cloud List']);

    // Failed cloud createStudyListApi must return null rather than falling back to local-list-* / localStorage.
    apiMocks.createStudyListApi.mockResolvedValueOnce({ ok: false, status: 500 });
    const failed = await createStudyList({ title: 'Should Not Leak Locally' });
    expect(failed).toBeNull();
    expect(getStudyListsSnapshot().lists.map((l) => l.title)).toEqual(['Free Tier Cloud List']);
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBe(savedGuestRaw);
  });

  it('rolls back optimistic cloud update, item toggle, and delete when the API fails or throws', async () => {
    publishAccountSession({ id: 'user-r', anonymous: false });
    setMarksSyncActive(true);
    const original: StudyListRecord = {
      id: 'cloud-r-1',
      title: 'Original Title',
      description: 'Keep me',
      color: 'blue',
      itemIds: ['prep-arrays-two-sum'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    apiMocks.fetchStudyLists.mockResolvedValueOnce({ ok: true, data: { lists: [original] } });
    await syncStudyLists(false, 'user-r:1');

    // Failed update rolls back title and color and returns null.
    apiMocks.updateStudyListApi.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });
    expect(await updateStudyList('cloud-r-1', { title: 'Renamed', color: 'rose' })).toBeNull();
    expect(getStudyListsSnapshot().lists[0]).toMatchObject({
      title: 'Original Title',
      color: 'blue',
    });

    // Thrown item toggle rolls back itemIds and returns null.
    apiMocks.mutateStudyListItemApi.mockRejectedValueOnce(new Error('network down'));
    expect(await toggleStudyListItem('cloud-r-1', 'binary-search', 'add')).toBeNull();
    expect(getStudyListsSnapshot().lists[0]?.itemIds).toEqual(['prep-arrays-two-sum']);

    // Failed delete restores the removed list at its original position and returns false.
    apiMocks.deleteStudyListApi.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });
    expect(await deleteStudyList('cloud-r-1')).toBe(false);
    expect(getStudyListsSnapshot().lists.map((l) => l.id)).toEqual(['cloud-r-1']);
  });

  it('rolls back only the failed item delta without clobbering a concurrent toggle', async () => {
    publishAccountSession({ id: 'user-c', anonymous: false });
    setMarksSyncActive(true);
    const original: StudyListRecord = {
      id: 'cloud-c-1',
      title: 'Concurrent',
      description: '',
      color: 'blue',
      itemIds: ['item-a'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    apiMocks.fetchStudyLists.mockResolvedValueOnce({ ok: true, data: { lists: [original] } });
    await syncStudyLists(false, 'user-c:1');

    let rejectB!: (err: Error) => void;
    let resolveC!: (val: { ok: boolean; data: { list: StudyListRecord } }) => void;
    apiMocks.mutateStudyListItemApi
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectB = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveC = resolve;
          }),
      );

    const pendingB = toggleStudyListItem('cloud-c-1', 'item-b', 'add');
    const pendingC = toggleStudyListItem('cloud-c-1', 'item-c', 'add');
    expect(getStudyListsSnapshot().lists[0]?.itemIds).toEqual(['item-a', 'item-b', 'item-c']);

    rejectB(new Error('network down'));
    expect(await pendingB).toBeNull();
    expect(getStudyListsSnapshot().lists[0]?.itemIds).toEqual(['item-a', 'item-c']);

    resolveC({
      ok: true,
      data: {
        list: { ...original, itemIds: ['item-a', 'item-c'], updatedAt: '2026-01-02T00:00:00.000Z' },
      },
    });
    await pendingC;
    expect(getStudyListsSnapshot().lists[0]?.itemIds).toEqual(['item-a', 'item-c']);
  });
});
