/**
 * Working together on the Ideas board, beyond cursors:
 *
 * - who is where: an avatar bar (click to follow), a coloured frame while
 *   following, peers' views on the minimap (IdeaBoardMinimap reads presence);
 * - spotlight: ask the whole room to follow this screen;
 * - cursor chat (T) and emoji reactions that float up from the cursor;
 * - activity: whose selection is on which card, who is typing in it — and a
 *   soft lock, so two people never type over each other in one card;
 * - comment threads pinned to cards, with replies, resolve and @mentions.
 *
 * Everything ephemeral rides presence ops on the room relay; comments live in
 * the board's Yjs document (`ideaBoardComments.ts`).
 */
import './idea-board-collab.css';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AtSign,
  Check,
  CornerDownLeft,
  Crosshair,
  Crown,
  Eye,
  MessageCircle,
  MessageSquare,
  Play,
  Radio,
  RotateCcw,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type * as Y from 'yjs';
import { escapeRegExp } from '@/lib/utils/escapeRegExp';
import { initialsOf } from '@/lib/utils/initials';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  CURSOR_CHAT_MAX,
  peerColor,
} from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { useBoardSpotlight, setBoardSpotlight } from './IdeaBoardPresence';
import { boardSharePolicyOf } from './boardSharePolicy';
import { closeToolPanels, useToolPanelOpen } from './boardToolRail';
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { menuKeyDown } from './IdeaNodeActionMenu';
import { ideaBoardMaps } from './ideaBoardDocument';
import {
  audienceMode,
  observeLive,
  presenterIds,
  readLive,
  type PresentLive,
} from './ideaBoardPresentLive';
import { useOptedOutShow } from './useBoardAudience';
import {
  COMMENT_MAX,
  COMMENTS_FULL_NOTICE,
  REVEAL_CARD_COMMENTS_EVENT,
  SOLO_AUTHOR,
  addThread,
  commentsMap,
  mentionsFor,
  openThreadCounts,
  pruneOrphanThreads,
  readAllComments,
  removeThread,
  replyThread,
  setThreadResolved,
  threadDoc,
  type CardComment,
  type CardThread,
  type CommentAuthor,
} from './ideaBoardComments';
import type { Rect } from './ideaBoardGeometry';

const REACTION_EMOJI = ['👍', '🎉', '❤️', '😂', '🤔', '👀'] as const;
/** A sent cursor-chat line stays up this long after Enter. */
const CHAT_LINGER_MS = 4000;
/** While typing, the editing mark is refreshed this often (peers expire it at 25 s). */
const EDITING_HEARTBEAT_MS = 8000;
const EDITABLE = 'input, textarea, select, [contenteditable="true"]';
/** Keys inside these belong to them (tools, menus, dialogs, this module's own panels). */
const KEY_OWNERS =
  '.idea-interview, .idea-tool, .idea-palette, .idea-radial, .idea-menu, .idea-collab, [role="dialog"]';

type Point = { x: number; y: number };

interface ThreadStore {
  subscribe: (listener: () => void) => () => void;
  get: () => CardThread[];
}

const NO_THREADS: CardThread[] = [];
const NO_THREAD_STORE: ThreadStore = { subscribe: () => () => undefined, get: () => NO_THREADS };
/** One read per change for every view of a board's threads (pins and the comments panel). */
const threadStores = new WeakMap<Y.Doc, Map<Y.Doc | null, ThreadStore>>();

function threadStoreOf(doc: Y.Doc | null, localDoc: Y.Doc | null): ThreadStore {
  if (!doc) return NO_THREAD_STORE;
  const local = localDoc && localDoc !== doc ? localDoc : null;
  let byLocal = threadStores.get(doc);
  if (!byLocal) threadStores.set(doc, (byLocal = new Map()));
  const known = byLocal.get(local);
  if (known) return known;
  const maps = [commentsMap(doc), ...(local ? [commentsMap(local)] : [])];
  const listeners = new Set<() => void>();
  let threads = readAllComments(doc, local);
  const refresh = () => {
    threads = readAllComments(doc, local);
    for (const listener of listeners) listener();
  };
  const store: ThreadStore = {
    subscribe: (listener) => {
      if (!listeners.size) {
        // Unwatched, the copy may have gone stale.
        threads = readAllComments(doc, local);
        for (const map of maps) map.observeDeep(refresh);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) for (const map of maps) map.unobserveDeep(refresh);
      };
    },
    get: () => threads,
  };
  byLocal.set(local, store);
  return store;
}

/**
 * Live comment threads of a board: the shared document's, plus this browser's
 * local layer (threads on private and host-only cards, which never sync).
 */
function useCardComments(doc: Y.Doc | null, localDoc: Y.Doc | null = null): CardThread[] {
  const store = threadStoreOf(doc, localDoc);
  return useSyncExternalStore(store.subscribe, store.get);
}

/** Where a new thread on `noteId` goes: the local layer when the card lives there. */
function threadHome(noteId: string, doc: Y.Doc | null, localDoc: Y.Doc | null): Y.Doc | null {
  if (localDoc && localDoc !== doc && ideaBoardMaps(localDoc).notes.has(noteId)) return localDoc;
  return doc;
}

/** An invalid Date's `toISOString` throws (a peer's out-of-range stamp). */
function isoTime(at: number): string | undefined {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function timeAgo(at: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// ---------------------------------------------------------------------------
// World layer: peers' cursors (with chat), reactions, activity marks, pins
// ---------------------------------------------------------------------------

interface CardMark {
  peer: PeerPresence;
  typing: boolean;
}

function marksByCard(peers: readonly PeerPresence[]): Map<string, CardMark[]> {
  const marks = new Map<string, CardMark[]>();
  const add = (id: string, mark: CardMark) => {
    const list = marks.get(id) ?? [];
    if (!list.some((item) => item.peer.id === mark.peer.id)) list.push(mark);
    marks.set(id, list);
  };
  for (const peer of peers) {
    if (peer.editing) add(peer.editing.id, { peer, typing: true });
  }
  for (const peer of peers) {
    for (const id of peer.selection) add(id, { peer, typing: false });
  }
  return marks;
}

function useLerpCursor(
  target: { x: number; y: number } | undefined,
  ref: React.RefObject<HTMLDivElement | null>,
  ease = 0.28,
) {
  const targetRef = useRef(target);
  targetRef.current = target;
  const renderRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    const tick = () => {
      rafRef.current = 0;
      const t = targetRef.current;
      const el = ref.current;
      if (!t || !el) return;
      const c = renderRef.current ?? t;
      const far = Math.abs(t.x - c.x) > 500 || Math.abs(t.y - c.y) > 500;
      const nx = far ? t.x : c.x + (t.x - c.x) * ease;
      const ny = far ? t.y : c.y + (t.y - c.y) * ease;
      renderRef.current = { x: nx, y: ny };
      el.style.transform = `translate(${nx}px, ${ny}px)`;
      if (Math.abs(t.x - nx) < 0.1 && Math.abs(t.y - ny) < 0.1) {
        renderRef.current = t;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    if (targetRef.current && rafRef.current === 0) {
      rafRef.current = requestAnimationFrame(tick);
    }
    // A cursor that went away (left the board) starts again from its next sample.
    if (!targetRef.current) renderRef.current = undefined;
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [target, ease, ref]);
  // Where the pointer is drawn now: a render writing the raw sample into
  // `style.transform` jumped it ahead and the next frame pulled it back.
  return renderRef.current ?? target;
}

const PeerPointer = memo(function PeerPointer({
  peer,
  showCursors,
}: {
  peer: PeerPresence;
  showCursors: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const target = showCursors ? peer.cursor : undefined;
  const drawn = useLerpCursor(target, ref);
  if (!showCursors || !peer.cursor || !drawn) return null;
  return (
    <div
      ref={ref}
      key={peer.id}
      className="idea-board__peer-pointer"
      style={{
        transform: `translate(${drawn.x}px, ${drawn.y}px)`,
        willChange: 'transform',
        ['--peer-color' as string]: peer.color,
      }}
      aria-hidden
    >
      <div className="idea-board__peer-pointer-body">
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M1 1l5.5 13 2-5.5L14 6.5z" />
        </svg>
        <span>{peer.name || 'Teammate'}</span>
      </div>
      {peer.chat ? <div className="idea-collab__chat-bubble">{peer.chat.text}</div> : null}
    </div>
  );
});

const LASER_FADE_MS = 1200;

const LaserTrailLayer = memo(function LaserTrailLayer({
  peers,
  localTrail,
}: {
  peers: readonly PeerPresence[];
  localTrail?: readonly { x: number; y: number; t: number }[] | null | undefined;
}) {
  const [, setFrame] = useState(0);
  const now = Date.now();
  const peerTrails = peers.flatMap((p) => {
    const points = p.laser?.points;
    if (!points?.length) return [];
    // Points carry the sender's clock; `at` is when this browser received them,
    // so the newest point is taken as "then" here and the rest shift with it.
    const offset = p.laser!.at - points[points.length - 1]!.t;
    const valid = points.filter((pt) => now - (pt.t + offset) < LASER_FADE_MS);
    return valid.length > 1 ? [{ id: p.id, color: p.color, points: valid }] : [];
  });
  const localValid = localTrail ? localTrail.filter((pt) => now - pt.t < LASER_FADE_MS) : [];
  const visible = peerTrails.length > 0 || localValid.length > 1;
  // Fade by the frame while a trail is drawn; the loop stops once none is.
  useEffect(() => {
    if (!visible) return;
    const frame = window.requestAnimationFrame(() => setFrame((n) => n + 1));
    return () => window.cancelAnimationFrame(frame);
  });
  if (!visible) return null;

  return (
    <svg className="idea-collab__laser-svg" aria-hidden>
      {peerTrails.map((trail) => {
        const d = trail.points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
        const head = trail.points[trail.points.length - 1]!;
        return (
          <g key={trail.id} style={{ ['--peer-color' as string]: trail.color }}>
            <path d={d} className="idea-collab__laser-beam" stroke={trail.color} />
            <circle
              cx={head.x}
              cy={head.y}
              r={4}
              className="idea-collab__laser-dot"
              fill={trail.color}
            />
          </g>
        );
      })}
      {localValid.length > 1 ? (
        <g className="idea-collab__laser-local">
          <path
            d={localValid.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ')}
            className="idea-collab__laser-beam idea-collab__laser-beam--local"
          />
          <circle
            cx={localValid[localValid.length - 1]!.x}
            cy={localValid[localValid.length - 1]!.y}
            r={5}
            className="idea-collab__laser-dot idea-collab__laser-dot--local"
          />
        </g>
      ) : null}
    </svg>
  );
});

/**
 * Drawn inside the board's scaled world layer, so everything here is in board
 * coordinates. Pins are drawn solo too (comments outlive the room).
 */
export const IdeaBoardPeerLayer = memo(function IdeaBoardPeerLayer({
  rects,
  doc,
  localDoc = null,
  live,
  localLaserTrail,
  page,
}: {
  rects: ReadonlyMap<string, Rect>;
  doc: Y.Doc | null;
  /** This browser's local layer: threads on private cards live there. */
  localDoc?: Y.Doc | null;
  live: boolean;
  localLaserTrail?: readonly { x: number; y: number; t: number }[] | null | undefined;
  /** The page on screen: only teammates on it draw here (no page = the first). */
  page?: string | undefined;
}) {
  const presence = useCanvasPresenceOptional();
  // The host turned presence off (share settings): nobody's cursor is drawn.
  const showCursors = boardSharePolicyOf(useCanvasCollabOptional()?.session).presence;
  const allPeers = presence?.peers;
  const allReactions = presence?.reactions;
  const peers = useMemo(
    () =>
      live
        ? (allPeers ?? []).filter((peer) => !page || (peer.viewport?.page ?? 'main') === page)
        : [],
    [live, allPeers, page],
  );
  const reactions = live ? (allReactions ?? []) : [];
  const threads = useCardComments(doc, localDoc);
  const counts = useMemo(() => openThreadCounts(threads), [threads]);
  const marks = useMemo(() => marksByCard(peers), [peers]);

  return (
    <>
      <LaserTrailLayer peers={peers} localTrail={localLaserTrail} />
      {[...marks].map(([id, list]) => {
        const rect = rects.get(id);
        const lead = list[0];
        if (!rect || !lead) return null;
        const typing = list.some((mark) => mark.typing);
        return (
          <div
            key={`mark-${id}`}
            className="idea-collab__mark"
            data-typing={typing || undefined}
            aria-hidden
            style={{
              transform: `translate(${rect.x}px, ${rect.y}px)`,
              width: rect.width,
              height: rect.height,
              ['--peer-color' as string]: lead.peer.color,
            }}
          >
            <div className="idea-collab__mark-tags">
              {list.map((mark) => (
                <span
                  key={mark.peer.id}
                  style={{ ['--peer-color' as string]: mark.peer.color }}
                  data-typing={mark.typing || undefined}
                >
                  {mark.peer.name || 'Teammate'}
                  {mark.typing ? ' is typing…' : ''}
                </span>
              ))}
            </div>
          </div>
        );
      })}
      {[...counts].map(([id, count]) => {
        const rect = rects.get(id);
        if (!rect) return null;
        return (
          <button
            key={`pin-${id}`}
            type="button"
            className="idea-collab__pin nodrag"
            // `translate`, not `transform`: the pin's counter-zoom `scale` would
            // otherwise scale the offset too and fling the pin off its card.
            style={{ translate: `${rect.x + rect.width}px ${rect.y}px` }}
            aria-label={`${count} open ${count === 1 ? 'comment' : 'comments'} on this card`}
            title="Open comments"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              window.dispatchEvent(
                new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: { noteId: id } }),
              );
            }}
          >
            <MessageSquare size={12} aria-hidden />
            <span>{count}</span>
          </button>
        );
      })}
      {peers.map((peer) => (
        <PeerPointer key={peer.id} peer={peer} showCursors={showCursors} />
      ))}
      {reactions.map((reaction) => (
        <div
          key={reaction.id}
          className="idea-collab__reaction"
          aria-hidden
          style={{
            transform: `translate(${reaction.x}px, ${reaction.y}px)`,
            ['--peer-color' as string]: reaction.color,
          }}
        >
          <span className="idea-collab__reaction-emoji">{reaction.emoji}</span>
          <span className="idea-collab__reaction-name">{reaction.name}</span>
        </div>
      ))}
    </>
  );
});

// ---------------------------------------------------------------------------
// Screen overlay: avatar bar, follow/spotlight banners, cursor chat, comments
// ---------------------------------------------------------------------------

export interface IdeaBoardCollabOverlayProps {
  active: boolean;
  presenting: boolean;
  doc: Y.Doc | null;
  /** This browser's local layer: threads on private and host-only cards stay there. */
  localDoc?: Y.Doc | null;
  /** Cards this screen shows: threads on any other card (hidden or deleted) stay out of view. */
  cardIds?: ReadonlyMap<string, unknown> | ReadonlySet<string>;
  /** May write comments (a read-only viewer still reads them). */
  canComment: boolean;
  /** The pointer's last world position on the board. */
  pointerWorld: () => Point | null;
  /** The visible world centre, for reactions sent with the pointer off the board. */
  centerWorld: () => Point;
  /** The card this screen is typing in (inline or in the editor), if any. */
  editingCard: string | null;
  /** Someone else holds the card: leave its editor. */
  onLockedOut: () => void;
  notify: (message: string) => void;
  titleOf: (id: string) => string;
  revealCard: (id: string) => void;
}

interface RosterEntry {
  id: string;
  authorId: string;
  name: string;
  color: string;
  isSelf: boolean;
  isHost: boolean;
  watching: boolean;
  peer: PeerPresence | null;
}

function useRoster(): RosterEntry[] {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const players = collab?.players;
  const spectators = collab?.spectators;
  const selfId = collab?.self?.id;
  const peers = presence?.peers;
  return useMemo(() => {
    const order = [...(players ?? [])].sort((a, b) => a.id.localeCompare(b.id));
    const byId = new Map((peers ?? []).map((peer) => [peer.id, peer]));
    const seats = [
      ...(players ?? []).map((peer) => ({ peer, watching: false })),
      ...(spectators ?? []).map((peer) => ({ peer, watching: true })),
    ];
    return seats.map(({ peer, watching }) => ({
      id: peer.id,
      authorId: peerAuthorId(peer),
      name: peer.name || 'Teammate',
      color:
        byId.get(peer.id)?.color ??
        peerColor(
          peer.id,
          order.findIndex((item) => item.id === peer.id),
        ),
      isSelf: peer.id === selfId,
      isHost: peer.role === 'host',
      watching,
      peer: byId.get(peer.id) ?? null,
    }));
  }, [players, spectators, selfId, peers]);
}

/**
 * Whether this screen follows someone else's show, so the audience banner
 * (`IdeaBoardAudience`) leads: the follow banners step aside for it. A show
 * this screen stopped following (`useBoardAudience`'s choice) leaves them up.
 */
function useOthersPresenting(doc: Y.Doc | null): boolean {
  const collab = useCanvasCollabOptional();
  const selfId = collab?.self?.id ?? '';
  const guestsMayPresent = boardSharePolicyOf(collab?.session).guestAccess === 'edit';
  const playerKey = presenterIds(collab?.players ?? [], guestsMayPresent).join('\n');
  const optedOut = useOptedOutShow(doc);
  const [live, setLive] = useState<PresentLive | null>(() => readLive(doc));
  useEffect(() => {
    if (!doc) {
      setLive(null);
      return;
    }
    const refresh = () => setLive(readLive(doc));
    refresh();
    return observeLive(doc, refresh);
  }, [doc]);
  return useMemo(
    () =>
      audienceMode({
        live,
        selfId,
        roster: new Set(playerKey ? playerKey.split('\n') : []),
        presenting: false,
        optedOut,
      }) === 'follow',
    [live, selfId, playerKey, optedOut],
  );
}

/** Keeps this screen's "typing in card X" mark fresh and steps aside when someone else holds X. */
function useCardEditLock({
  live,
  editingCard,
  onLockedOut,
  notify,
  titleOf,
}: {
  live: boolean;
  editingCard: string | null;
  onLockedOut: () => void;
  notify: (message: string) => void;
  titleOf: (id: string) => string;
}) {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const broadcastEditing = collab?.broadcastEditing;
  const selfId = collab?.self?.id ?? '';
  const rosterSize = (collab?.players.length ?? 0) + (collab?.spectators.length ?? 0);
  const holder = editingCard
    ? (presence?.peers.find((peer) => peer.editing?.id === editingCard) ?? null)
    : null;

  // Announce, refresh while typing, re-announce to newcomers, clear on stop.
  useEffect(() => {
    if (!live || !broadcastEditing) return;
    broadcastEditing(editingCard);
    if (!editingCard) return;
    const beat = window.setInterval(() => broadcastEditing(editingCard), EDITING_HEARTBEAT_MS);
    return () => {
      window.clearInterval(beat);
      broadcastEditing(null);
    };
  }, [live, editingCard, rosterSize, broadcastEditing]);

  const startedFor = useRef<string | null>(null);
  const lockedOut = useRef(onLockedOut);
  lockedOut.current = onLockedOut;
  const holderId = holder?.id ?? null;
  const holderName = holder?.name || 'Someone';
  useEffect(() => {
    if (!editingCard) {
      startedFor.current = null;
      return;
    }
    const fresh = startedFor.current !== editingCard;
    startedFor.current = editingCard;
    if (!holderId) return;
    // Someone was already in it, or we both started at once and they win the tie.
    if (fresh || selfId > holderId) {
      startedFor.current = null;
      lockedOut.current();
      notify(`${holderName} is editing “${titleOf(editingCard)}” — it unlocks when they finish`);
    }
  }, [editingCard, holderId, holderName, selfId, notify, titleOf]);
}

function Avatar({
  entry,
  following,
  pinned = false,
  onFollow,
}: {
  entry: RosterEntry;
  following: boolean;
  /** The host's "follow me" holds this screen on them: a click does not let go. */
  pinned?: boolean;
  onFollow: () => void;
}) {
  const who = entry.isSelf
    ? `${entry.name} (you${entry.isHost ? ', host' : ''})`
    : entry.isHost
      ? `${entry.name} (host)`
      : entry.name;
  const label = entry.isSelf
    ? who
    : pinned
      ? following
        ? `${who} is leading — you’re following their view`
        : `${who} — the host is leading`
      : following
        ? `Stop following ${who}`
        : `Follow ${who}${entry.peer?.viewport ? '' : ' (waiting for their view)'}`;
  const face = (
    <span
      className="idea-collab__avatar-face"
      style={{ ['--peer-color' as string]: entry.isSelf ? 'var(--accent)' : entry.color }}
    >
      {initialsOf(entry.name)}
      {entry.isHost ? <Crown size={9} className="idea-collab__avatar-host" aria-hidden /> : null}
      {entry.peer?.editing ? <span className="idea-collab__avatar-typing" aria-hidden /> : null}
    </span>
  );
  if (entry.isSelf)
    return (
      <span className="idea-collab__avatar" title={label} aria-label={label} role="img">
        {face}
      </span>
    );
  return (
    <button
      type="button"
      className="idea-collab__avatar"
      data-following={following || undefined}
      data-watching={entry.watching || undefined}
      data-host={entry.isHost || undefined}
      data-pinned={pinned || undefined}
      aria-pressed={following}
      aria-label={label}
      title={label}
      disabled={pinned}
      onClick={onFollow}
    >
      {face}
    </button>
  );
}

const MENTION_REGEX_CACHE = new WeakMap<readonly RosterEntry[], RegExp | null>();

function getMentionRegex(roster: readonly RosterEntry[]): RegExp | null {
  if (MENTION_REGEX_CACHE.has(roster)) return MENTION_REGEX_CACHE.get(roster) ?? null;
  const names = roster
    .map((entry) => entry.name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const compiled = names.length
    ? new RegExp(`(@(?:${names.map(escapeRegExp).join('|')}))`, 'gi')
    : null;
  MENTION_REGEX_CACHE.set(roster, compiled);
  return compiled;
}

function MentionText({ text, roster }: { text: string; roster: readonly RosterEntry[] }) {
  const pattern = useMemo(() => getMentionRegex(roster), [roster]);
  if (!pattern || !text.includes('@')) return <>{text}</>;
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="idea-collab__mention">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

/** A textarea that offers roster names after `@`. */
function CommentComposer({
  roster,
  placeholder,
  submitLabel,
  autoFocus = false,
  onSubmit,
}: {
  roster: readonly RosterEntry[];
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  onSubmit: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  const query = /(^|\s)@([^\s@]{0,24})$/u.exec(text.slice(0, caret));
  const suggestions = query
    ? roster
        .filter(
          (entry) => !entry.isSelf && entry.name.toLowerCase().startsWith(query[2]!.toLowerCase()),
        )
        .slice(0, 5)
    : [];
  const insert = (name: string) => {
    if (!query) return;
    const start = caret - query[2]!.length - 1;
    const next = `${text.slice(0, start)}@${name} ${text.slice(caret)}`;
    setText(next);
    const at = start + name.length + 2;
    setCaret(at);
    setPick(0);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(at, at);
    });
  };
  const submit = () => {
    if (!text.trim()) return;
    onSubmit(text);
    setText('');
    setCaret(0);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length && !isImeComposing(event)) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setPick((index) => (index + step + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        insert(suggestions[Math.min(pick, suggestions.length - 1)]!.name);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !isImeComposing(event)) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <div className="idea-collab__composer">
      <textarea
        ref={ref}
        value={text}
        rows={2}
        maxLength={COMMENT_MAX}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        onChange={(event) => {
          setText(event.target.value);
          setCaret(event.target.selectionStart);
          setPick(0);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
      />
      {suggestions.length ? (
        <ul className="idea-collab__mentions" role="listbox" aria-label="Mention someone">
          {suggestions.map((entry, index) => (
            <li key={entry.id} role="option" aria-selected={index === pick}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(entry.name)}
              >
                <span
                  className="idea-collab__dot"
                  style={{ ['--peer-color' as string]: entry.color }}
                  aria-hidden
                />
                {entry.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="idea-collab__composer-row">
        <span className="idea-collab__hint">
          <AtSign size={11} aria-hidden /> to mention · Enter to send
        </span>
        <button type="button" className="idea-collab__btn is-primary" onClick={submit}>
          <CornerDownLeft size={12} aria-hidden /> {submitLabel}
        </button>
      </div>
    </div>
  );
}

function CommentLine({
  comment,
  roster,
  children,
}: {
  comment: CardComment;
  roster: readonly RosterEntry[];
  children?: ReactNode;
}) {
  return (
    <div className="idea-collab__comment">
      <div className="idea-collab__comment-head">
        <strong>{comment.authorName}</strong>
        <time dateTime={isoTime(comment.at)}>{timeAgo(comment.at)}</time>
        {children}
      </div>
      <p>
        <MentionText text={comment.text} roster={roster} />
      </p>
    </div>
  );
}

function ThreadView({
  thread,
  roster,
  author,
  canWrite,
  canDelete,
  title,
  onReply,
  onResolve,
  onDelete,
  onReveal,
}: {
  thread: CardThread;
  roster: readonly RosterEntry[];
  author: CommentAuthor;
  canWrite: boolean;
  canDelete: boolean;
  title: string | null;
  onReply: (text: string) => void;
  onResolve: (resolved: boolean) => void;
  onDelete: () => void;
  onReveal: () => void;
}) {
  const [replying, setReplying] = useState(false);
  // Comments are outside undo: a thread others replied to takes a second click.
  const othersReplied = thread.replies.some((reply) => reply.authorId !== author.id);
  const [deleteArmed, setDeleteArmed] = useState(false);
  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);
  const requestDelete = () => {
    if (othersReplied && !deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteArmed(false);
    onDelete();
  };
  return (
    <article className="idea-collab__thread" data-resolved={thread.resolved || undefined}>
      {title !== null ? (
        <button type="button" className="idea-collab__thread-card" onClick={onReveal}>
          <Crosshair size={11} aria-hidden /> {title}
        </button>
      ) : null}
      <CommentLine comment={thread} roster={roster}>
        <span className="idea-collab__thread-tools">
          {canWrite ? (
            <button
              type="button"
              className="idea-collab__icon-btn"
              aria-label={thread.resolved ? 'Reopen thread' : 'Resolve thread'}
              title={thread.resolved ? 'Reopen' : 'Resolve'}
              onClick={() => onResolve(!thread.resolved)}
            >
              {thread.resolved ? <RotateCcw size={13} /> : <Check size={13} />}
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              className="idea-collab__icon-btn"
              aria-label={
                deleteArmed
                  ? `Delete thread and ${thread.replies.length} replies for everyone?`
                  : 'Delete thread'
              }
              title={deleteArmed ? 'Click again to delete for everyone' : 'Delete thread'}
              data-armed={deleteArmed || undefined}
              onClick={requestDelete}
            >
              <Trash2 size={13} />
            </button>
          ) : null}
        </span>
      </CommentLine>
      {thread.replies.map((reply) => (
        <CommentLine key={reply.id} comment={reply} roster={roster} />
      ))}
      {thread.resolved ? (
        <p className="idea-collab__resolved">
          Resolved{thread.resolvedBy ? ` by ${thread.resolvedBy}` : ''}
        </p>
      ) : null}
      {canWrite ? (
        replying ? (
          <CommentComposer
            roster={roster}
            placeholder={`Reply to ${thread.authorId === author.id ? 'your thread' : thread.authorName}`}
            submitLabel="Reply"
            autoFocus
            onSubmit={(text) => {
              onReply(text);
              setReplying(false);
            }}
          />
        ) : (
          <button type="button" className="idea-collab__btn" onClick={() => setReplying(true)}>
            Reply
          </button>
        )
      ) : null}
    </article>
  );
}

/** The fields the comments panel reads: names for @mentions, colours for the picker. */
function sameCommentRoster(a: readonly RosterEntry[], b: readonly RosterEntry[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((entry, i) => {
    const other = b[i]!;
    return (
      entry.id === other.id &&
      entry.authorId === other.authorId &&
      entry.name === other.name &&
      entry.color === other.color &&
      entry.isSelf === other.isSelf
    );
  });
}

const CommentsPanel = memo(function CommentsPanel({
  threads,
  noteId,
  roster,
  author,
  canWrite,
  isHost,
  titleOf,
  onClose,
  onShowAll,
  onAdd,
  onReply,
  onResolve,
  onDelete,
  onReveal,
}: {
  threads: readonly CardThread[];
  noteId: string | null;
  roster: readonly RosterEntry[];
  author: CommentAuthor;
  canWrite: boolean;
  isHost: boolean;
  titleOf: (id: string) => string;
  onClose: () => void;
  onShowAll: () => void;
  onAdd: (noteId: string, text: string) => void;
  onReply: (threadId: string, text: string) => void;
  onResolve: (threadId: string, resolved: boolean) => void;
  onDelete: (threadId: string) => void;
  onReveal: (noteId: string) => void;
}) {
  const [showResolved, setShowResolved] = useState(false);
  const scoped = noteId ? threads.filter((thread) => thread.noteId === noteId) : threads;
  const shown = scoped.filter((thread) => thread.resolved === showResolved);
  const resolvedCount = scoped.filter((thread) => thread.resolved).length;
  return (
    <section className="idea-collab idea-collab__panel" aria-label="Comments">
      <header className="idea-collab__panel-head">
        <MessageSquare size={14} aria-hidden />
        <h3>{noteId ? `Comments · ${titleOf(noteId)}` : 'All comments'}</h3>
        <button
          type="button"
          className="idea-collab__icon-btn"
          aria-label="Close comments"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </header>
      <div className="idea-collab__tabs" role="group" aria-label="Show">
        <button type="button" aria-pressed={!showResolved} onClick={() => setShowResolved(false)}>
          Open {scoped.length - resolvedCount}
        </button>
        <button type="button" aria-pressed={showResolved} onClick={() => setShowResolved(true)}>
          Resolved {resolvedCount}
        </button>
        {noteId ? (
          <button type="button" className="idea-collab__link" onClick={onShowAll}>
            All cards
          </button>
        ) : null}
      </div>
      {noteId && canWrite ? (
        <CommentComposer
          roster={roster}
          placeholder="Comment on this card"
          submitLabel="Comment"
          autoFocus
          onSubmit={(text) => onAdd(noteId, text)}
        />
      ) : null}
      <div className="idea-collab__threads">
        {shown.length === 0 ? (
          <p className="idea-collab__empty">
            {showResolved
              ? 'Nothing resolved yet.'
              : noteId
                ? 'No open comments on this card.'
                : canWrite
                  ? 'No open comments. Right-click a card → Comment to start a thread.'
                  : 'No open comments.'}
          </p>
        ) : null}
        {shown.map((thread) => (
          <ThreadView
            key={thread.id}
            thread={thread}
            roster={roster}
            author={author}
            canWrite={canWrite}
            canDelete={canWrite && (thread.authorId === author.id || isHost)}
            title={noteId ? null : titleOf(thread.noteId)}
            onReply={(text) => {
              if (thread.resolved) setShowResolved(false);
              onReply(thread.id, text);
            }}
            onResolve={(resolved) => onResolve(thread.id, resolved)}
            onDelete={() => onDelete(thread.id)}
            onReveal={() => onReveal(thread.noteId)}
          />
        ))}
      </div>
    </section>
  );
});

/**
 * Screen-space collaboration chrome. Mount once per board, beside the follow
 * bridge, inside the stage (cursor chat reads the camera from its variables).
 * Memoised: with stable callbacks it skips the board's pan and zoom frames.
 */
export const IdeaBoardCollabOverlay = memo(function IdeaBoardCollabOverlay({
  active,
  presenting,
  doc,
  localDoc = null,
  cardIds,
  canComment,
  pointerWorld,
  centerWorld,
  editingCard,
  onLockedOut,
  notify,
  titleOf,
  revealCard,
}: IdeaBoardCollabOverlayProps) {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const live = !!collab?.isCollaborating;
  const roster = useRoster();
  const spotlight = useBoardSpotlight();
  const followId = presence?.followId ?? null;
  const summonedBy = presence?.summonedBy ?? null;
  const setFollowId = presence?.setFollowId;
  const followed = followId ? (roster.find((entry) => entry.id === followId) ?? null) : null;
  const spotlighter = roster.find((entry) => !entry.isSelf && entry.peer?.summoning) ?? null;
  const isHost = !!collab?.isHost;
  // The host's "follow me" pins every guest to the host (IdeaBoardFollowBridge):
  // nothing on this screen lets go of it while it is on.
  const hostEntry = roster.find((entry) => entry.isHost && !entry.isSelf) ?? null;
  const pinnedToHost = !isHost && !!collab?.session.interviewRuntime?.hostFollow && !!hostEntry;
  const othersPresenting = useOthersPresenting(doc);
  const allThreads = useCardComments(doc, localDoc);
  const threads = useMemo(
    () => (cardIds ? allThreads.filter((thread) => cardIds.has(thread.noteId)) : allThreads),
    [allThreads, cardIds],
  );
  const selfAuthorId = collab?.self ? peerAuthorId(collab.self) : '';
  const author: CommentAuthor = useMemo(
    () => ({
      id: selfAuthorId || SOLO_AUTHOR.id,
      name: collab?.self?.name || SOLO_AUTHOR.name,
    }),
    [selfAuthorId, collab?.self?.name],
  );
  useEffect(() => {
    if (live && !isHost && spotlight) setBoardSpotlight(false);
  }, [live, isHost, spotlight]);
  // The roster is rebuilt on every presence flush (each peer cursor move). The
  // comments panel only reads names and colours, so it gets a copy that changes
  // when those do, or every open thread re-rendered with each remote cursor frame.
  const commentRosterRef = useRef(roster);
  if (!sameCommentRoster(commentRosterRef.current, roster)) commentRosterRef.current = roster;
  const commentRoster = commentRosterRef.current;
  const mentionRoster = useMemo(
    () => commentRoster.map((entry) => ({ id: entry.authorId, name: entry.name })),
    [commentRoster],
  );

  useCardEditLock({ live, editingCard, onLockedOut, notify, titleOf });

  // ---- comments panel ----
  const [panel, setPanel] = useState<{ noteId: string | null } | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      const noteId = (event as CustomEvent<{ noteId?: string }>).detail?.noteId ?? null;
      setPanel({ noteId });
    };
    window.addEventListener(REVEAL_CARD_COMMENTS_EVENT, open);
    return () => window.removeEventListener(REVEAL_CARD_COMMENTS_EVENT, open);
  }, []);
  // Comments and the tool rail's panel share the board's right edge: opening one closes the other.
  const commentsOpen = panel !== null;
  const toolPanelOpen = useToolPanelOpen();
  const toolWasOpen = useRef(toolPanelOpen);
  useEffect(() => {
    if (commentsOpen) closeToolPanels();
  }, [commentsOpen]);
  // Only a tool panel that just opened dismisses comments. Closing the rail
  // from the Comments button used to see the rail still open and clear the
  // panel in the same turn.
  useEffect(() => {
    const opened = toolPanelOpen && !toolWasOpen.current;
    toolWasOpen.current = toolPanelOpen;
    if (opened) setPanel(null);
  }, [toolPanelOpen]);
  const openCount = useMemo(() => threads.filter((thread) => !thread.resolved).length, [threads]);

  // ---- @mention notices: announce comments that mention me as they arrive ----
  const seenMentions = useRef<{ doc: Y.Doc; selfId: string; ids: Set<string> } | null>(null);
  const [unreadMentions, setUnreadMentions] = useState(0);
  const selfId = selfAuthorId;
  useEffect(() => {
    if (!doc) return;
    const seen = seenMentions.current;
    // A new board or a new self id (solo -> joined room) re-seeds silently from
    // the doc itself: `threads` still holds the previous doc's list this run.
    if (!seen || seen.doc !== doc || seen.selfId !== selfId) {
      const existing = mentionsFor(readAllComments(doc, localDoc), selfId);
      seenMentions.current = { doc, selfId, ids: new Set(existing.map((item) => item.comment.id)) };
      return;
    }
    const fresh = mentionsFor(threads, selfId).filter((item) => !seen.ids.has(item.comment.id));
    if (!fresh.length) return;
    for (const item of fresh) seen.ids.add(item.comment.id);
    const last = fresh[fresh.length - 1]!;
    notify(`${last.comment.authorName} mentioned you on “${titleOf(last.thread.noteId)}”`);
    setUnreadMentions((count) => count + fresh.length);
  }, [doc, localDoc, threads, selfId, notify, titleOf]);
  useEffect(() => {
    if (panel) setUnreadMentions(0);
  }, [panel]);

  // ---- cursor chat ----
  const [chat, setChat] = useState<{ text: string; at: Point } | null>(null);
  const broadcastChat = collab?.broadcastChat;
  const lingerRef = useRef<number | null>(null);
  // Every keystroke goes to the presence pace, which sends the newest line and
  // never drops the last one (a local throttle here left peers a word behind).
  const sendChat = useCallback((text: string) => broadcastChat?.(text), [broadcastChat]);
  const chatToggleDown = useRef(false);
  // Broadcasts and timers run here, not in a setState updater (which may run twice).
  const chatRef = useRef(chat);
  chatRef.current = chat;
  const closeChat = useCallback(
    (keep: boolean) => {
      const current = chatRef.current;
      if (!current) return;
      chatRef.current = null;
      if (lingerRef.current) window.clearTimeout(lingerRef.current);
      if (current.text.trim() && keep) {
        sendChat(current.text);
        lingerRef.current = window.setTimeout(() => sendChat(''), CHAT_LINGER_MS);
      } else {
        sendChat('');
      }
      setChat(null);
    },
    [sendChat],
  );
  useEffect(
    () => () => {
      if (lingerRef.current) window.clearTimeout(lingerRef.current);
    },
    [],
  );
  // Cursor chat rides the cursor: with presence off (share settings) nobody would see it.
  const presenceOn = boardSharePolicyOf(collab?.session).presence;
  useEffect(() => {
    if (!presenceOn) setChat(null);
  }, [presenceOn]);
  const openChat = useCallback(() => {
    if (!live || !presenceOn) return;
    if (lingerRef.current) window.clearTimeout(lingerRef.current);
    setChat({ text: '', at: pointerWorld() ?? centerWorld() });
  }, [live, presenceOn, pointerWorld, centerWorld]);

  // ---- reactions ----
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayButtonRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  useChromeMenu(reactionsOpen, () => setReactionsOpen(false), trayRef, trayButtonRef);
  const closeMore = useChromeMenu(moreOpen, () => setMoreOpen(false), moreMenuRef, moreButtonRef);
  const react = useCallback(
    (emoji: string) => {
      const at = pointerWorld() ?? centerWorld();
      collab?.broadcastReaction?.(emoji, at.x, at.y);
    },
    [collab, pointerWorld, centerWorld],
  );

  // ---- keys: T cursor chat, 1–6 while the reaction tray is open ----
  useEffect(() => {
    if (!active || presenting || !live) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target instanceof Element && (target.closest(EDITABLE) || target.closest(KEY_OWNERS)))
        return;
      if (event.key.toLowerCase() === 't' && !event.shiftKey) {
        event.preventDefault();
        openChat();
      } else if (reactionsOpen && /^[1-6]$/.test(event.key)) {
        event.preventDefault();
        // A reaction is not a jump to a pinned card, nor a camera move that ends a follow.
        event.stopPropagation();
        react(REACTION_EMOJI[Number(event.key) - 1]!);
      }
    };
    // Capture: this runs before the board's own shortcuts, which skip a key
    // already handled (1–6 would otherwise also jump to a pinned card).
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [active, presenting, live, openChat, react, reactionsOpen]);

  const closePanel = useCallback(() => setPanel(null), []);
  const showAllComments = useCallback(() => setPanel({ noteId: null }), []);
  const addComment = useCallback(
    (noteId: string, text: string) => {
      const home = threadHome(noteId, doc, localDoc);
      if (!home) return;
      let added = addThread(home, noteId, text, author, mentionRoster);
      // At the cap, threads of deleted cards make room first.
      const live = (id: string) =>
        [doc, localDoc].some((layer) => !!layer && ideaBoardMaps(layer).notes.has(id));
      if (!added && text.trim() && pruneOrphanThreads(home, live) > 0)
        added = addThread(home, noteId, text, author, mentionRoster);
      if (added) notify(home === doc ? 'Comment added' : 'Private comment added');
      else if (text.trim()) notify(COMMENTS_FULL_NOTICE);
    },
    [doc, localDoc, author, mentionRoster, notify],
  );
  const replyComment = useCallback(
    (threadId: string, text: string) => {
      const home = threadDoc(threadId, doc, localDoc);
      if (home) replyThread(home, threadId, text, author, mentionRoster);
    },
    [doc, localDoc, author, mentionRoster],
  );
  const resolveComment = useCallback(
    (threadId: string, resolved: boolean) => {
      const home = threadDoc(threadId, doc, localDoc);
      if (home) setThreadResolved(home, threadId, resolved, author);
    },
    [doc, localDoc, author],
  );
  const deleteComment = useCallback(
    (threadId: string) => {
      const home = threadDoc(threadId, doc, localDoc);
      // Threads in the local layer are this browser's own.
      if (home) removeThread(home, threadId, author, home !== doc || isHost || !live);
    },
    [doc, localDoc, author, isHost, live],
  );
  const revealComment = useCallback(
    (noteId: string) => {
      setPanel({ noteId });
      revealCard(noteId);
    },
    [revealCard],
  );

  if (!active || presenting) return null;

  const others = roster.filter((entry) => !entry.isSelf);
  const self = roster.find((entry) => entry.isSelf);
  const overflow = others.slice(2);
  const hostFrameFollow = !!collab?.session.interviewRuntime?.hostFrameFollow;
  const broadcastPing = collab?.broadcastPing ?? presence?.broadcastPing;

  // A show's own banner names the presenter and its way out; a second banner
  // about following would compete with it.
  const followBanners = !othersPresenting;
  const leading = pinnedToHost && followed?.id === hostEntry?.id;

  return (
    <>
      {followBanners && followed && setFollowId ? (
        <div
          className="idea-collab__follow-frame"
          style={{ ['--peer-color' as string]: followed.color }}
          aria-hidden
        />
      ) : null}
      {!followBanners ? null : followed && setFollowId ? (
        <div
          className="idea-collab idea-collab__banner"
          role="status"
          style={{ ['--peer-color' as string]: followed.color }}
        >
          <Eye size={13} aria-hidden />
          <span>
            {leading
              ? `${followed.name} is leading — you’re following their view`
              : summonedBy === followed.id
                ? `${followed.name} is spotlighting — you’re following their view`
                : `Following ${followed.name}`}
          </span>
          {leading ? null : (
            <button type="button" onClick={() => setFollowId(null)}>
              Stop
            </button>
          )}
        </div>
      ) : spotlight ? (
        <div className="idea-collab idea-collab__banner is-self" role="status">
          <Radio size={13} aria-hidden />
          <span>Spotlight on — everyone is following your view</span>
          <button type="button" onClick={() => setBoardSpotlight(false)}>
            Stop
          </button>
        </div>
      ) : spotlighter && setFollowId && !pinnedToHost ? (
        <div
          className="idea-collab idea-collab__banner"
          role="status"
          style={{ ['--peer-color' as string]: spotlighter.color }}
        >
          <Radio size={13} aria-hidden />
          <span>{spotlighter.name} is spotlighting</span>
          <button type="button" onClick={() => setFollowId(spotlighter.id)}>
            Follow
          </button>
        </div>
      ) : null}

      {live || threads.length || canComment ? (
        <div className="idea-collab idea-collab__bar" role="toolbar" aria-label="Collaboration">
          {live ? (
            <div className="idea-collab__avatars" role="group" aria-label="People on this board">
              {self ? <Avatar entry={self} following={false} onFollow={() => {}} /> : null}
              {others.slice(0, 2).map((entry) => (
                <Avatar
                  key={entry.id}
                  entry={entry}
                  following={followId === entry.id}
                  pinned={pinnedToHost}
                  onFollow={() => setFollowId?.(followId === entry.id ? null : entry.id)}
                />
              ))}
              {overflow.length > 0 ? (
                <span className="idea-collab__more-wrap">
                  <button
                    ref={moreButtonRef}
                    type="button"
                    className="idea-collab__more"
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    aria-label={`${overflow.length} more people`}
                    onClick={() => setMoreOpen((open) => !open)}
                  >
                    +{overflow.length}
                  </button>
                  {moreOpen ? (
                    <div
                      ref={moreMenuRef}
                      className="idea-collab__more-menu"
                      role="menu"
                      aria-label="More people"
                      onKeyDown={menuKeyDown}
                    >
                      {overflow.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          disabled={pinnedToHost}
                          onClick={() => {
                            if (!pinnedToHost) {
                              setFollowId?.(followId === entry.id ? null : entry.id);
                            }
                            closeMore();
                          }}
                        >
                          {followId === entry.id
                            ? `Stop following ${entry.name}`
                            : `Follow ${entry.name}`}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </span>
              ) : null}
            </div>
          ) : null}
          {live ? (
            <>
              {isHost ? (
                <button
                  type="button"
                  className="idea-collab__tool"
                  aria-pressed={spotlight}
                  disabled={others.length === 0}
                  title={spotlight ? 'Stop spotlight' : 'Spotlight: bring everyone to your view'}
                  aria-label={spotlight ? 'Stop spotlight' : 'Spotlight me'}
                  onClick={() => setBoardSpotlight(!spotlight)}
                >
                  <Radio size={15} />
                </button>
              ) : null}
              <button
                type="button"
                className="idea-collab__tool"
                aria-pressed={!!chat}
                disabled={!presenceOn}
                title={presenceOn ? 'Cursor chat (T)' : 'Cursor chat is off: the host hid cursors'}
                aria-label="Cursor chat"
                aria-keyshortcuts="T"
                data-cursor-chat-toggle=""
                onMouseDown={(event) => {
                  // Keep the field focused so this click does not publish the
                  // draft on blur and then reopen an empty composer.
                  event.preventDefault();
                  chatToggleDown.current = true;
                }}
                onClick={() => {
                  chatToggleDown.current = false;
                  if (chat) closeChat(false);
                  else openChat();
                }}
              >
                <MessageCircle size={15} />
              </button>
              <div className="idea-collab__tray-wrap">
                <button
                  ref={trayButtonRef}
                  type="button"
                  className="idea-collab__tool"
                  aria-expanded={reactionsOpen}
                  aria-haspopup="menu"
                  aria-label="Reactions"
                  title="Reactions, ping and playback"
                  onClick={() => setReactionsOpen((open) => !open)}
                >
                  <Smile size={15} />
                </button>
                {reactionsOpen ? (
                  <div
                    ref={trayRef}
                    className="idea-collab__tray"
                    role="menu"
                    aria-label="Reactions and tools"
                    onKeyDown={(event) => {
                      // Focus is in the tray now: its 1–6 keys still react.
                      if (/^[1-6]$/.test(event.key) && !event.metaKey && !event.ctrlKey) {
                        event.preventDefault();
                        react(REACTION_EMOJI[Number(event.key) - 1]!);
                      } else menuKeyDown(event);
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      aria-label="Ping the board"
                      title="Ping the board"
                      onClick={() => {
                        const at = pointerWorld() ?? centerWorld();
                        broadcastPing?.(at.x, at.y);
                      }}
                    >
                      <Crosshair size={15} />
                    </button>
                    {isHost ? (
                      <button
                        type="button"
                        role="menuitem"
                        aria-pressed={hostFrameFollow}
                        aria-label={hostFrameFollow ? 'Stop driving playback' : 'Drive playback'}
                        title={hostFrameFollow ? 'Stop driving playback' : 'Drive playback'}
                        onClick={() => collab?.setHostFrameFollow(!hostFrameFollow)}
                      >
                        <Play size={15} />
                      </button>
                    ) : null}
                    {REACTION_EMOJI.map((emoji, index) => (
                      <button
                        key={emoji}
                        type="button"
                        role="menuitem"
                        aria-label={`React ${emoji}`}
                        title={`${emoji} (${index + 1})`}
                        onClick={() => react(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
          <button
            type="button"
            className="idea-collab__tool"
            aria-pressed={!!panel}
            aria-label={`Comments, ${openCount} open${unreadMentions ? `, ${unreadMentions} new mentions` : ''}`}
            title="Comments"
            onClick={() => {
              setPanel((current) => (current ? null : { noteId: null }));
              closeToolPanels();
            }}
          >
            <MessageSquare size={15} />
            {openCount ? <span className="idea-collab__count">{openCount}</span> : null}
            {unreadMentions ? <span className="idea-collab__unread" aria-hidden /> : null}
          </button>
        </div>
      ) : null}

      {chat ? (
        <div
          className="idea-collab idea-collab__chat"
          // The stage's camera variables place it, so a pan moves it without a render here.
          style={{
            left: `calc(${chat.at.x}px * var(--view-zoom, 1) + var(--grid-x, 0px))`,
            top: `calc(${chat.at.y}px * var(--view-zoom, 1) + var(--grid-y, 0px))`,
          }}
        >
          <input
            autoFocus
            value={chat.text}
            maxLength={CURSOR_CHAT_MAX}
            placeholder="Say something…"
            aria-label="Cursor chat"
            onChange={(event) => {
              const text = event.target.value;
              setChat((current) => (current ? { ...current, text } : current));
              sendChat(text);
            }}
            onBlur={() => {
              if (chatToggleDown.current) {
                chatToggleDown.current = false;
                return;
              }
              closeChat(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !isImeComposing(event)) {
                event.preventDefault();
                closeChat(true);
              } else if (event.key === 'Escape' && !isImeComposing(event)) {
                event.preventDefault();
                closeChat(false);
              }
            }}
          />
        </div>
      ) : null}

      {panel ? (
        <CommentsPanel
          threads={threads}
          noteId={panel.noteId}
          roster={commentRoster}
          author={author}
          canWrite={canComment && !!doc}
          isHost={isHost || !live}
          titleOf={titleOf}
          onClose={closePanel}
          onShowAll={showAllComments}
          onAdd={addComment}
          onReply={replyComment}
          onResolve={resolveComment}
          onDelete={deleteComment}
          onReveal={revealComment}
        />
      ) : null}
    </>
  );
});
