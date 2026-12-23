// @vitest-environment happy-dom
import { createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { OrbitSnapshot } from '@/platform';

const mocks = vi.hoisted(() => ({
  auth: {
    loading: false,
    userId: 'me' as string | null,
    isAnonymous: false,
    identityEpoch: 1,
    profile: { display_name: 'Me', avatar_seed: 'seed' },
    ensureSignedInAccount: vi.fn(async () => 'me' as string | null),
  },
  openAuthDialog: vi.fn(),
  fetchOrbit: vi.fn(),
  setOrbitReaction: vi.fn(),
  clearOrbitReaction: vi.fn(),
  postOrbitComment: vi.fn(),
  editOrbitComment: vi.fn(),
  deleteOrbitComment: vi.fn(),
  listOrbitComments: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: mocks.openAuthDialog }));
vi.mock('@/platform', () => ({
  fetchOrbit: mocks.fetchOrbit,
  setOrbitReaction: mocks.setOrbitReaction,
  clearOrbitReaction: mocks.clearOrbitReaction,
  postOrbitComment: mocks.postOrbitComment,
  editOrbitComment: mocks.editOrbitComment,
  deleteOrbitComment: mocks.deleteOrbitComment,
  listOrbitComments: mocks.listOrbitComments,
}));

import { orbitEntry, resetOrbitStoreForTests } from './orbitStore';
import { useOrbit } from './useOrbit';

const snapshotFor = (entityId: string): OrbitSnapshot => ({
  entityType: 'item',
  entityId,
  levels: [
    { reaction: 'locks-in', count: 0 },
    { reaction: 'over-the-top', count: 2 },
    { reaction: 'hard-to-picture', count: 0 },
  ],
  electrons: [],
  overflow: {},
  mine: null,
  comments: [],
  nextBefore: null,
  nextBeforeId: null,
  commentCount: 0,
  canModerate: false,
});

let runtime = createTestRuntime();
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
  resetOrbitStoreForTests(runtime);
  vi.clearAllMocks();
  mocks.fetchOrbit.mockImplementation(async (_type: string, id: string) => ({
    ok: true,
    status: 200,
    data: snapshotFor(id),
  }));
});

afterEach(() => cleanup());

describe('useOrbit', () => {
  it('draws the reaction optimistically and keeps the server answer', async () => {
    mocks.setOrbitReaction.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        levels: [
          { reaction: 'locks-in', count: 1 },
          { reaction: 'over-the-top', count: 2 },
          { reaction: 'hard-to-picture', count: 0 },
        ],
        mine: 'locks-in',
      },
    });
    const { result } = renderHook(() => useOrbit('item', 'two-sum'), { wrapper });
    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    await act(() => result.current.react('locks-in'));
    expect(result.current.snapshot?.mine).toBe('locks-in');
    expect(result.current.snapshot?.electrons[0]?.profileId).toBe('me');
    expect(result.current.busy).toBeNull();
  });

  it('rolls back a failed reaction on the first entity after the host moved on', async () => {
    let resolveWrite: (value: { ok: false; status: number; error: string }) => void = () => {};
    mocks.setOrbitReaction.mockReturnValue(
      new Promise((resolve) => {
        resolveWrite = resolve;
      }),
    );
    const { result, rerender } = renderHook(({ id }) => useOrbit('item', id), {
      initialProps: { id: 'two-sum' },
      wrapper,
    });
    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    let write: Promise<void> = Promise.resolve();
    act(() => {
      write = result.current.react('locks-in');
    });
    await waitFor(() =>
      expect(orbitEntry(runtime, 'item', 'two-sum').snapshot?.mine).toBe('locks-in'),
    );

    rerender({ id: 'three-sum' });
    await waitFor(() => expect(result.current.snapshot?.entityId).toBe('three-sum'));
    await act(async () => {
      resolveWrite({ ok: false, status: 500, error: 'boom' });
      await write;
    });

    // The fake reaction is not left in the first problem's cache.
    await waitFor(() => expect(orbitEntry(runtime, 'item', 'two-sum').snapshot?.mine).toBeNull());
    expect(mocks.fetchOrbit).toHaveBeenCalledWith('item', 'two-sum');
    // The new problem's panel shows no error from the old write.
    expect(result.current.writeError).toBeNull();
  });

  it('files a comment the server took on the first entity after the host moved on', async () => {
    const comment = {
      id: 'c1',
      entityType: 'item' as const,
      entityId: 'two-sum',
      author: { profileId: 'me', displayName: 'Me', avatarSeed: 'seed' },
      reaction: null,
      body: 'Hash the complement',
      createdAt: '2026-11-11T00:00:00Z',
      editedAt: null,
      mine: true,
    };
    let resolvePost: (value: unknown) => void = () => {};
    mocks.postOrbitComment.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }),
    );
    const { result, rerender } = renderHook(({ id }) => useOrbit('item', id), {
      initialProps: { id: 'two-sum' },
      wrapper,
    });
    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    let post: Promise<string | null> = Promise.resolve(null);
    act(() => {
      post = result.current.postComment('Hash the complement');
    });
    await waitFor(() => expect(mocks.postOrbitComment).toHaveBeenCalled());

    rerender({ id: 'three-sum' });
    await waitFor(() => expect(result.current.snapshot?.entityId).toBe('three-sum'));
    await act(async () => {
      resolvePost({
        ok: true,
        status: 201,
        data: { comment, levels: snapshotFor('two-sum').levels, mine: null },
      });
      await post;
    });

    const cached = orbitEntry(runtime, 'item', 'two-sum').snapshot;
    expect(cached?.comments.map((row) => row.id)).toEqual(['c1']);
    expect(cached?.commentCount).toBe(1);
    expect(result.current.snapshot?.comments).toEqual([]);
    expect(result.current.busy).toBeNull();
  });
});
