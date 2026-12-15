/**
 * Frame comments store: Yjs when the room document is live, otherwise localStorage.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';
import { useCanvasCollabOptional } from './canvasCollabContext';
import { useYjsCollab } from './yjs/YjsCollabContext';
import {
  addFrameComment,
  buildFrameComment,
  loadFrameComments,
  type FrameComment,
} from './frameComments';
import { observeFrameComments, writeFrameComment } from './yjs/yjsFrameComments';
import { canWriteComments, commentBody, commentsLockedIn } from './state/useCommentState';

type FrameCommentsMode = 'local' | 'shared' | 'unavailable';

export interface UseFrameCommentsResult {
  comments: FrameComment[];
  mode: FrameCommentsMode;
  /** False when collaborating without a Yjs doc (would be peer-local only). */
  canComment: boolean;
  addComment: (input: {
    frameIndex: number;
    body: string;
    authorId?: string;
    authorName?: string;
  }) => void;
}

export function useFrameComments(pluginId: string): UseFrameCommentsResult {
  const collab = useCanvasCollabOptional();
  const auth = useAuthOptional();
  const { doc: yjsDoc } = useYjsCollab();
  const inRoom = !!(collab?.room || collab?.session?.sessionId);
  const shared = inRoom && !!yjsDoc;
  const mode: FrameCommentsMode = shared ? 'shared' : inRoom ? 'unavailable' : 'local';
  // Solo notes are private to the signed-in account; a guest's stay under `solo`.
  const soloKey = auth?.userId && !auth.isAnonymous ? `solo:${auth.userId}` : 'solo';
  const sessionKey = collab?.room || collab?.session?.sessionId || soloKey;
  // A watch-only spectator gets the room's document too: its comments would
  // land in the shared map for everyone, though canvas pins refuse them. A
  // guest on a locked board is read-only on the relay, so theirs never would.
  const canComment =
    mode !== 'unavailable' && canWriteComments(collab?.role, commentsLockedIn(collab?.session));

  const [comments, setComments] = useState<FrameComment[]>(() =>
    shared ? [] : loadFrameComments(pluginId, sessionKey),
  );

  // Solo / local: reload when plugin or session key changes.
  useEffect(() => {
    if (shared) return;
    if (mode === 'unavailable') {
      setComments([]);
      return;
    }
    setComments(loadFrameComments(pluginId, sessionKey));
  }, [pluginId, sessionKey, shared, mode]);

  // Collab + Yjs: observe the CRDT map.
  useEffect(() => {
    if (!shared || !yjsDoc) return;
    return observeFrameComments(yjsDoc, pluginId, setComments);
  }, [shared, yjsDoc, pluginId]);

  const addComment = useCallback(
    (input: { frameIndex: number; body: string; authorId?: string; authorName?: string }) => {
      const body = commentBody(input.body);
      if (!body || !canComment) return;
      const authorId = input.authorId ?? collab?.self?.id ?? 'local';
      const authorName =
        input.authorName ?? collab?.self?.name ?? (collab?.isHost ? 'Host' : 'You');
      if (shared && yjsDoc) {
        const comment = buildFrameComment({
          frameIndex: input.frameIndex,
          authorId,
          authorName,
          body,
        });
        writeFrameComment(yjsDoc, pluginId, comment);
        return;
      }
      setComments(
        addFrameComment(pluginId, sessionKey, {
          frameIndex: input.frameIndex,
          authorId,
          authorName,
          body,
        }),
      );
    },
    [
      canComment,
      shared,
      yjsDoc,
      pluginId,
      sessionKey,
      collab?.self?.id,
      collab?.self?.name,
      collab?.isHost,
    ],
  );

  return useMemo(
    () => ({
      comments,
      mode,
      canComment,
      addComment,
    }),
    [comments, mode, canComment, addComment],
  );
}
