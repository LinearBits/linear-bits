/**
 * Ideas board live collaboration: avatar bar & follow frame, room spotlight,
 * cursor chat (T) & reactions, active card soft-locks, and Yjs comment threads.
 */
import './idea-board-collab.css';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Crown,
  Eye,
  MessageCircle,
  MessageSquare,
  Play,
  Radio,
  SlidersHorizontal,
  Smile,
} from 'lucide-react';
import { useCollabBridgeStore } from '@/store/collab';
import type * as Y from 'yjs';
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
  COMMENTS_FULL_NOTICE,
  REVEAL_CARD_COMMENTS_EVENT,
  SOLO_AUTHOR,
  addThread,
  mentionsFor,
  pruneOrphanThreads,
  readAllComments,
  removeThread,
  replyThread,
  setThreadResolved,
  threadDoc,
  type CommentAuthor,
} from './ideaBoardComments';
import { useCardComments, type RosterEntry } from './ideaBoardCollabStore';
import { IdeaBoardPeerLayer } from './IdeaBoardPeerLayer';
import { CommentsPanel } from './IdeaBoardCommentsPanel';

export { IdeaBoardPeerLayer };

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

/** Where a new thread on `noteId` goes: the local layer when the card lives there. */
function threadHome(noteId: string, doc: Y.Doc | null, localDoc: Y.Doc | null): Y.Doc | null {
  if (localDoc && localDoc !== doc && ideaBoardMaps(localDoc).notes.has(noteId)) return localDoc;
  return doc;
}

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
          <button
            type="button"
            className="idea-collab__tool"
            title="Collaboration Hub (⌘⇧L)"
            aria-label="Collaboration Hub"
            onClick={() => useCollabBridgeStore.getState().openHub()}
          >
            <SlidersHorizontal size={15} />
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
