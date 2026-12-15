/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Peer } from '@/surfaces/collaboration/realtime';
import {
  commentAuthorName,
  isCommentAuthor,
  MAX_COMMENT_CHARS,
  useCommentState,
} from './useCommentState';

const yjsGraph = vi.hoisted(() => ({ enabled: true }));
vi.mock('../yjs/yjsConfig', () => ({ yjsCanvasGraphEnabled: () => yjsGraph.enabled }));

const member: Peer = { id: 'c1', name: 'Ada', role: 'guest', pid: 'profile-ada' };

describe('comment size', () => {
  it('caps a pasted comment and reply before they reach the shared document', () => {
    const { result } = renderHook(() =>
      useCommentState({ self: member, role: 'guest', emit: vi.fn() }),
    );
    const log = 'x'.repeat(MAX_COMMENT_CHARS * 3);
    act(() => result.current.addComment(1, 2, log));
    const [comment] = result.current.comments;
    expect(comment!.text).toHaveLength(MAX_COMMENT_CHARS);
    act(() => result.current.replyComment(comment!.id, log));
    expect(result.current.comments[0]!.replies[0]!.text).toHaveLength(MAX_COMMENT_CHARS);
  });
});

describe('comment authorship', () => {
  it('stamps a comment and a reply with the stable id the server gave, not the connection id', () => {
    const { result } = renderHook(() =>
      useCommentState({ self: member, role: 'guest', emit: vi.fn() }),
    );
    act(() => result.current.addComment(1, 2, 'hello'));
    const [comment] = result.current.comments;
    expect(comment!.authorId).toBe('profile-ada');
    act(() => result.current.replyComment(comment!.id, 'again'));
    expect(result.current.comments[0]!.replies[0]!.authorId).toBe('profile-ada');
  });

  it('keeps authorship across reconnects and never hands it to a recycled connection id', () => {
    // Ada reconnects under a new connection id; a newcomer is handed her old one.
    expect(isCommentAuthor({ ...member, id: 'c9' }, 'profile-ada')).toBe(true);
    expect(
      isCommentAuthor({ id: 'c1', name: 'Eve', role: 'guest', pid: 'profile-eve' }, 'profile-ada'),
    ).toBe(false);
    // A comment written under a connection id is not the newcomer's either.
    expect(
      isCommentAuthor({ id: 'c1', name: 'Eve', role: 'guest', pid: 'profile-eve' }, 'c1'),
    ).toBe(false);
    expect(isCommentAuthor(null, 'profile-ada')).toBe(false);
  });

  it("shows the roster's name for an author in the room, whatever the comment claims", () => {
    const host: Peer = { id: 'c2', name: 'Grace', role: 'host', pid: 'profile-grace' };
    expect(commentAuthorName('profile-grace', 'Interviewer', [member, host])).toBe('Grace');
    expect(commentAuthorName('profile-gone', 'Left the room', [member, host])).toBe(
      'Left the room',
    );
  });

  it('prevents a non-author guest from deleting host or peer comments while allowing authors and hosts', () => {
    const host: Peer = { id: 'c2', name: 'Grace', role: 'host', pid: 'profile-grace' };
    const intrudingGuest: Peer = { id: 'c3', name: 'Mallory', role: 'guest', pid: 'profile-mal' };
    const { result, rerender } = renderHook(
      ({ viewer, viewerRole }: { viewer: Peer; viewerRole: Peer['role'] }) =>
        useCommentState({ self: viewer, role: viewerRole, emit: vi.fn() }),
      { initialProps: { viewer: member, viewerRole: 'guest' as Peer['role'] } },
    );

    act(() => result.current.addComment(10, 20, 'Ada note'));
    const adaCommentId = result.current.comments[0]!.id;

    // Another guest may not remove Ada's comment on the Yjs path.
    rerender({ viewer: intrudingGuest, viewerRole: 'guest' });
    act(() => result.current.removeComment(adaCommentId));
    expect(result.current.comments).toHaveLength(1);

    // Ada reconnects on a new socket id (`c99`) and can still delete her own comment.
    rerender({ viewer: { ...member, id: 'c99' }, viewerRole: 'guest' });
    act(() => result.current.removeComment(adaCommentId));
    expect(result.current.comments).toHaveLength(0);

    // Host can delete any guest's comment.
    rerender({ viewer: intrudingGuest, viewerRole: 'guest' });
    act(() => result.current.addComment(5, 5, 'Guest note'));
    const guestCommentId = result.current.comments[0]!.id;
    rerender({ viewer: host, viewerRole: 'host' });
    act(() => result.current.removeComment(guestCommentId));
    expect(result.current.comments).toHaveLength(0);
  });

  it('relays an authorised removal even when another comment update is already queued', () => {
    yjsGraph.enabled = false;
    try {
      const emit = vi.fn();
      const { result } = renderHook(() => useCommentState({ self: member, role: 'guest', emit }));
      act(() => result.current.addComment(1, 2, 'mine'));
      const id = result.current.comments[0]!.id;
      emit.mockClear();
      // A queued update makes React defer the next updater to render time, so
      // a decision taken inside it is not known when removeComment returns.
      act(() => {
        result.current.setComments((cs) => [...cs]);
        result.current.removeComment(id);
      });
      expect(result.current.comments).toHaveLength(0);
      expect(emit).toHaveBeenCalledWith(expect.objectContaining({ id }));
    } finally {
      yjsGraph.enabled = true;
    }
  });
});
