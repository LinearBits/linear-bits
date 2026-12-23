/**
 * Ideas board live collaboration: avatar bar & follow frame, room spotlight,
 * cursor chat (T) & reactions, active card soft-locks, and Yjs comment threads.
 */
import './idea-board-collab.css';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { EyeIcon, RadioIcon } from 'lucide-react';
import type * as Y from 'yjs';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { CURSOR_CHAT_MAX } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { useBoardSpotlight, setBoardSpotlight } from './IdeaBoardPresence';
import { boardSharePolicyOf } from './boardSharePolicy';
import { closeToolPanels, useToolPanelOpen } from './boardToolRail';
import { ideaBoardMaps } from './ideaBoardDocument';
import { useOthersPresenting } from './useOthersPresenting';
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
import { useCardComments } from './ideaBoardCollabStore';
import { IdeaBoardPeerLayer } from './IdeaBoardPeerLayer';
import { CommentsPanel } from './IdeaBoardCommentsPanel';
import {
  sameCommentRoster,
  useBoardRoster as useRoster,
  useCardEditLock,
} from './IdeaBoardCollabRoster';
import { IdeaBoardCollabBar, REACTION_EMOJI } from './IdeaBoardCollabBar';

export { IdeaBoardPeerLayer };

/** A sent cursor-chat line stays up this long after Enter. */
const CHAT_LINGER_MS = 4000;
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
  const runtime = useAppRuntime();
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
    if (live && !isHost && spotlight) setBoardSpotlight(false, runtime);
  }, [live, isHost, spotlight, runtime]);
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
          <EyeIcon size={13} aria-hidden />
          <span>
            {leading
              ? `${followed.name} is leading — you’re following their view`
              : summonedBy === followed.id
                ? `${followed.name} is spotlighting — you’re following their view`
                : `Following ${followed.name}`}
          </span>
          {leading ? null : (
            <button tabIndex={0} type="button" onClick={() => setFollowId(null)}>
              Stop
            </button>
          )}
        </div>
      ) : spotlight ? (
        <div className="idea-collab idea-collab__banner is-self" role="status">
          <RadioIcon size={13} aria-hidden />
          <span>Spotlight on — everyone is following your view</span>
          <button tabIndex={0} type="button" onClick={() => setBoardSpotlight(false, runtime)}>
            Stop
          </button>
        </div>
      ) : spotlighter && setFollowId && !pinnedToHost ? (
        <div
          className="idea-collab idea-collab__banner"
          role="status"
          style={{ ['--peer-color' as string]: spotlighter.color }}
        >
          <RadioIcon size={13} aria-hidden />
          <span>{spotlighter.name} is spotlighting</span>
          <button tabIndex={0} type="button" onClick={() => setFollowId(spotlighter.id)}>
            Follow
          </button>
        </div>
      ) : null}

      {live || threads.length || canComment ? (
        <IdeaBoardCollabBar
          live={live}
          self={self}
          others={others}
          followId={followId}
          setFollowId={setFollowId}
          pinnedToHost={pinnedToHost}
          isHost={isHost}
          spotlight={spotlight}
          presenceOn={presenceOn}
          chatOpen={!!chat}
          chatToggleDown={chatToggleDown}
          onToggleChat={() => {
            chatToggleDown.current = false;
            if (chat) closeChat(false);
            else openChat();
          }}
          reactionsOpen={reactionsOpen}
          setReactionsOpen={setReactionsOpen}
          onReact={react}
          onPing={() => {
            const at = pointerWorld() ?? centerWorld();
            broadcastPing?.(at.x, at.y);
          }}
          hostFrameFollow={hostFrameFollow}
          onToggleHostFrameFollow={() => collab?.setHostFrameFollow(!hostFrameFollow)}
          commentsOpen={!!panel}
          openCount={openCount}
          unreadMentions={unreadMentions}
          onToggleComments={() => setPanel((current) => (current ? null : { noteId: null }))}
        />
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
