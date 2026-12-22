import { subscribeViewportRaf } from '@/lib/performance/animationFrameScheduler';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, MessageSquareIcon, SendIcon, Trash2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { useCanvasCollab } from './CanvasCollabProvider';
import type { CanvasComment } from './protocol/collabProtocol';
import type { Peer } from '@/surfaces/collaboration/realtime';
import {
  canWriteComments,
  commentAuthorName,
  commentsLockedIn,
  isCommentAuthor,
  MAX_COMMENT_CHARS,
} from './state/useCommentState';
import { isImeComposing } from '@/lib/utils/keyboard';

/** Event dispatched by side-dock comments feeds to open a specific pin on CanvasStage. */
export const REVEAL_CANVAS_COMMENT_EVENT = 'linear-canvas:reveal-comment';

/** What every pin shares, read once by {@link CollabCommentsLayer}. */
interface CommentPinShared {
  self: Peer | null;
  roster: readonly Peer[];
  /**
   * A watch-only spectator, or a guest on a locked board, reads the thread;
   * reply, resolve and delete are refused in useCommentState too, so the
   * controls are not shown at all.
   */
  canWrite: boolean;
  replyComment: (id: string, text: string) => void;
  resolveComment: (id: string, resolved: boolean) => void;
  removeComment: (id: string) => void;
}

/**
 * A comment pin + click-to-open popover. Interactive within a non-interactive
 * layer. Takes what it shares with the other pins as props: each pin reading
 * the collab context re-rendered every pin on the board for any comment,
 * roster or session change.
 */
const CommentPin = memo(function CommentPin({
  comment,
  shared,
}: {
  comment: CanvasComment;
  shared: CommentPinShared;
}) {
  const { self, roster, canWrite, replyComment, resolveComment, removeComment } = shared;
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);
  const isAuthor = isCommentAuthor(self, comment.authorId);

  const submitReply = () => {
    const text = reply.trim();
    if (!text) return;
    replyComment(comment.id, text);
    setReply('');
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 256;
      const height = 240;
      const pad = 8;
      let left = rect.right + 8;
      let top = rect.top;
      if (left + width > window.innerWidth - pad) left = rect.left - width - 8;
      if (left < pad) left = pad;
      if (top + height > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - pad - height);
      }
      if (top < pad) top = pad;
      setBox((current) =>
        current && current.top === top && current.left === left ? current : { top, left },
      );
    };
    place();
    return subscribeViewportRaf(place, true);
  }, [open, comment.x, comment.y]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  // Allow the side dock's comments feed to reveal and focus a specific comment pin.
  useEffect(() => {
    const onReveal = (event: Event) => {
      const id = (event as CustomEvent<{ commentId?: string }>).detail?.commentId;
      if (id === comment.id) setOpen(true);
    };
    window.addEventListener(REVEAL_CANVAS_COMMENT_EVENT, onReveal);
    return () => window.removeEventListener(REVEAL_CANVAS_COMMENT_EVENT, onReveal);
  }, [comment.id]);

  return (
    <div className="comment-pin absolute" style={{ left: comment.x, top: comment.y, zIndex: 50 }}>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'pointer-events-auto grid h-6 w-6 place-items-center rounded-full rounded-bl-none border border-edge text-white shadow-[var(--shadow-md)] transition-transform hover:scale-110',
          'comment-pin__trigger',
          comment.resolved && 'opacity-50',
        )}
        style={{ background: comment.resolved ? 'var(--ink3)' : 'var(--accent)' }}
        aria-label={comment.resolved ? 'Resolved comment' : 'Comment'}
        aria-expanded={open}
      >
        <MessageSquareIcon className="h-3 w-3" />
      </button>

      {open && box
        ? createPortal(
            <div
              ref={popoverRef}
              className={cn(
                'nowheel nodrag pointer-events-auto w-64 overflow-hidden rounded-[var(--radius)] border border-edge bg-panel shadow-[var(--shadow-xl)]',
                'comment-pin__popover',
                comment.resolved && 'opacity-80',
              )}
              style={{ position: 'fixed', top: box.top, left: box.left, zIndex: 80 }}
            >
              <div className="comment-pin__body flex flex-col gap-1.5 p-2.5">
                <div className="comment-pin__head flex items-baseline justify-between gap-2">
                  <span className={cn(chromeText.sm, 'font-semibold text-ink')}>
                    {commentAuthorName(comment.authorId, comment.authorName, roster)}
                  </span>
                  {comment.resolved && (
                    <span className={cn(chromeText.tight, 'text-good')}>Resolved</span>
                  )}
                </div>
                <p className={cn(chromeText.sm, 'break-words text-ink2')}>{comment.text}</p>

                {comment.replies.length > 0 && (
                  <div className="comment-pin__replies mt-1 flex flex-col gap-1.5 border-t border-edge pt-1.5">
                    {comment.replies.map((r) => (
                      <div key={r.id} className="flex flex-col gap-0.5">
                        <span className={cn(chromeText.tight, 'font-medium text-ink3')}>
                          {commentAuthorName(r.authorId, r.authorName, roster)}
                        </span>
                        <p className={cn(chromeText.sm, 'break-words text-ink2')}>{r.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canWrite ? (
                <div className="comment-pin__reply flex items-center gap-1 border-t border-edge bg-panel2 p-1.5">
                  <input
                    aria-label="Reply"
                    maxLength={MAX_COMMENT_CHARS}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isImeComposing(e)) {
                        e.preventDefault();
                        submitReply();
                      }
                    }}
                    placeholder="Reply…"
                    className={cn(
                      'min-w-0 flex-1 border border-edge bg-panel px-1.5 py-1 text-ink outline-none placeholder:text-ink3 focus:border-accent',
                      'comment-pin__input',
                      chromeText.sm,
                      RADIUS_CTRL,
                    )}
                  />
                  <Tooltip label="Send reply">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={submitReply}
                      aria-label="Send reply"
                      className={cn(
                        'grid h-6 w-6 shrink-0 place-items-center text-ink3 transition-colors hover:text-accent',
                        'comment-pin__send',
                        RADIUS_CTRL,
                      )}
                    >
                      <SendIcon className="h-3 w-3" />
                    </button>
                  </Tooltip>
                </div>
              ) : null}

              {canWrite ? (
                <div className="comment-pin__footer flex items-center justify-end gap-1 border-t border-edge px-1.5 py-1">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => resolveComment(comment.id, !comment.resolved)}
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-0.5 text-ink3 transition-colors hover:text-good',
                      chromeText.tight,
                      RADIUS_CTRL,
                    )}
                  >
                    <CheckIcon className="h-3 w-3" />
                    {comment.resolved ? 'Reopen' : 'Resolve'}
                  </button>
                  {isAuthor && (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => removeComment(comment.id)}
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 text-ink3 transition-colors hover:text-bad',
                        chromeText.tight,
                        RADIUS_CTRL,
                      )}
                    >
                      <Trash2Icon className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});

export const CollabCommentsLayer = memo(function CollabCommentsLayer() {
  const {
    comments,
    self,
    role,
    session,
    players,
    spectators,
    replyComment,
    resolveComment,
    removeComment,
  } = useCanvasCollab();
  // The write callbacks change identity with the comment list (removeComment
  // reads it); held in a ref so a change to one thread re-renders only its pin.
  const actionsRef = useRef({ replyComment, resolveComment, removeComment });
  actionsRef.current = { replyComment, resolveComment, removeComment };
  const canWrite = canWriteComments(role ?? self?.role, commentsLockedIn(session));
  const shared = useMemo<CommentPinShared>(
    () => ({
      self,
      roster: [...players, ...spectators],
      canWrite,
      replyComment: (id, text) => actionsRef.current.replyComment(id, text),
      resolveComment: (id, resolved) => actionsRef.current.resolveComment(id, resolved),
      removeComment: (id) => actionsRef.current.removeComment(id),
    }),
    [self, players, spectators, canWrite],
  );
  return (
    <>
      {comments.map((comment) => (
        <CommentPin key={`comment-${comment.id}`} comment={comment} shared={shared} />
      ))}
    </>
  );
});
