import { useEffect, useRef, type RefObject, type UIEvent } from 'react';
import { cn } from '@/lib/utils/cn';

interface ChatLogMessage {
  id: string;
  fromId: string;
  /** The sender's stable identity (`chatAuthorKey`); falls back to `fromId`. */
  authorKey?: string | undefined;
  name: string;
  text: string;
}

export interface ChatMessageLogProps {
  messages: ChatLogMessage[];
  /**
   * The viewer's `chatAuthorKey(self)`. Own messages are matched on the stable
   * author key: the connection id changes on every reconnect.
   */
  selfId?: string | null | undefined;
  emptyMessage?: string | undefined;
  variant?: 'bubble' | 'inline' | undefined;
  className?: string | undefined;
  logRef?: RefObject<HTMLDivElement | null> | undefined;
  nameClassName?: string | undefined;
  textClassName?: string | undefined;
}

export function ChatMessageLog({
  messages,
  selfId,
  emptyMessage = 'No messages yet.',
  variant = 'inline',
  className,
  logRef,
  nameClassName,
  textClassName,
}: ChatMessageLogProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const resolvedRef = logRef ?? internalRef;

  const isOwn = (m: ChatLogMessage) => selfId != null && (m.authorKey ?? m.fromId) === selfId;

  const last = messages[messages.length - 1];
  const lastId = last?.id;
  const lastIsOwn = last ? isOwn(last) : false;
  // Where the reader stood before the newest message arrived. Measured on
  // scroll, not after the append: a tall message would read as "scrolled up".
  const followsRef = useRef(true);

  // Keyed by the newest id, not the count: a capped history keeps its length.
  useEffect(() => {
    const el = resolvedRef.current;
    if (!el || !lastId) return;
    if (followsRef.current || lastIsOwn) {
      el.scrollTop = el.scrollHeight;
      followsRef.current = true;
    }
  }, [lastId, lastIsOwn, resolvedRef]);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    followsRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  if (messages.length === 0) {
    return (
      <div
        ref={resolvedRef}
        className={cn('chat-message-log chat-message-log--empty', className)}
        aria-live="polite"
      >
        <p className="chat-message-log__empty py-2 text-center text-sm font-semibold text-ink3">
          {emptyMessage}
        </p>
      </div>
    );
  }

  if (variant === 'bubble') {
    return (
      <div
        ref={resolvedRef}
        onScroll={onScroll}
        className={cn('chat-message-log chat-message-log--bubble', className)}
        aria-live="polite"
      >
        <ul className="chat-message-log__list flex flex-col gap-1">
          {messages.map((m) => {
            const isSelf = isOwn(m);
            return (
              <li
                key={m.id}
                className={cn(
                  'chat-message-log__item flex',
                  isSelf ? 'chat-message-log__item--self justify-end' : 'justify-start',
                )}
              >
                <div
                  className={cn(
                    'max-w-[88%] rounded-2xl px-3 py-2 text-sm font-medium leading-snug shadow-theme-xs border transition-all',
                    'chat-message-log__bubble',
                    isSelf
                      ? 'chat-message-log__bubble--self rounded-br-xs border-accent/30 bg-accentbg text-accent'
                      : 'rounded-bl-xs border-edge/60 bg-panel2 text-ink',
                  )}
                >
                  {!isSelf ? (
                    <span className="chat-message-log__name mb-px block text-[length:var(--fs-2xs)] font-black leading-none text-ink3">
                      {m.name}
                    </span>
                  ) : null}
                  <span className="chat-message-log__text break-words">{m.text}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div
      ref={resolvedRef}
      onScroll={onScroll}
      className={cn('chat-message-log chat-message-log--inline', className)}
      aria-live="polite"
    >
      <ul className="chat-message-log__list flex flex-col gap-1">
        {messages.map((m) => (
          <li
            key={m.id}
            className={cn('chat-message-log__inline-item leading-snug', textClassName)}
          >
            <span
              className={cn(
                'chat-message-log__inline-name font-black',
                isOwn(m) ? 'text-accent' : 'text-ink2',
                nameClassName,
              )}
            >
              {m.name}:
            </span>{' '}
            <span className="chat-message-log__inline-text break-words text-ink">{m.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
