import { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon, MessageCircleIcon } from 'lucide-react';
import { ChatComposer, ChatMessageLog, unreadAfter } from '@/components/chat';
import { chatAuthorKey, useGameRoom, useRoomComms } from '@/surfaces/collaboration/realtime';
import { usePokerStrings } from './strings';

/** Room chat. Renders only while a session is live. */
export function ChatDock() {
  const t = usePokerStrings();
  const { self } = useGameRoom();
  const { messages, sendChat } = useRoomComms();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [readThroughId, setReadThroughId] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const lastMessage = messages[messages.length - 1];
  // By message id, not count: the room keeps only its newest 60 messages.
  const unreadCount = unreadAfter(messages, readThroughId);
  const unread = !open && unreadCount > 0;

  useEffect(() => {
    if (open) setReadThroughId(lastMessage?.id ?? null);
  }, [open, lastMessage?.id]);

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
    <div className="overflow-hidden rounded-[1.5rem] border border-white/60 bg-white/72 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
      <button
        tabIndex={0}
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full touch-manipulation items-center gap-2 px-3 py-2.5 text-start transition-colors hover:bg-white/80 dark:hover:bg-white/10"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDownIcon className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-200" />
        ) : (
          <MessageCircleIcon className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-200" />
        )}
        <span className="shrink-0 text-xs font-black uppercase tracking-[0.16em] text-slate-800 dark:text-slate-100">
          {t.room.chat}
        </span>
        {!open && lastMessage ? (
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="font-black text-slate-700 dark:text-slate-200">
              {lastMessage.name}:
            </span>{' '}
            {lastMessage.text}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {unread ? (
          <span className="shrink-0 rounded-full bg-cyan-600 px-1.5 py-0.5 text-[0.65rem] font-black leading-none text-white">
            {unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="flex flex-col border-t border-white/60 dark:border-white/10">
          <ChatMessageLog
            messages={messages}
            selfId={self ? chatAuthorKey(self) : undefined}
            emptyMessage={t.room.chatPlaceholder}
            variant="bubble"
            logRef={logRef}
            className="max-h-44 min-h-[2.75rem] overflow-y-auto px-3 py-3 scroll-smooth"
          />
          <ChatComposer
            value={draft}
            onChange={setDraft}
            onSubmit={submit}
            placeholder={t.room.chatPlaceholder}
            sendLabel={t.room.send}
          />
        </div>
      ) : null}
    </div>
  );
}
