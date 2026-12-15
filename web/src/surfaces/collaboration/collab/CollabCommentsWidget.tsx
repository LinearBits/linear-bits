import { useRef, useState } from 'react';
import { Check, MessageCircle, StickyNote, Trash2 } from 'lucide-react';
import { useBoard } from '@/surfaces/collaboration/board';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { useCanvasCollab } from './CanvasCollabProvider';
import {
  canWriteComments,
  commentAuthorName,
  commentsLockedIn,
  isCommentAuthor,
} from './state/useCommentState';

function CommentsBody() {
  const { self, role, session, players, spectators, comments, resolveComment, removeComment } =
    useCanvasCollab();
  const roster = [...players, ...spectators];
  const canWrite = canWriteComments(role ?? self?.role, commentsLockedIn(session));
  const { setCenter } = useBoard();
  const [filter, setFilter] = useState<'All' | 'Open' | 'Resolved'>('All');
  const activeFilter = useRef<HTMLButtonElement>(null);
  const open = comments.filter((comment) => !comment.resolved).length;
  const counts = { All: comments.length, Open: open, Resolved: comments.length - open };
  const visible = comments.filter(
    (comment) => filter === 'All' || Boolean(comment.resolved) === (filter === 'Resolved'),
  );

  if (comments.length === 0) {
    return (
      <p className={cn('collab-empty py-2 text-center text-ink3', chromeText.xs)}>
        No comments yet.
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        role="group"
        aria-label="Comment status"
        className="flex flex-wrap gap-1 rounded-md border border-edge bg-panel2 p-1"
      >
        {(['All', 'Open', 'Resolved'] as const).map((label) => (
          <button
            type="button"
            key={label}
            ref={filter === label ? activeFilter : null}
            aria-pressed={filter === label}
            onClick={() => setFilter(label)}
            className={cn(
              'flex min-h-8 flex-1 items-center justify-center gap-1 rounded px-1.5 text-xs font-medium tabular-nums focus-visible:outline-accent pointer-coarse:min-h-11',
              filter === label ? 'bg-panel text-ink shadow-sm' : 'text-ink2 hover:text-ink',
            )}
          >
            {label} <span>{counts[label]}</span>
          </button>
        ))}
      </div>
      {!canWrite ? (
        <p className="text-xs text-ink2">
          {role === 'spectator' ? 'Spectators can read comments.' : 'The host has locked comments.'}
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p
          role="status"
          className="rounded-md border border-dashed border-edge py-3 text-center text-xs text-ink2"
        >
          {filter === 'Open' ? 'No open comments.' : 'No resolved comments.'}
        </p>
      ) : null}
      <ul className="collab-comments flex flex-col gap-1.5">
        {visible.map((c) => (
          <li
            key={c.id}
            className={cn(
              'flex min-w-0 flex-col gap-1 border border-edge bg-panel p-2',
              'collab-comment-card',
              RADIUS_SHELL,
              c.resolved && 'bg-panel2/50',
            )}
          >
            <button
              type="button"
              onClick={() => void setCenter(c.x, c.y, { zoom: 1, duration: 400 })}
              className="collab-comment-card__summary flex min-h-11 min-w-0 flex-col gap-1 rounded-md text-start focus-visible:outline-accent"
            >
              <span
                className={cn(
                  'flex w-full flex-wrap items-center justify-between gap-1 font-semibold text-ink2',
                  chromeText.xs,
                )}
              >
                {commentAuthorName(c.authorId, c.authorName, roster)}
                {c.resolved ? (
                  <span className="inline-flex items-center gap-1 rounded border border-edge bg-panel px-1 font-medium text-ink2">
                    <Check aria-hidden className="size-3" />
                    Resolved
                  </span>
                ) : null}
              </span>
              <span className={cn('break-words text-ink', chromeText.sm)}>{c.text}</span>
            </button>
            <div className="collab-comment-card__actions flex flex-wrap items-center gap-1">
              {c.replies.length > 0 ? (
                <span className={cn('inline-flex items-center gap-1 text-ink3', chromeText.xs)}>
                  <MessageCircle aria-hidden className="size-3" />
                  {c.replies.length} {c.replies.length === 1 ? 'reply' : 'replies'}
                </span>
              ) : null}
              {canWrite ? (
                <button
                  type="button"
                  onClick={() => {
                    resolveComment(c.id, !c.resolved);
                    if (filter !== 'All') activeFilter.current?.focus();
                  }}
                  className={cn(
                    'ms-auto inline-flex min-h-9 items-center gap-1 px-1.5 py-0.5 font-medium transition-colors focus-visible:outline-accent pointer-coarse:min-h-11',
                    'collab-comment-card__resolve',
                    RADIUS_CTRL,
                    chromeText.xs,
                    c.resolved
                      ? 'text-ink3 hover:bg-panel2 hover:text-ink'
                      : 'text-good hover:bg-goodbg',
                  )}
                >
                  <Check className="h-3 w-3" />
                  {c.resolved ? 'Reopen' : 'Resolve'}
                </button>
              ) : null}
              {/* Authors only, matching the pin popover — the two surfaces edit the same thread. */}
              {canWrite && isCommentAuthor(self, c.authorId) ? (
                <Tooltip label="Delete comment">
                  <button
                    type="button"
                    onClick={() => removeComment(c.id)}
                    aria-label="Delete comment"
                    className={cn(
                      'grid size-9 place-items-center text-ink3 transition-colors hover:bg-badbg hover:text-bad focus-visible:outline-accent pointer-coarse:size-11',
                      'collab-comment-card__delete',
                      RADIUS_CTRL,
                    )}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </Tooltip>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CommentsBadge() {
  const { comments } = useCanvasCollab();
  const count = comments.filter((c) => !c.resolved).length;
  if (count === 0) return null;
  return <>{count}</>;
}

export const COLLAB_COMMENTS_WIDGET: CanvasWidget = {
  id: 'collab-comments',
  title: 'Comments',
  icon: <StickyNote className="h-3 w-3" />,
  tab: 'collab',
  order: 30,
  useVisible: () => useCanvasCollab().isCollaborating,
  Badge: CommentsBadge,
  Body: CommentsBody,
};
