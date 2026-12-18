import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Send } from 'lucide-react';
import { ReactionBar } from '@/components/chat';
import { useCanvasCollab, useCanvasHostActivity } from '../canvasCollabContext';
import { renderMentionText, useMentionPicker } from './mentionUtils';

export function ChatFeedTab() {
  const collab = useCanvasCollab();
  const { hostCandidateActivity } = useCanvasHostActivity();
  const comms = collab.comms;

  const [draft, setDraft] = useState('');
  const [readThrough, setReadThrough] = useState<string | undefined>(undefined);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft('');
    setReadThrough(undefined);
  }, [collab.room, collab.self?.id]);

  const messages = comms?.messages ?? [];
  const allPeers = useMemo(
    () => [...collab.players, ...collab.spectators],
    [collab.players, collab.spectators],
  );
  const mention = useMentionPicker(
    draft,
    setDraft,
    allPeers.map((p) => ({ id: p.id, name: p.name })),
  );

  const readingHistory = readThrough !== undefined;
  const marker = readingHistory ? messages.findIndex((item) => item.id === readThrough) : -1;
  const unread = marker === -1 ? 0 : messages.length - marker - 1;

  useEffect(() => {
    if (readingHistory) return;
    const frame = requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages.length, readingHistory]);

  const submit = () => {
    const clean = draft.trim();
    if (!clean || !comms) return;
    comms.sendChat(clean);
    setReadThrough(undefined);
    setDraft('');
  };

  if (!collab.isCollaborating || !comms) {
    return (
      <div className="collab-hub__card">
        <h4 className="collab-hub__section-title">Room chat & live feed</h4>
        <p className="m-0 text-xs text-ink3">
          Start or join a live room from <strong>Room &amp; Share</strong> to send messages,
          @mentions, and live reactions across everyone in the session.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <h4 className="collab-hub__section-title">Chat</h4>
          <ReactionBar
            onPick={(emoji) => comms.sendReaction(emoji)}
            className="gap-1"
            buttonClassName="h-6 w-6 text-xs"
          />
        </div>

        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label="Room chat messages"
          className="flex max-h-64 min-h-[160px] flex-col gap-2 overflow-y-auto rounded-lg border border-edge bg-panel2 p-2.5 text-xs"
          onScroll={({ currentTarget: el }) => {
            const away = el.scrollHeight - el.scrollTop - el.clientHeight >= 60;
            setReadThrough((prev) =>
              away ? (prev ?? messages[messages.length - 1]?.id) : undefined,
            );
          }}
        >
          {messages.length === 0 ? (
            <div className="m-auto py-8 text-center text-ink3">
              No messages yet — type <code className="rounded bg-panel px-1">@</code> to mention
              someone.
            </div>
          ) : (
            messages.map((msg) => {
              const mine = Boolean(comms.selfAuthorKey && msg.authorKey === comms.selfAuthorKey);
              return (
                <div
                  key={msg.id}
                  className={
                    mine
                      ? 'ml-auto max-w-[85%] rounded-lg bg-accentbg px-2.5 py-1.5 text-ink'
                      : 'mr-auto max-w-[85%] rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-ink'
                  }
                >
                  <div className="mb-0.5 flex items-baseline gap-2 text-[10px] text-ink3">
                    <span className="font-semibold text-ink2">{mine ? 'You' : msg.name}</span>
                  </div>
                  <div className="[overflow-wrap:anywhere]">
                    {renderMentionText(msg.text, allPeers)}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {readingHistory && messages.length > 0 ? (
          <button
            type="button"
            className="collab-hub__btn-ghost self-center"
            onClick={() => setReadThrough(undefined)}
          >
            <ArrowDown size={13} aria-hidden />
            Jump to latest {unread > 0 ? `(${unread} new)` : ''}
          </button>
        ) : null}

        <div className="collab-hub__mentions">
          {mention.matches.length > 0 ? (
            <div className="collab-hub__mention-menu" role="listbox" aria-label="Mention teammate">
              {mention.matches.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={i === mention.selectedIndex}
                  data-selected={i === mention.selectedIndex}
                  className="collab-hub__mention-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    mention.pick(p.name);
                  }}
                >
                  <span>@{p.name}</span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 240))}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (mention.handleKeyDown(e)) return;
                if (e.key === 'Enter' && draft.trim()) {
                  e.preventDefault();
                  submit();
                }
              }}
              maxLength={240}
              placeholder="Message room (use @ to mention)…"
              aria-label="Message room"
              className="collab-hub__input flex-1"
            />
            <button
              type="button"
              className="collab-hub__btn-primary"
              disabled={!draft.trim()}
              onClick={submit}
              aria-label="Send message"
            >
              <Send size={13} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {hostCandidateActivity.length > 0 ? (
        <div className="collab-hub__card">
          <h4 className="collab-hub__section-title">Candidate timeline (host only)</h4>
          <ul className="m-0 flex max-h-36 list-none flex-col gap-1 overflow-y-auto p-0 text-xs text-ink2">
            {hostCandidateActivity
              .slice(-12)
              .reverse()
              .map((ev, idx) => (
                <li key={`${ev.at}-${idx}`} className="flex items-center justify-between gap-2">
                  <span>
                    {ev.kind}
                    {ev.nodeId ? ` · ${ev.nodeId}` : ''}
                  </span>
                  <span className="font-mono text-[11px] text-ink3">
                    {new Date(ev.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
