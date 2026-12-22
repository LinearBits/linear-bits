import { useState } from 'react';
import {
  CheckIcon,
  EyeIcon,
  MessageSquareIcon,
  RadioIcon,
  SendIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react';
import { useBoard } from '@/surfaces/collaboration/board';
import { REVEAL_CANVAS_COMMENT_EVENT } from '@/surfaces/collaboration/collab/CanvasCollabOverlays';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  canWriteComments,
  commentAuthorName,
  commentsLockedIn,
  isCommentAuthor,
} from '@/surfaces/collaboration/collab/state/useCommentState';
import { useCollabBridgeStore } from '@/store/collab';
import { QUICK_CHAT_REACTIONS } from '@/components/chat/reactions';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

export function RightSidebarLiveTab() {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const board = useBoard();
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const [chatText, setChatText] = useState('');

  const isLive = Boolean(collab?.isCollaborating);
  const peers = presence?.peers ?? [];
  const followId = presence?.followId ?? null;
  const setFollowId = presence?.setFollowId;
  const comments = collab?.comments ?? [];
  const roster = collab ? [...(collab.players ?? []), ...(collab.spectators ?? [])] : [];
  const openComments = comments.filter((c) => !c.resolved);
  const hostFollow = Boolean(collab?.session.interviewRuntime?.hostFollow);
  const canWrite = collab
    ? canWriteComments(collab.role ?? collab.self?.role, commentsLockedIn(collab.session))
    : false;

  const viewportCenter = () => {
    const rf = board as unknown as {
      screenToFlowPosition?: (p: { x: number; y: number }) => { x: number; y: number };
    };
    if (rf.screenToFlowPosition) {
      return rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    }
    return { x: 0, y: 0 };
  };

  const sendChat = () => {
    if (!collab?.broadcastChat) return;
    collab.broadcastChat(chatText.trim());
    setChatText('');
  };

  const pingCenter = () => {
    const pt = viewportCenter();
    (collab?.broadcastPing ?? presence?.broadcastPing)?.(pt.x, pt.y);
  };

  const sendReaction = (emoji: string) => {
    const pt = viewportCenter();
    collab?.broadcastReaction?.(emoji, pt.x, pt.y);
  };

  const jumpToComment = (id: string, x: number, y: number) => {
    void board.setCenter(x, y, { zoom: 1, duration: 220 });
    window.dispatchEvent(
      new CustomEvent(REVEAL_CANVAS_COMMENT_EVENT, { detail: { commentId: id } }),
    );
  };

  const btnCls = cn(
    'inline-flex h-7 items-center justify-center gap-1 border border-edge bg-panel px-2 font-medium text-ink2 transition-colors hover:border-accent/60 hover:bg-panel2 hover:text-ink active:scale-[0.97]',
    RADIUS_CTRL,
    chromeText.xs,
  );

  return (
    <div className="flex flex-col gap-2.5 px-[var(--hpad)]">
      <div className="flex items-center justify-between gap-2 rounded-md border border-edge bg-panel2/50 px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={cn('h-2 w-2 shrink-0 rounded-full', isLive ? 'bg-good' : 'bg-ink3/50')}
            aria-hidden
          />
          <span className={cn('truncate font-medium text-ink', chromeText.xs)}>
            {isLive ? `Live · ${peers.length + 1} here` : 'Solo canvas'}
          </span>
        </div>
        <button tabIndex={0} type="button" className={btnCls} onClick={() => openHub()}>
          <SlidersHorizontalIcon className="h-3 w-3" />
          Hub
        </button>
      </div>

      {isLive && collab ? (
        <>
          <div className="grid grid-cols-2 gap-1">
            {collab.isHost ? (
              <button
                tabIndex={0}
                type="button"
                className={cn(btnCls, hostFollow && 'border-accent bg-accentbg text-accent')}
                aria-pressed={hostFollow}
                onClick={() => {
                  const next = !hostFollow;
                  collab.setHostFollow(next);
                  collab.broadcastSummon?.(next);
                }}
              >
                <UsersIcon className="h-3 w-3" />
                {hostFollow ? 'Guiding' : 'Follow me'}
              </button>
            ) : null}
            <button tabIndex={0} type="button" className={btnCls} onClick={pingCenter}>
              <RadioIcon className="h-3 w-3" />
              Ping view
            </button>
          </div>

          <section className="flex flex-col gap-1">
            <span className={cn('font-medium text-ink2', chromeText.xs)}>Cursor chat</span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={chatText}
                maxLength={140}
                onChange={(e) => setChatText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    sendChat();
                  }
                }}
                placeholder="Say something on cursor…"
                aria-label="Quick cursor chat"
                className={cn(
                  'h-7 min-w-0 flex-1 border border-edge bg-panel px-2 text-ink outline-none placeholder:text-ink3 focus:border-accent',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              />
              <button
                tabIndex={0}
                type="button"
                aria-label="Send cursor chat"
                className={cn(btnCls, 'w-7 px-0')}
                onClick={sendChat}
              >
                <SendIcon className="h-3 w-3" />
              </button>
            </div>
            <div className="flex items-center gap-0.5 pt-0.5">
              {QUICK_CHAT_REACTIONS.slice(0, 6).map((emoji) => (
                <button
                  tabIndex={0}
                  key={emoji}
                  type="button"
                  aria-label={`React ${emoji}`}
                  onClick={() => sendReaction(emoji)}
                  className={cn(
                    'grid h-7 flex-1 place-items-center text-sm transition-colors hover:bg-panel2',
                    RADIUS_CTRL,
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-1">
            <span className={cn('font-medium text-ink2', chromeText.xs)}>
              Active people ({peers.length + 1})
            </span>
            <ul className="flex flex-col gap-0.5">
              {collab.self ? (
                <li className="flex items-center gap-2 rounded px-1.5 py-1 text-ink">
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
                  <span className={cn('min-w-0 flex-1 truncate font-medium', chromeText.xs)}>
                    {collab.self.name || 'You'} <em className="not-italic text-ink3">(you)</em>
                  </span>
                </li>
              ) : null}
              {peers.map((peer) => {
                const following = followId === peer.id;
                return (
                  <li
                    key={peer.id}
                    className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-panel2/60"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: peer.color }}
                      aria-hidden
                    />
                    <span className={cn('min-w-0 flex-1 truncate text-ink2', chromeText.xs)}>
                      {peer.name}
                    </span>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setFollowId?.(following ? null : peer.id)}
                      className={cn(
                        'inline-flex h-5 items-center gap-1 rounded border px-1.5 transition-colors',
                        chromeText.tight,
                        following
                          ? 'border-accent bg-accentbg text-accent font-semibold'
                          : 'border-edge text-ink3 hover:text-ink',
                      )}
                    >
                      <EyeIcon className="h-2.5 w-2.5" />
                      {following ? 'Following' : 'Follow'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : (
        <p className={cn('text-ink3 leading-snug', chromeText.xs)}>
          Start or join a live room from the Collaboration Hub to see cursors, follow peers, and pin
          comments.
        </p>
      )}

      <section className="flex flex-col gap-1 border-t border-edge pt-2">
        <div className="flex items-center justify-between">
          <span
            className={cn('inline-flex items-center gap-1 font-medium text-ink2', chromeText.xs)}
          >
            <MessageSquareIcon className="h-3 w-3" />
            Comments ({openComments.length} open)
          </span>
        </div>
        {comments.length === 0 ? (
          <p className={cn('text-ink3', chromeText.xs)}>No comments yet.</p>
        ) : (
          <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto ws-scroll">
            {comments.map((comment) => {
              const mine = isCommentAuthor(collab?.self ?? null, comment.authorId);
              return (
                <li
                  key={comment.id}
                  className={cn(
                    'flex flex-col gap-1 rounded border border-edge bg-panel p-1.5',
                    comment.resolved && 'opacity-60',
                  )}
                >
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => jumpToComment(comment.id, comment.x, comment.y)}
                    className="flex flex-col gap-0.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('font-semibold text-ink truncate', chromeText.tight)}>
                        {commentAuthorName(comment.authorId, comment.authorName, roster)}
                      </span>
                      {comment.resolved ? (
                        <span className={cn('text-good', chromeText.tight)}>Resolved</span>
                      ) : null}
                    </div>
                    <p className={cn('line-clamp-2 text-ink2', chromeText.xs)}>{comment.text}</p>
                  </button>
                  {canWrite && collab ? (
                    <div className="flex items-center justify-end gap-1">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => collab.resolveComment(comment.id, !comment.resolved)}
                        className={cn(
                          'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-ink3 hover:bg-panel2 hover:text-good',
                          chromeText.tight,
                        )}
                      >
                        <CheckIcon className="h-2.5 w-2.5" />
                        {comment.resolved ? 'Reopen' : 'Resolve'}
                      </button>
                      {mine ? (
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => collab.removeComment(comment.id)}
                          className={cn(
                            'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-ink3 hover:bg-panel2 hover:text-bad',
                            chromeText.tight,
                          )}
                        >
                          <Trash2Icon className="h-2.5 w-2.5" />
                          Delete
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
