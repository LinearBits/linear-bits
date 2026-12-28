import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MessageCircleIcon, ChevronDownIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { useScreenPref } from '@linearbits/sdk/ui';
import { ChatComposer, ChatMessageLog, ReactionPicker } from '../../components/chat';
import { cn } from '@linearbits/shared/ui/cn';
import { getArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { chatAuthorKey, useRoomComms } from '@linearbits/realtime';
import { unreadLabel } from './chatStrings';

/** Every live-room screen (hub, invite link, game page, poker) shares one chat choice. */
const ROOM_PREF_SCOPE = 'games:room';

/**
 * Room chat log + composer. Reactions live in a compact hover panel. Collapsible,
 * and it stays open across rounds and rooms once the viewer opens it.
 */
export function ChatDock() {
  const { locale } = useGamesLocale();
  const t = useMemo(() => getArcadeStrings(locale), [locale]);
  const { self } = useGameRoom();
  const { messages, sendChat, sendReaction } = useRoomComms();
  const [open, setOpen] = useScreenPref<boolean>('chatOpen', false, { scope: ROOM_PREF_SCOPE });
  const [draft, setDraft] = useState('');
  const [readThroughId, setReadThroughId] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const bodyId = useId();

  const lastMessage = messages[messages.length - 1];
  const unreadCount = useMemo(() => {
    if (open) return 0;
    if (readThroughId === null) return messages.length;
    const idx = messages.findIndex((m) => m.id === readThroughId);
    return idx === -1 ? messages.length : Math.max(0, messages.length - idx - 1);
  }, [open, messages, readThroughId]);
  const unread = !open && unreadCount > 0;

  useEffect(() => {
    if (open && lastMessage) setReadThroughId(lastMessage.id);
    else if (open && messages.length === 0) setReadThroughId(null);
  }, [open, lastMessage, messages.length]);

  useEffect(() => {
    if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, open]);

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    sendChat(text);
    setDraft('');
  };

  return (
    <div className="game-chat-dock overflow-hidden rounded-[1.5rem] border border-edge bg-panel/72 shadow-sm backdrop-blur">
      <button
        tabIndex={0}
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          focusRing,
          'game-chat-dock__toggle flex w-full touch-manipulation items-center gap-2 px-3 py-2.5 text-start transition-colors hover:bg-panel2 motion-reduce:transition-none',
        )}
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
      >
        {open ? (
          <ChevronDownIcon
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[var(--eg-brand-ink)]"
          />
        ) : (
          <MessageCircleIcon
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[var(--eg-brand-ink)]"
          />
        )}
        <span className="shrink-0 text-xs font-black uppercase tracking-[0.16em] text-ink">
          {t.room.chat}
        </span>
        {!open && lastMessage ? (
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink3">
            <span className="font-black text-ink2">{lastMessage.name}:</span> {lastMessage.text}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {unread ? (
          <span className="game-chat-dock__unread shrink-0 rounded-full bg-[var(--eg-brand-ink)] px-1.5 py-0.5 text-[length:var(--fs-2xs)] font-black leading-none tabular-nums text-panel shadow-[0_0_18px_rgba(8,145,178,0.45)]">
            <span aria-hidden="true">{unreadCount}</span>
            <span className="sr-only">{unreadLabel(locale, unreadCount)}</span>
          </span>
        ) : null}
      </button>

      {open ? (
        <div id={bodyId} className="game-chat-dock__body flex flex-col border-t border-edge">
          <ChatMessageLog
            messages={messages}
            selfId={self ? chatAuthorKey(self) : null}
            emptyMessage={t.room.chatPlaceholder}
            variant="bubble"
            logRef={logRef}
            className="max-h-44 min-h-[2.75rem] overflow-y-auto px-3 py-3 scroll-smooth motion-reduce:scroll-auto"
          />

          <div className="game-chat-dock__composer flex items-center gap-1.5 border-t border-edge bg-ink/5 p-2">
            <ReactionPicker onPick={sendReaction} label={t.room.reactions} />
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSubmit={submit}
              placeholder={t.room.chatPlaceholder}
              sendLabel={t.room.send}
              inputClassName="min-h-9 rounded-full bg-panel/80"
              buttonClassName="rounded-full font-black disabled:opacity-35 touch-manipulation"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
