/**
 * @vitest-environment happy-dom
 *
 * A watch-only spectator holds the room's document like everyone else; frame
 * comments must refuse its writes the way canvas comment pins do.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { useFrameComments } from './useFrameComments';
import { readFrameComments } from './yjs/yjsFrameComments';
import { MAX_COMMENT_CHARS } from './state/useCommentState';

const mocks = vi.hoisted(() => ({
  doc: null as unknown,
  role: 'guest' as string,
  locked: false,
  solo: false,
  auth: null as { userId: string | null; isAnonymous: boolean } | null,
}));

vi.mock('./canvasCollabContext', () => ({
  useCanvasCollabOptional: () =>
    mocks.solo
      ? null
      : {
          room: 'ROOM1234',
          session: { kind: 'collab', interviewRuntime: { locked: mocks.locked } },
          role: mocks.role,
          isHost: mocks.role === 'host',
          self: { id: `${mocks.role}-1`, name: 'Ada' },
        },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));

vi.mock('./yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc }),
}));

describe('useFrameComments in a live room', () => {
  beforeEach(() => {
    mocks.doc = new Y.Doc();
    mocks.locked = false;
    mocks.solo = false;
  });

  it('writes a seated guest comment into the shared document', () => {
    mocks.role = 'guest';
    const { result } = renderHook(() => useFrameComments('two-sum'));
    expect(result.current.canComment).toBe(true);
    act(() => result.current.addComment({ frameIndex: 0, body: 'check mid' }));
    expect(readFrameComments(mocks.doc as Y.Doc, 'two-sum')).toHaveLength(1);
  });

  it('caps a pasted body before it reaches the shared document', () => {
    mocks.role = 'guest';
    const { result } = renderHook(() => useFrameComments('two-sum'));
    act(() => result.current.addComment({ frameIndex: 0, body: 'x'.repeat(50_000) }));
    const [stored] = readFrameComments(mocks.doc as Y.Doc, 'two-sum');
    expect(stored!.body).toHaveLength(MAX_COMMENT_CHARS);
  });

  it('refuses a spectator', () => {
    mocks.role = 'spectator';
    const { result } = renderHook(() => useFrameComments('two-sum'));
    expect(result.current.mode).toBe('shared');
    expect(result.current.canComment).toBe(false);
    act(() => result.current.addComment({ frameIndex: 0, body: 'drive-by' }));
    expect(readFrameComments(mocks.doc as Y.Doc, 'two-sum')).toEqual([]);
  });

  it('refuses a guest while the host has the board locked, but not the host', () => {
    mocks.locked = true;
    mocks.role = 'guest';
    const guest = renderHook(() => useFrameComments('two-sum'));
    expect(guest.result.current.canComment).toBe(false);
    act(() => guest.result.current.addComment({ frameIndex: 0, body: 'while locked' }));
    expect(readFrameComments(mocks.doc as Y.Doc, 'two-sum')).toEqual([]);
    guest.unmount();

    mocks.role = 'host';
    const host = renderHook(() => useFrameComments('two-sum'));
    expect(host.result.current.canComment).toBe(true);
    act(() => host.result.current.addComment({ frameIndex: 0, body: 'host note' }));
    expect(readFrameComments(mocks.doc as Y.Doc, 'two-sum')).toHaveLength(1);
  });
});

describe('useFrameComments solo', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.doc = null;
    mocks.solo = true;
  });

  it('keeps one account’s private frame notes from the next account and from guests', () => {
    mocks.auth = { userId: 'user-a', isAnonymous: false };
    const a = renderHook(() => useFrameComments('two-sum'));
    expect(a.result.current.mode).toBe('local');
    act(() => a.result.current.addComment({ frameIndex: 0, body: 'my private hint' }));
    expect(a.result.current.comments).toHaveLength(1);
    a.unmount();

    mocks.auth = { userId: 'user-b', isAnonymous: false };
    expect(renderHook(() => useFrameComments('two-sum')).result.current.comments).toEqual([]);

    mocks.auth = { userId: 'guest-1', isAnonymous: true };
    expect(renderHook(() => useFrameComments('two-sum')).result.current.comments).toEqual([]);

    mocks.auth = { userId: 'user-a', isAnonymous: false };
    expect(renderHook(() => useFrameComments('two-sum')).result.current.comments).toHaveLength(1);
  });
});
