import { useCallback, useMemo, useRef, useState } from 'react';
import type { SessionMeta } from '@/lib/session/types';
import type { Peer, Role } from '@/surfaces/collaboration/realtime';
import {
  CANVAS_TAG,
  type CanvasComment,
  type CanvasCommentReply,
  type CanvasOp,
  type EditOp,
} from '../protocol/collabProtocol';
import { yjsCanvasGraphEnabled } from '../yjs/yjsConfig';

/**
 * Longest comment, reply or frame comment body. Bodies go straight into the
 * room's shared document, so one pasted log could push it past the relay's
 * document ceiling and stop every later edit persisting.
 */
export const MAX_COMMENT_CHARS = 4000;

/** A comment body as stored: trimmed and capped at {@link MAX_COMMENT_CHARS}. */
export function commentBody(text: string): string {
  return text.trim().slice(0, MAX_COMMENT_CHARS).trim();
}

/**
 * Whether a seat may write to the comment layer: watch-only spectators may not,
 * and neither may a guest while the host has the board locked. The relay opens
 * a locked guest's document read-only (an interview refuses it a token), so a
 * pin written then stayed on that device while it looked posted.
 */
export function canWriteComments(role: Role | null | undefined, locked = false): boolean {
  if (role === 'spectator') return false;
  return !locked || role === 'host' || role == null;
}

/**
 * What a peer's comments are stamped with: the stable id the room server puts
 * in the roster (its profile id), else its connection id. The connection id
 * restarts at c1 with the room server, so keyed on it a newcomer inherited an
 * old comment's Delete and its real author lost it after any reconnect.
 */
export function peerAuthorId(peer: Pick<Peer, 'id' | 'pid'>): string {
  return peer.pid || peer.id;
}

/** Whether `self` wrote a comment (see {@link peerAuthorId}). */
export function isCommentAuthor(self: Peer | null | undefined, authorId: string): boolean {
  return !!self && peerAuthorId(self) === authorId;
}

/**
 * The name to show for a comment's author: the room roster's, when the author
 * is in the room, since the stored name is whatever the writer's client put
 * there (on the Yjs path nothing checks it).
 */
export function commentAuthorName(
  authorId: string,
  storedName: string,
  roster: readonly Peer[],
): string {
  return roster.find((peer) => peerAuthorId(peer) === authorId)?.name || storedName;
}

/** The host has locked a room's board: guests only look until it is unlocked. */
export function commentsLockedIn(
  session: Pick<SessionMeta, 'kind' | 'interviewRuntime'> | null | undefined,
): boolean {
  return !!session && session.kind !== 'solo' && !!session.interviewRuntime?.locked;
}

/**
 * Canvas comment threads. Writes apply optimistically and are relayed as edit
 * ops; the host folds guest intents back in via the doc snapshot.
 */
export function useCommentState({
  self,
  role,
  locked = false,
  emit,
}: {
  self: Peer | null;
  /** The seat's role; a spectator's writes are refused here, on every transport. */
  role?: Role | null;
  /** The host has the board locked ({@link commentsLockedIn}). */
  locked?: boolean;
  emit: (op: CanvasOp) => void;
}) {
  const [comments, setComments] = useState<CanvasComment[]>([]);
  const seqRef = useRef(0);
  const nextCommentId = useCallback(
    () => `c${Date.now().toString(36)}${(seqRef.current++).toString(36)}`,
    [],
  );
  // The relay path already drops a spectator's ops in `emit` and on the host;
  // the Yjs path syncs the local array straight into the shared document, so
  // the local write itself has to be refused.
  const effectiveRole = role ?? self?.role;
  const canWrite = canWriteComments(effectiveRole, locked);

  const emitEdit = useCallback(
    (op: EditOp) => {
      if (yjsCanvasGraphEnabled()) return;
      emit(op);
    },
    [emit],
  );

  const addComment = useCallback(
    (x: number, y: number, text: string) => {
      const body = commentBody(text);
      if (!body || !self || !canWrite) return;
      const comment: CanvasComment = {
        id: nextCommentId(),
        authorId: peerAuthorId(self),
        authorName: self.name,
        text: body,
        x,
        y,
        at: Date.now(),
        resolved: false,
        replies: [],
      };
      setComments((cs) => [...cs, comment]);
      emitEdit({ [CANVAS_TAG]: 'comment-add', comment });
    },
    [self, canWrite, emitEdit, nextCommentId],
  );

  const replyComment = useCallback(
    (id: string, text: string) => {
      const body = commentBody(text);
      if (!body || !self || !canWrite) return;
      const reply: CanvasCommentReply = {
        id: nextCommentId(),
        authorId: peerAuthorId(self),
        authorName: self.name,
        text: body,
        at: Date.now(),
      };
      setComments((cs) =>
        cs.map((c) => (c.id === id ? { ...c, replies: [...c.replies, reply] } : c)),
      );
      emitEdit({ [CANVAS_TAG]: 'comment-reply', id, reply });
    },
    [self, canWrite, emitEdit, nextCommentId],
  );

  const resolveComment = useCallback(
    (id: string, resolved: boolean) => {
      if (!canWrite) return;
      setComments((cs) => cs.map((c) => (c.id === id ? { ...c, resolved } : c)));
      emitEdit({ [CANVAS_TAG]: 'comment-resolve', id, resolved });
    },
    [canWrite, emitEdit],
  );

  const removeComment = useCallback(
    (id: string) => {
      if (!canWrite) return;
      const mayRemoveAny = effectiveRole === 'host' || effectiveRole == null;
      // Decided from the rendered list, not inside the state updater: React may
      // defer an updater to render time, so a flag set in it was still false
      // here and the removal never reached the relay.
      const target = comments.find((c) => c.id === id);
      if (!target) return;
      if (!mayRemoveAny && !isCommentAuthor(self, target.authorId)) return;
      setComments((cs) => cs.filter((c) => c.id !== id));
      emitEdit({ [CANVAS_TAG]: 'comment-remove', id });
    },
    [canWrite, effectiveRole, self, comments, emitEdit],
  );

  // Memoized so the provider's context value stays referentially stable.
  return useMemo(
    () => ({ comments, setComments, addComment, replyComment, resolveComment, removeComment }),
    [comments, addComment, replyComment, resolveComment, removeComment],
  );
}
