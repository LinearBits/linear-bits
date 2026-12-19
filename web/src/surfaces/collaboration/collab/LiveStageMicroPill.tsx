import { useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  MessageSquare,
  Pointer,
  Radio,
  SlidersHorizontal,
  Smile,
  Users,
  X,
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
}) {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const peers = presence?.peers ?? [];
  const followId = presence?.followId ?? null;
  const setFollowId = presence?.setFollowId;
  const broadcastPing = presence?.broadcastPing;
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const openCommentCount = collab ? collab.comments.filter((c) => !c.resolved).length : 0;

  const [internalChatOpen, setInternalChatOpen] = useState(false);
  const [internalChatText, setInternalChatText] = useState('');
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reactionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!reactionsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReactionsOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (reactionsRef.current && !reactionsRef.current.contains(e.target as Node)) {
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

  const followPeer = followId ? peers.find((p) => p.id === followId) : undefined;
  const hostFollow = Boolean(collab.session.interviewRuntime?.hostFollow);

  const sendReaction = (emoji: string) => {
    setReactionsOpen(false);
    if (onReactionAtCenter) {
      onReactionAtCenter(emoji);
    } else if (collab.broadcastReaction) {
      collab.broadcastReaction(emoji, 0, 0);
    } else {
      collab.comms?.sendReaction(emoji);
    }
  };

  const triggerPing = () => {
    if (onPingAtCenter) onPingAtCenter();
    else broadcastPing?.(0, 0);
  };

  return (
    <div
      className="pointer-events-none fixed bottom-4 left-1/2 z-40 -translate-x-1/2"
      data-testid="live-stage-micro-pill"
    >
      <div className="collab-stage-pill pointer-events-auto">
        {followPeer ? (
          <button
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
            <X size={12} aria-hidden />
          </button>
        ) : collab.isHost ? (
          <button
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
            <Users size={13} aria-hidden />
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
              type="button"
              className="collab-stage-pill__btn"
              onClick={() => {
                setChatOpen(false);
                setChatText('');
                collab.broadcastChat?.('');
              }}
              aria-label="Close cursor chat"
            >
              <X size={12} aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="collab-stage-pill__btn"
            onClick={() => {
              setChatOpen(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            title="Cursor chat (/)"
          >
            <MessageCircle size={13} aria-hidden />
            <span>Say</span>
            <kbd className="collab-stage-pill__kbd">/</kbd>
          </button>
        )}

        <div className="relative" ref={reactionsRef}>
          <button
            type="button"
            className="collab-stage-pill__btn"
            data-active={reactionsOpen}
            aria-expanded={reactionsOpen}
            aria-haspopup="menu"
            onClick={() => setReactionsOpen((o) => !o)}
            title="React with emoji"
            aria-label="React"
          >
            <Smile size={13} aria-hidden />
          </button>
          {reactionsOpen ? (
            <div className="collab-stage-pill__popover" role="menu" aria-label="Quick reactions">
              {QUICK_CHAT_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="collab-stage-pill__emoji"
                  onClick={() => sendReaction(emoji)}
                  aria-label={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className="collab-stage-pill__btn"
          onClick={triggerPing}
          title="Ping location on stage"
          aria-label="Ping location"
        >
          <Radio size={13} aria-hidden />
        </button>

        {onToggleLaser ? (
          <button
            type="button"
            className="collab-stage-pill__btn"
            data-active={laserActive}
            aria-pressed={laserActive}
            onClick={onToggleLaser}
            title="Laser pointer"
            aria-label="Laser pointer"
          >
            <Pointer size={13} aria-hidden />
          </button>
        ) : null}

        <button
          type="button"
          className="collab-stage-pill__btn"
          onClick={() => (onOpenComments ? onOpenComments() : openHub('comments'))}
          title="Open comments"
          aria-label="Open comments"
        >
          <MessageSquare size={13} aria-hidden />
          {openCommentCount > 0 ? (
            <span className="collab-stage-pill__count">{openCommentCount}</span>
          ) : null}
        </button>

        <span className="collab-stage-pill__sep" aria-hidden />

        <button
          type="button"
          className="collab-stage-pill__btn"
          onClick={() => openHub()}
          title="Collaboration Hub (⌘⇧L)"
        >
          <SlidersHorizontal size={13} aria-hidden />
          <span>Hub</span>
        </button>
      </div>
    </div>
  );
}
