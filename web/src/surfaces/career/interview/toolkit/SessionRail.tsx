/** People, chat and reactions for the whole Session Toolkit, as a slide-in rail. */
import { useEffect, useRef, useState } from 'react';
import { CheckIcon, MessageCircleIcon, XIcon } from 'lucide-react';
import { ChatComposer, ChatMessageLog, unreadAfter } from '@/components/chat';
import {
  chatAuthorKey,
  useGameRoomOptional,
  useRoomComms,
  useRoomCommsOptional,
} from '@/surfaces/collaboration/realtime';
import { createMemoryStore } from '@/store/createSyncStore';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { QuickReactionBar } from '../planning-poker/reactions';
import { pokerShareUrl } from '../planning-poker/share';
import { TOOLKIT_COPY, TOOLKIT_ICONS } from './toolkitCatalog';
import { useToolkitRoom } from './toolkitStore';
import { Btn, PeerAvatar } from './ui';

/**
 * How far the room's chat has been read, kept once for the tab: the board's
 * rail and the Tools view both show the chat, so reading it in one clears the
 * badge in the other (and switching views never resets it).
 */
const chatRead = createMemoryStore<{ room: string | null; lastId: string | null }>({
  room: null,
  lastId: null,
});

const NO_MESSAGES: readonly { id: string }[] = [];

export function useUnreadChat(open: boolean): number {
  const comms = useRoomCommsOptional();
  const room = useGameRoomOptional()?.room ?? null;
  const messages = comms?.messages ?? NO_MESSAGES;
  const lastId = messages[messages.length - 1]?.id ?? null;
  const read = chatRead.use();
  // A room seen for the first time counts what is already there as read.
  const known = read.room === room;
  useEffect(() => {
    if (open || !known) chatRead.set({ room, lastId });
  }, [open, known, room, lastId]);
  if (open || !known) return 0;
  // By message id, not count: the room keeps only its newest 60 messages.
  return unreadAfter(messages, read.lastId);
}

export function SessionRail({
  open,
  onClose,
  tool,
}: {
  open: boolean;
  onClose: () => void;
  tool: string;
}) {
  const room = useToolkitRoom();
  const { messages, sendChat } = useRoomComms();
  const relaySelf = useGameRoomOptional()?.self;
  const chatSelfKey = relaySelf ? chatAuthorKey(relaySelf) : room.selfId;
  const [draft, setDraft] = useState('');
  const { copied, copy } = useCopyFeedback(2000);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, open]);

  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    sendChat(text);
    setDraft('');
  };

  const share = async () => {
    if (!room.roomCode) return;
    await copy(pokerShareUrl(room.roomCode, tool));
  };

  return (
    <>
      <div className="tk-rail-backdrop" onClick={onClose} aria-hidden />
      <aside
        className="tk-rail animate-in slide-in-from-right duration-200"
        role="dialog"
        aria-label="Session people and chat"
      >
        <div className="tk-rail__head">
          <strong className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
            Session
          </strong>
          <Btn
            ref={closeRef}
            variant="ghost"
            className="is-icon"
            aria-label="Close session panel"
            onClick={onClose}
          >
            <XIcon size={15} />
          </Btn>
        </div>
        {room.roomCode ? (
          <div className="tk-rail__code flex items-center justify-between gap-2">
            <span className="tk-stack" style={{ gap: 0 }}>
              <span className="tk-label flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
                Room code
              </span>
              <strong className="font-mono tracking-wider">{room.roomCode}</strong>
            </span>
            <Btn
              size="sm"
              className="transition-all active:scale-95"
              style={{ marginLeft: 'auto' }}
              onClick={() => void share()}
            >
              {copied ? (
                <CheckIcon size={13} className="text-good" />
              ) : (
                <TOOLKIT_ICONS.invite size={13} />
              )}{' '}
              {copied ? TOOLKIT_COPY.copied : TOOLKIT_COPY.invite}
            </Btn>
          </div>
        ) : (
          <p className="tk-note">No live session — use “{TOOLKIT_COPY.goLive}” to start one.</p>
        )}
        <div>
          <span className="tk-label">People · {room.peers.length}</span>
          <div className="tk-rail__people">
            {room.peers.map((peer) => (
              <div key={peer.id} className="tk-rail__person">
                <PeerAvatar peer={peer} size={24} />
                <span>{peer.isSelf ? `${peer.name} (you)` : peer.name}</span>
                {peer.role === 'host' ? (
                  <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-xs font-semibold text-accent">
                    Facilitator
                  </span>
                ) : peer.role === 'spectator' ? (
                  <span className="rounded-full border border-edge bg-panel2 px-1.5 py-0.5 text-xs text-ink3">
                    Watching
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        {room.live ? (
          <>
            <div>
              <span className="tk-label">
                <MessageCircleIcon size={11} aria-hidden /> Chat
              </span>
              {messages.length ? (
                <ChatMessageLog
                  messages={messages}
                  selfId={chatSelfKey}
                  variant="bubble"
                  logRef={logRef}
                  className="max-h-64 min-h-[3rem] overflow-y-auto py-2 scroll-smooth"
                />
              ) : null}
              <ChatComposer
                value={draft}
                onChange={setDraft}
                onSubmit={submit}
                placeholder="Say something…"
                sendLabel="Send"
              />
            </div>
            <QuickReactionBar />
          </>
        ) : null}
      </aside>
    </>
  );
}
