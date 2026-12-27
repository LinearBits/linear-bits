import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useBoard } from '@/surfaces/collaboration/board';
import { MessageSquarePlusIcon, XIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chordHint } from '@/lib/utils/keyboard';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { useCanvasCollab } from './CanvasCollabProvider';
import { setCommentPlacing, useCommentPlacing } from './commentPlacement';
import { canWriteComments, commentsLockedIn, MAX_COMMENT_CHARS } from './state/useCommentState';

interface Draft {
  /** Screen-space position within the flow container, for the composer box. */
  sx: number;
  sy: number;
  /** Flow-space anchor stored on the comment. */
  fx: number;
  fy: number;
}

/**
 * Comment authoring, rendered as a ReactFlow child (screen space). A toggle
 * enters placement mode; the next click on the pane drops a composer whose text
 * becomes a pinned comment. Pins themselves are drawn by CanvasCollabOverlays.
 * Renders nothing outside a session.
 */
export const CommentLayer = memo(function CommentLayer({
  toggleInToolbar = false,
}: {
  /** The canvas toolbar owns the Comment button, so skip the corner toggle. */
  toggleInToolbar?: boolean;
}) {
  const runtime = useAppRuntime();
  const { isCollaborating, role, session, addComment } = useCanvasCollab();
  const { screenToFlowPosition } = useBoard();
  const sharedPlacing = useCommentPlacing();
  const [localPlacing, setLocalPlacing] = useState(false);
  const placing = toggleInToolbar ? sharedPlacing : localPlacing;
  const setSharedPlacing = useCallback(
    (next: boolean) => setCommentPlacing(runtime, next),
    [runtime],
  );
  const setPlacing = toggleInToolbar ? setSharedPlacing : setLocalPlacing;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const placeRef = useRef<HTMLDivElement>(null);
  const canComment = isCollaborating && canWriteComments(role, commentsLockedIn(session));

  // Move focus onto the placement surface so keyboard users can drop a comment.
  useEffect(() => {
    if (!placing) return;
    setDraft(null);
    placeRef.current?.focus();
  }, [placing]);

  useEffect(() => {
    if (toggleInToolbar && !canComment) setCommentPlacing(runtime, false);
  }, [runtime, toggleInToolbar, canComment]);

  useEffect(() => {
    if (!toggleInToolbar) return;
    return () => setCommentPlacing(runtime, false);
  }, [runtime, toggleInToolbar]);

  const placeAt = useCallback(
    (clientX: number, clientY: number, rect: DOMRect) => {
      const flow = screenToFlowPosition({ x: clientX, y: clientY });
      const width = 224;
      const height = 148;
      const pad = 8;
      const maxLeft = Math.max(pad, rect.width - width - pad);
      const maxTop = Math.max(pad, rect.height - height - pad);
      setPlacing(false);
      setDraft({
        sx: Math.min(Math.max(pad, clientX - rect.left), maxLeft),
        sy: Math.min(Math.max(pad, clientY - rect.top), maxTop),
        fx: flow.x,
        fy: flow.y,
      });
      setText('');
    },
    [screenToFlowPosition, setPlacing],
  );

  const place = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      placeAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    },
    [placeAt],
  );

  // Keyboard fallback: drop the composer at the centre of the canvas.
  const placeAtCenter = useCallback(() => {
    const rect = placeRef.current?.getBoundingClientRect();
    if (!rect) return;
    placeAt(rect.left + rect.width / 2, rect.top + rect.height / 2, rect);
  }, [placeAt]);

  const submit = useCallback(() => {
    if (draft && text.trim()) addComment(draft.fx, draft.fy, text);
    setDraft(null);
    setText('');
  }, [addComment, draft, text]);

  // A spectator's relay comment was dropped by the host and vanished on the
  // next envelope; on Yjs it would have landed. Neither should offer the tool.
  if (!canComment) return null;

  return (
    <>
      {toggleInToolbar ? null : (
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setPlacing(!placing);
            setDraft(null);
          }}
          aria-label={placing ? 'Cancel comment' : 'Add a comment'}
          aria-pressed={placing}
          className={cn(
            'absolute bottom-2 left-2 z-[6] inline-flex items-center gap-1 border border-edge px-2 py-1 shadow-[var(--shadow-md)] transition-colors',
            'comment-layer-toggle',
            chromeText.sm,
            RADIUS_CTRL,
            placing
              ? 'bg-accent text-[var(--accent-contrast)]'
              : 'bg-panel text-ink2 hover:text-accent',
          )}
        >
          <MessageSquarePlusIcon className="h-3.5 w-3.5" />
          {placing ? 'Click canvas…' : 'Comment'}
        </button>
      )}

      {placing && (
        <div
          ref={placeRef}
          role="button"
          tabIndex={0}
          aria-label="Place a comment: click the canvas, or press Enter to drop one at the center"
          className="comment-layer-placement absolute inset-0 z-[6] cursor-crosshair outline-none"
          onClick={place}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              placeAtCenter();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setPlacing(false);
            }
          }}
        />
      )}

      {draft && (
        <div
          className="comment-composer nowheel nodrag absolute z-[7] w-56 overflow-hidden rounded-[var(--radius)] border border-edge bg-panel shadow-[var(--shadow-xl)]"
          style={{ left: draft.sx, top: draft.sy }}
        >
          <div className="comment-composer__header flex items-center justify-between border-b border-edge px-2 py-1">
            <span className={cn(chromeText.tight, 'font-medium text-ink3')}>New comment</span>
            <Tooltip label="Discard">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setDraft(null)}
                aria-label="Discard"
                className="comment-composer__close text-ink3 hover:text-ink"
              >
                <XIcon className="h-3 w-3" />
              </button>
            </Tooltip>
          </div>
          <textarea
            autoFocus
            aria-label="Comment"
            maxLength={MAX_COMMENT_CHARS}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
              if (e.key === 'Escape') setDraft(null);
            }}
            placeholder={`Leave a comment… (${chordHint('⌘⏎')} to post)`}
            className={cn(
              'comment-composer__textarea h-16 w-full resize-none bg-panel px-2 py-1.5 text-ink outline-none placeholder:text-ink3',
              chromeText.sm,
            )}
          />
          <div className="comment-composer__footer flex justify-end border-t border-edge bg-panel2 px-1.5 py-1">
            <button
              tabIndex={0}
              type="button"
              onClick={submit}
              disabled={!text.trim()}
              className={cn(
                'px-2 py-0.5 font-medium transition-colors disabled:opacity-40',
                'comment-composer__post',
                chromeText.tight,
                RADIUS_CTRL,
                'bg-accent text-[var(--accent-contrast)] hover:bg-accent/90',
              )}
            >
              Post
            </button>
          </div>
        </div>
      )}
    </>
  );
});
