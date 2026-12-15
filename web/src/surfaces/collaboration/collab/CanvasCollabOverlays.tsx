import { subscribeViewportRaf } from '@/lib/performance/animationFrameScheduler';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BoardViewportPortal,
  useBoardStore,
  type BoardStoreState,
} from '@/surfaces/collaboration/board';
import { Check, MessageSquare, Radio, Send, Trash2, X } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { useCanvasCollab, useCanvasPresence, type PeerPresence } from './CanvasCollabProvider';
import { usePeerSelectionsOptional } from './canvasCollabContext';
import type { CanvasComment } from './protocol/collabProtocol';
import { edgeIdFromSelection } from './protocol/canvasDoc';
import type { CanvasPing, PeerSelection } from './state/collabTypes';
import type { Peer } from '@/surfaces/collaboration/realtime';
import {
  canWriteComments,
  commentAuthorName,
  commentsLockedIn,
  isCommentAuthor,
  MAX_COMMENT_CHARS,
} from './state/useCommentState';
import { isEditableTarget, isImeComposing } from '@/lib/utils/keyboard';
import './collab-overlays.css';

/**
 * Smoothly follow a throttled remote point. Presence samples arrive ~22fps; a
 * per-frame lerp toward the latest sample makes cursors/ghosts glide instead of
 * teleport, so real-time feels faster than the wire rate. Writes the DOM
 * transform directly (no per-frame React re-render).
 */
function useLerpFollow(
  target: { x: number; y: number } | undefined,
  ref: React.RefObject<HTMLElement | null>,
  {
    offsetX = 0,
    offsetY = 0,
    ease = 0.28,
  }: { offsetX?: number; offsetY?: number; ease?: number } = {},
) {
  const targetRef = useRef(target);
  targetRef.current = target;
  const renderRef = useRef(target);
  const rafRef = useRef(0);
  const kickRef = useRef<() => void>(() => {});
  useEffect(() => {
    const tick = () => {
      rafRef.current = 0;
      const t = targetRef.current;
      const el = ref.current;
      if (!t || !el) return;
      const c = renderRef.current ?? t;
      // Snap on first sample or big jumps (e.g. viewport change), else ease.
      const far = Math.abs(t.x - c.x) > 400 || Math.abs(t.y - c.y) > 400;
      const nx = far ? t.x : c.x + (t.x - c.x) * ease;
      const ny = far ? t.y : c.y + (t.y - c.y) * ease;
      renderRef.current = { x: nx, y: ny };
      el.style.transform = `translate(${nx + offsetX}px, ${ny + offsetY}px)`;
      // Park the loop once converged on the latest sample; the target-change
      // effect below restarts it. N idle peers must not cost N rAF loops.
      if (Math.abs(t.x - nx) < 0.1 && Math.abs(t.y - ny) < 0.1) {
        renderRef.current = t;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    kickRef.current = () => {
      if (rafRef.current === 0) rafRef.current = requestAnimationFrame(tick);
    };
    if (targetRef.current) kickRef.current();
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [ref, offsetX, offsetY, ease]);
  useEffect(() => {
    if (target) kickRef.current();
    // A point that went away (cursor left the board) restarts from its next sample.
    else renderRef.current = undefined;
  }, [target]);
  // Where the element is drawn right now. A render that wrote the raw target
  // into `style.transform` jumped the element ahead of the eased position and
  // the next frame pulled it back: every sample flickered.
  return renderRef.current ?? target;
}

/** SVG cursor glyph + name tag for one peer, eased toward its latest position. */
const PeerCursor = memo(function PeerCursor({ peer }: { peer: PeerPresence }) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useLerpFollow(peer.cursor, ref, { offsetX: -2, offsetY: -2 });
  if (!peer.cursor || !drawn) return null;
  return (
    <div
      ref={ref}
      className="peer-cursor pointer-events-none absolute left-0 top-0 select-none"
      style={{
        zIndex: 40,
        willChange: 'transform',
        transform: `translate(${drawn.x - 2}px, ${drawn.y - 2}px)`,
      }}
    >
      <svg width={18} height={18} viewBox="0 0 18 18" fill="none" style={{ display: 'block' }}>
        <path
          d="M2 2 L2 15 L6 11 L9 16 L11 15 L8 10 L14 10 Z"
          fill={peer.color}
          stroke="var(--bg)"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={cn(
          'peer-cursor__label absolute left-3 top-3 whitespace-nowrap rounded px-1.5 py-0.5 font-medium text-white shadow-sm',
          chromeText.tight,
        )}
        style={{
          background: peer.color,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
        }}
      >
        {peer.name}
      </span>
    </div>
  );
});

interface NodeSize {
  width: number | undefined;
  height: number | undefined;
}

interface NodeBox extends NodeSize {
  x: number;
  y: number;
}

const sameSize = (a: NodeSize | null, b: NodeSize | null) =>
  a === b || (!!a && !!b && a.width === b.width && a.height === b.height);

const sameBox = (a: NodeBox | null, b: NodeBox | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && sameSize(a, b));

/**
 * One node's size (measured first), read through a store subscription so an
 * overlay tracks it as the node resizes, while store updates that leave it
 * alone — other nodes, a pan, this node moving — do not re-render the overlay.
 */
function useNodeSize(nodeId: string): NodeSize | null {
  const select = useCallback(
    (s: BoardStoreState): NodeSize | null => {
      const node = s.nodeLookup.get(nodeId);
      if (!node) return null;
      return {
        width: node.measured?.width ?? node.width,
        height: node.measured?.height ?? node.height,
      };
    },
    [nodeId],
  );
  return useBoardStore(select, sameSize);
}

/** {@link useNodeSize} plus the node's absolute flow position, for overlays drawn on the node. */
function useNodeBox(nodeId: string): NodeBox | null {
  const select = useCallback(
    (s: BoardStoreState): NodeBox | null => {
      const node = s.nodeLookup.get(nodeId);
      if (!node) return null;
      return {
        x: node.internals?.positionAbsolute?.x ?? 0,
        y: node.internals?.positionAbsolute?.y ?? 0,
        width: node.measured?.width ?? node.width,
        height: node.measured?.height ?? node.height,
      };
    },
    [nodeId],
  );
  return useBoardStore(select, sameBox);
}

/** Colored ring around one node the peer has selected. */
const SelectionHalo = memo(function SelectionHalo({
  nodeId,
  color,
}: {
  nodeId: string;
  color: string;
}) {
  const box = useNodeBox(nodeId);
  if (!box) return null;
  const { x, y } = box;
  const w = box.width ?? 0;
  const h = box.height ?? 0;
  if (!w || !h) return null;
  return (
    <div
      className="selection-halo pointer-events-none absolute rounded-[calc(var(--radius)+3px)]"
      style={{
        left: x - 3,
        top: y - 3,
        width: w + 6,
        height: h + 6,
        border: `2px solid ${color}`,
        boxShadow: `0 0 0 1px color-mix(in srgb, ${color} 30%, transparent)`,
        zIndex: 30,
      }}
    />
  );
});

/**
 * A node-sized ghost outline following a peer mid-drag, eased toward the latest
 * streamed position so the move reads as live motion rather than 22fps steps.
 */
const DragGhost = memo(function DragGhost({
  nodeId,
  x,
  y,
  color,
}: {
  nodeId: string;
  x: number;
  y: number;
  color: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLerpFollow({ x, y }, ref, { ease: 0.32 });
  const size = useNodeSize(nodeId);
  const w = size?.width ?? 160;
  const h = size?.height ?? 100;
  return (
    <div
      ref={ref}
      className="drag-ghost pointer-events-none absolute left-0 top-0 rounded-[var(--radius)]"
      style={{
        width: w,
        height: h,
        border: `2px dashed ${color}`,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
        zIndex: 25,
        willChange: 'transform',
      }}
    />
  );
});

/** A peer's wire that stopped updating this long ago is drawn no more (its end was lost). */
const PEER_WIRE_STALE_MS = 15_000;

/** The path of a peer's in-progress wire: a gentle arc, since its ports are unknown here. */
function peerWirePath(w: { fx: number; fy: number; tx: number; ty: number }): string {
  const mx = (w.fx + w.tx) / 2;
  const my = (w.fy + w.ty) / 2;
  const bend = 0.12;
  const cx = mx - (w.ty - w.fy) * bend;
  const cy = my + (w.tx - w.fx) * bend;
  return `M${w.fx},${w.fy} Q${cx},${cy} ${w.tx},${w.ty}`;
}

/**
 * A teammate dragging a new wire between panels: their dashed line in their
 * colour, ending at their pointer with their name — so two people never wire
 * the same pair at once, and a walkthrough shows what is being connected.
 */
const PeerWireGhost = memo(function PeerWireGhost({ peer }: { peer: PeerPresence }) {
  const wire = peer.connecting;
  // A lost "ended" frame must not leave the wire up until the peer next moves:
  // re-render once it goes stale.
  const [, expire] = useReducer((n: number) => n + 1, 0);
  const at = wire?.at;
  useEffect(() => {
    if (at === undefined) return;
    const left = at + PEER_WIRE_STALE_MS - Date.now();
    if (left < 0) return;
    const timer = setTimeout(expire, left + 50);
    return () => clearTimeout(timer);
  }, [at]);
  if (!wire || Date.now() - wire.at > PEER_WIRE_STALE_MS) return null;
  return (
    <div
      className={cn('peer-wire pointer-events-none absolute left-0 top-0', {
        'peer-wire--invalid': wire.valid === false,
        'peer-wire--valid': wire.valid === true,
      })}
      style={{ zIndex: 35, color: peer.color }}
      data-peer-wire={peer.id}
    >
      <svg className="peer-wire__svg" width={1} height={1} aria-hidden>
        <path d={peerWirePath(wire)} className="peer-wire__path" />
        <circle cx={wire.fx} cy={wire.fy} r={4} className="peer-wire__dot" />
        <circle cx={wire.tx} cy={wire.ty} r={5} className="peer-wire__end" />
      </svg>
      <span
        className={cn('peer-wire__tag absolute whitespace-nowrap text-white', chromeText.tight)}
        style={{ left: wire.tx + 9, top: wire.ty + 7, background: peer.color }}
      >
        {peer.name}
      </span>
    </div>
  );
});

const PeerWiresLayer = memo(function PeerWiresLayer({ peers }: { peers: readonly PeerPresence[] }) {
  return (
    <>
      {peers.map((peer) =>
        peer.connecting ? <PeerWireGhost key={`wire-${peer.id}`} peer={peer} /> : null,
      )}
    </>
  );
});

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
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="comment-pin absolute" style={{ left: comment.x, top: comment.y, zIndex: 50 }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'pointer-events-auto grid h-6 w-6 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none border border-edge text-white shadow-[var(--shadow-md)] transition-transform hover:scale-110',
          'comment-pin__trigger',
          comment.resolved && 'opacity-50',
        )}
        style={{ background: comment.resolved ? 'var(--ink3)' : 'var(--accent)' }}
        aria-label={comment.resolved ? 'Resolved comment' : 'Comment'}
        aria-expanded={open}
      >
        <MessageSquare className="h-3 w-3" />
      </button>

      {open && box
        ? createPortal(
            <div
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
                      type="button"
                      onClick={submitReply}
                      aria-label="Send reply"
                      className={cn(
                        'grid h-6 w-6 shrink-0 place-items-center text-ink3 transition-colors hover:text-accent',
                        'comment-pin__send',
                        RADIUS_CTRL,
                      )}
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  </Tooltip>
                </div>
              ) : null}

              {canWrite ? (
                <div className="comment-pin__footer flex items-center justify-end gap-1 border-t border-edge px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => resolveComment(comment.id, !comment.resolved)}
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-0.5 text-ink3 transition-colors hover:text-good',
                      chromeText.tight,
                      RADIUS_CTRL,
                    )}
                  >
                    <Check className="h-3 w-3" />
                    {comment.resolved ? 'Reopen' : 'Resolve'}
                  </button>
                  {isAuthor && (
                    <button
                      type="button"
                      onClick={() => removeComment(comment.id)}
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 text-ink3 transition-colors hover:text-bad',
                        chromeText.tight,
                        RADIUS_CTRL,
                      )}
                    >
                      <Trash2 className="h-3 w-3" />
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

const PeerCursorsLayer = memo(function PeerCursorsLayer({
  peers,
}: {
  peers: readonly PeerPresence[];
}) {
  return (
    <>
      {peers.map((peer) => (
        <PeerCursor key={`cursor-${peer.id}`} peer={peer} />
      ))}
    </>
  );
});

const PeerSelectionsLayer = memo(function PeerSelectionsLayer({
  peers,
}: {
  peers: readonly PeerSelection[];
}) {
  return (
    <>
      {peers.flatMap((peer) =>
        peer.selection
          // Selected edges glow on the edge itself (RemovableEdge), not as a halo.
          .filter((id) => edgeIdFromSelection(id) === null)
          .map((nodeId) => (
            <SelectionHalo key={`sel-${peer.id}-${nodeId}`} nodeId={nodeId} color={peer.color} />
          )),
      )}
    </>
  );
});

const PeerDragsLayer = memo(function PeerDragsLayer({ peers }: { peers: readonly PeerPresence[] }) {
  return (
    <>
      {peers.flatMap((peer) =>
        Object.entries(peer.drags).map(([nodeId, pos]) => (
          <DragGhost
            key={`drag-${peer.id}-${nodeId}`}
            nodeId={nodeId}
            x={pos.x}
            y={pos.y}
            color={peer.color}
          />
        )),
      )}
    </>
  );
});

const CollabCommentsLayer = memo(function CollabCommentsLayer() {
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

/** A live radar ping with expanding ripples and a luminous name tag. */
const RadarPing = memo(function RadarPing({ ping }: { ping: CanvasPing }) {
  return (
    <div
      className="collab-radar-ping pointer-events-none absolute select-none"
      style={{
        left: ping.x,
        top: ping.y,
        zIndex: 55,
      }}
      data-testid="radar-ping"
    >
      <div className="radar-ping-ring ring-1" style={{ borderColor: ping.color }} />
      <div className="radar-ping-ring ring-2" style={{ borderColor: ping.color }} />
      <div className="radar-ping-ring ring-3" style={{ borderColor: ping.color }} />
      <div
        className="radar-ping-dot"
        style={{
          backgroundColor: ping.color,
          boxShadow: `0 0 14px ${ping.color}`,
        }}
      />
      <div
        className="radar-ping-tag"
        style={{
          background: `color-mix(in srgb, ${ping.color} 80%, #0b0d13)`,
          borderColor: `color-mix(in srgb, ${ping.color} 50%, white)`,
        }}
      >
        <Radio className="h-3 w-3 animate-pulse" />
        <span>{ping.name}</span>
        {ping.text ? <span className="opacity-90 font-normal">· {ping.text}</span> : null}
      </div>
    </div>
  );
});

const CollabPingsLayer = memo(function CollabPingsLayer({
  pings,
}: {
  pings: readonly CanvasPing[];
}) {
  return (
    <>
      {pings.map((ping) => (
        <RadarPing key={ping.id} ping={ping} />
      ))}
    </>
  );
});

/**
 * Ambient floating banner shown when following a collaborator's viewport.
 * Pressing Escape or clicking "Stop" releases follow mode.
 */
const ActiveFollowBanner = memo(function ActiveFollowBanner({
  peer,
  onStop,
}: {
  peer: PeerPresence | undefined;
  onStop: () => void;
}) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isEditableTarget(e.target)) onStop();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStop]);

  const name = peer?.name ?? 'Collaborator';
  const color = peer?.color ?? 'var(--accent)';

  return (
    <div
      className="active-follow-banner pointer-events-auto absolute top-3.5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-full border border-border/80 bg-panel px-3.5 py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.36)] animate-in fade-in slide-in-from-top-2 duration-200"
      role="status"
      aria-live="polite"
      data-testid="active-follow-banner"
    >
      <div className="relative flex items-center justify-center">
        <span
          className="relative inline-flex h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: color }}
        >
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
            style={{ backgroundColor: color }}
          />
        </span>
      </div>
      <span className={cn('font-medium text-foreground', chromeText.sm)}>
        Following <strong className="font-semibold text-accent">{name}</strong>
      </span>
      <button
        type="button"
        onClick={onStop}
        aria-label="Stop following"
        className={cn(
          'ml-1 inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2 py-0.5 font-medium text-secondary-foreground transition-all hover:bg-destructive hover:text-destructive-foreground',
          chromeText.tight,
        )}
      >
        <X className="h-3 w-3" />
        <span>Stop</span>
        <kbd className="opacity-60 text-[length:var(--fs-2xs)] ml-0.5">Esc</kbd>
      </button>
    </div>
  );
});

/**
 * Real-time presence + comment overlays rendered inside <ReactFlow> via
 * <BoardViewportPortal> so they live in flow-space and track pan/zoom. Renders
 * nothing outside an active collab session.
 */
export function CanvasCollabOverlays() {
  const { isCollaborating } = useCanvasCollab();
  const { peers, pings = [], followId, setFollowId } = useCanvasPresence();
  // Selections only change on a selection, name or color change; `peers` changes
  // on every cursor flush and re-rendered the whole halo layer with it.
  const peerSelections = usePeerSelectionsOptional() ?? peers;
  const stopFollowing = useCallback(() => setFollowId(null), [setFollowId]);
  if (!isCollaborating) return null;

  return (
    <>
      <BoardViewportPortal>
        <PeerCursorsLayer peers={peers} />
        <PeerSelectionsLayer peers={peerSelections} />
        <PeerDragsLayer peers={peers} />
        <PeerWiresLayer peers={peers} />
        <CollabPingsLayer pings={pings} />
        <CollabCommentsLayer />
      </BoardViewportPortal>
      {followId && (
        <ActiveFollowBanner peer={peers.find((p) => p.id === followId)} onStop={stopFollowing} />
      )}
    </>
  );
}
