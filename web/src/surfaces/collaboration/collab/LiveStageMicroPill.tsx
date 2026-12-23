import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageCircleIcon,
  MessageSquareIcon,
  PointerIcon,
  RadioIcon,
  SlidersHorizontalIcon,
  SmileIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import { QUICK_CHAT_REACTIONS } from '@/components/chat/reactions';
import { useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollabOptional, useCanvasPresenceOptional } from './canvasCollabContext';
import './hub/collab-hub.css';

function isTextInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    Boolean(target.closest('.cm-editor,.monaco-editor'))
  );
}

/**
 * Tiny spatial live micro-pill anchored at the bottom center of live spatial
 * stages (`CanvasStage`, `InterviewBoardStage`, `StudioProblemCanvas`).
 * Renders NOTHING when solo/idle.
 */
export function LiveStageMicroPill({
  laserActive = false,
  onToggleLaser,
  onOpenComments,
  cursorChatOpen,
  onCursorChatOpenChange,
  cursorChatText,
  onCursorChatTextChange,
  onPingAtCenter,
  onReactionAtCenter,
  resolveViewportCenter,
  embedded = false,
  showFollowState = true,
}: {
  laserActive?: boolean;
  onToggleLaser?: () => void;
  onOpenComments?: () => void;
  cursorChatOpen?: boolean;
  onCursorChatOpenChange?: (open: boolean) => void;
  cursorChatText?: string;
  onCursorChatTextChange?: (text: string) => void;
  onPingAtCenter?: () => void;
  onReactionAtCenter?: (emoji: string) => void;
  /** World-space center of the current viewport, used for pings/reactions. */
  resolveViewportCenter?: () => { x: number; y: number };
  /** Anchor inside the enclosing relative canvas stage rather than `position: fixed`. */
  embedded?: boolean;
  /** Hide when a separate ActiveFollowBanner already displays follow status. */
  showFollowState?: boolean;
}) {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const peers = presence?.peers ?? [];
  const followId = presence?.followId ?? null;
  const setFollowId = presence?.setFollowId;
  const broadcastPing = presence?.broadcastPing;
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const openCommentCount = (collab?.comments ?? []).filter((c) => !c.resolved).length;

  const [internalChatOpen, setInternalChatOpen] = useState(false);
  const [internalChatText, setInternalChatText] = useState('');
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ left: number; bottom: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reactionBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!reactionsOpen) {
      setPopoverPos(null);
      return;
    }
    const update = () => {
      const rect = reactionBtnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const half = 112;
      const left = Math.max(
        half + 8,
        Math.min(window.innerWidth - half - 8, rect.left + rect.width / 2),
      );
      setPopoverPos({ left, bottom: window.innerHeight - rect.top + 8 });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [reactionsOpen]);

  useEffect(() => {
    if (!reactionsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReactionsOpen(false);
        reactionBtnRef.current?.focus({ preventScroll: true });
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !reactionBtnRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setReactionsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [reactionsOpen]);

  const chatOpen = cursorChatOpen ?? internalChatOpen;
  const setChatOpen = onCursorChatOpenChange ?? setInternalChatOpen;
  const chatText = cursorChatText ?? internalChatText;
  const setChatText = onCursorChatTextChange ?? setInternalChatText;

  const collaborating = Boolean(collab?.isCollaborating);
  // Bind `/` to toggle quick cursor chat cleanly when live on stage.
  useEffect(() => {
    if (!collaborating) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTextInputTarget(e.target)) return;
      if (e.key === '/') {
        e.preventDefault();
        setChatOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collaborating, setChatOpen]);

  if (!collab || !collaborating) return null;

  const followPeer = showFollowState && followId ? peers.find((p) => p.id === followId) : undefined;
  const hostFollow = Boolean(collab.session.interviewRuntime?.hostFollow);

  const centerPoint = () => resolveViewportCenter?.() ?? { x: 0, y: 0 };

  const sendReaction = (emoji: string) => {
    setReactionsOpen(false);
    if (onReactionAtCenter) {
      onReactionAtCenter(emoji);
    } else if (collab.broadcastReaction) {
      const pt = centerPoint();
      collab.broadcastReaction(emoji, pt.x, pt.y);
    } else {
      collab.comms?.sendReaction(emoji);
    }
  };

  const triggerPing = () => {
    if (onPingAtCenter) {
      onPingAtCenter();
    } else {
      const pt = centerPoint();
      broadcastPing?.(pt.x, pt.y);
    }
  };

  return (
    <div
      className={
        embedded
          ? 'pointer-events-none absolute bottom-[calc(var(--chrome-bottom,0px)+12px)] left-1/2 z-40 -translate-x-1/2'
          : 'pointer-events-none fixed bottom-4 left-1/2 z-40 -translate-x-1/2'
      }
      data-testid="live-stage-micro-pill"
    >
      <div className="collab-stage-pill pointer-events-auto">
        {followPeer ? (
          <button
            tabIndex={0}
            type="button"
            className="collab-stage-pill__btn"
            data-active="true"
            onClick={() => setFollowId?.(null)}
            title="Stop following"
          >
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: followPeer.color }}
              aria-hidden
            />
            <span>Following {followPeer.name}</span>
            <XIcon size={12} aria-hidden />
          </button>
        ) : collab.isHost ? (
          <button
            tabIndex={0}
            type="button"
            className="collab-stage-pill__btn"
            data-active={hostFollow}
            aria-pressed={hostFollow}
            onClick={() => {
              const next = !hostFollow;
              collab.setHostFollow(next);
              collab.broadcastSummon?.(next);
            }}
            title="Bring all collaborators to your view"
          >
            <UsersIcon size={13} aria-hidden />
            <span>{hostFollow ? 'Guiding' : 'Follow me'}</span>
          </button>
        ) : null}

        {followPeer || collab.isHost ? (
          <span className="collab-stage-pill__sep" aria-hidden />
        ) : null}

        {chatOpen ? (
          <div className="flex items-center gap-1 px-1">
            <input
              ref={inputRef}
              type="text"
              value={chatText}
              onChange={(e) => {
                setChatText(e.target.value);
                collab.broadcastChat?.(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Escape' || e.key === 'Enter') {
                  e.preventDefault();
                  setChatOpen(false);
                  if (e.key === 'Escape') {
                    setChatText('');
                    collab.broadcastChat?.('');
                  }
                }
              }}
              maxLength={140}
              placeholder="Cursor chat…"
              aria-label="Cursor chat"
              className="collab-stage-pill__chat-input"
              autoFocus
            />
            <button
              tabIndex={0}
              type="button"
              className="collab-stage-pill__btn"
              onClick={() => {
                setChatOpen(false);
                setChatText('');
                collab.broadcastChat?.('');
              }}
              aria-label="Close cursor chat"
            >
              <XIcon size={12} aria-hidden />
            </button>
          </div>
        ) : (
          <button
            tabIndex={0}
            type="button"
            className="collab-stage-pill__btn"
            onClick={() => {
              setChatOpen(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            title="Cursor chat (/)"
          >
            <MessageCircleIcon size={13} aria-hidden />
            <span>Say</span>
            <kbd className="collab-stage-pill__kbd">/</kbd>
          </button>
        )}

        <button
          tabIndex={0}
          ref={reactionBtnRef}
          type="button"
          className="collab-stage-pill__btn"
          data-active={reactionsOpen}
          aria-expanded={reactionsOpen}
          aria-haspopup="menu"
          onClick={() => setReactionsOpen((o) => !o)}
          title="React with emoji"
          aria-label="React"
        >
          <SmileIcon size={13} aria-hidden />
        </button>
        {reactionsOpen && popoverPos && typeof document !== 'undefined'
          ? createPortal(
              <div
                ref={popoverRef}
                className="collab-stage-pill__popover"
                role="menu"
                aria-label="Quick reactions"
                style={{
                  position: 'fixed',
                  left: popoverPos.left,
                  bottom: popoverPos.bottom,
                  transform: 'translateX(-50%)',
                }}
              >
                {QUICK_CHAT_REACTIONS.map((emoji) => (
                  <button
                    tabIndex={0}
                    key={emoji}
                    type="button"
                    className="collab-stage-pill__emoji"
                    onClick={() => sendReaction(emoji)}
                    aria-label={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>,
              document.body,
            )
          : null}

        <button
          tabIndex={0}
          type="button"
          className="collab-stage-pill__btn"
          onClick={triggerPing}
          title="Ping location on stage"
          aria-label="Ping location"
        >
          <RadioIcon size={13} aria-hidden />
        </button>

        {onToggleLaser ? (
          <button
            tabIndex={0}
            type="button"
            className="collab-stage-pill__btn"
            data-active={laserActive}
            aria-pressed={laserActive}
            onClick={onToggleLaser}
            title="Laser pointer"
            aria-label="Laser pointer"
          >
            <PointerIcon size={13} aria-hidden />
          </button>
        ) : null}

        <button
          tabIndex={0}
          type="button"
          className="collab-stage-pill__btn"
          onClick={() => (onOpenComments ? onOpenComments() : openHub('comments'))}
          title="Open comments"
          aria-label="Open comments"
        >
          <MessageSquareIcon size={13} aria-hidden />
          {openCommentCount > 0 ? (
            <span className="collab-stage-pill__count">{openCommentCount}</span>
          ) : null}
        </button>

        <span className="collab-stage-pill__sep" aria-hidden />

        <button
          tabIndex={0}
          type="button"
          className="collab-stage-pill__btn"
          onClick={() => openHub()}
          title="Collaboration Hub (⌘⇧L)"
        >
          <SlidersHorizontalIcon size={13} aria-hidden />
          <span>Hub</span>
        </button>
      </div>
    </div>
  );
}
