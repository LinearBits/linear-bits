import { useEffect, useRef, useState } from 'react';
import { ArrowDown, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ChatComposer, ChatMessageLog, ReactionBar } from '@/components/chat';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { chatAuthorKey, useRoomComms } from '@/surfaces/collaboration/realtime';
import { useCanvasCollab } from './CanvasCollabProvider';

function ChatBody() {
  const { room, self } = useCanvasCollab();
  return <RoomChat key={room} selfKey={self ? chatAuthorKey(self) : undefined} />;
}

function RoomChat({ selfKey }: { selfKey: string | undefined }) {
  const { messages, sendChat, sendReaction } = useRoomComms();
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const [readThrough, setReadThrough] = useState<(typeof messages)[number]['id']>();
  const readingHistory = readThrough !== undefined;
  const marker = readingHistory ? messages.findIndex((item) => item.id === readThrough) : -1;
  const unread = marker === -1 ? 0 : messages.length - marker - 1;

  useEffect(() => {
    if (readingHistory) return;
    const frame = requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, readingHistory]);

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    sendChat(text);
    setReadThrough(undefined);
    setDraft('');
  };

  return (
    <div className="collab-chat-body flex flex-col gap-2">
      <ReactionBar
        onPick={sendReaction}
        className="flex-wrap gap-1.5"
        buttonClassName="rounded-md focus-visible:outline-accent pointer-coarse:size-11"
      />

      <div
        ref={logRef}
        role="region"
        aria-label="Chat history"
        tabIndex={0}
        className="collab-chat-body__log max-h-56 min-h-[3rem] overflow-y-auto overscroll-contain rounded-md border border-edge bg-panel p-2 [overflow-wrap:anywhere] focus-visible:outline-accent"
        onScroll={({ currentTarget: log }) => {
          const away = log.scrollHeight - log.scrollTop - log.clientHeight >= 80;
          setReadThrough((previous) =>
            away ? (previous ?? messages[messages.length - 1]?.id) : undefined,
          );
        }}
      >
        <ChatMessageLog
          messages={messages}
          selfId={selfKey}
          variant="bubble"
          textClassName={chromeText.sm}
          nameClassName={chromeText.sm}
        />
      </div>

      {readingHistory && messages.length > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-md border border-edge bg-panel text-xs font-semibold text-ink2 hover:bg-panel2 focus-visible:outline-accent pointer-coarse:min-h-11"
          onClick={() => {
            setReadThrough(undefined);
            logRef.current?.focus({ preventScroll: true });
          }}
        >
          <ArrowDown aria-hidden className="size-3.5" /> Jump to latest
          {unread > 0 ? (
            <span className="rounded bg-accentbg px-1.5 tabular-nums text-accent">
              {unread} new
            </span>
          ) : null}
        </button>
      ) : null}
      <ChatComposer
        value={draft}
        onChange={setDraft}
        onSubmit={submit}
        placeholder="Message…"
        inputClassName={cn(
          RADIUS_CTRL,
          chromeText.sm,
          'pointer-coarse:min-h-11 pointer-coarse:text-base',
        )}
        buttonClassName={cn(RADIUS_CTRL, 'pointer-coarse:size-11')}
      />
    </div>
  );
}

export const COLLAB_CHAT_WIDGET: CanvasWidget = {
  id: 'collab-chat',
  title: 'Chat',
  icon: <MessageSquare className="h-3 w-3" />,
  tab: 'collab',
  order: 20,
  defaultOpen: true,
  useVisible: () => useCanvasCollab().isCollaborating,
  Body: ChatBody,
};
