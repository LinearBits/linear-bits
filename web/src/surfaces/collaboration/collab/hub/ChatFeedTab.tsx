import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownIcon, RadioIcon, SendIcon } from 'lucide-react';
import { ReactionBar } from '@/components/chat';
import { ProfileImage } from '@linearbits/design/ui/ProfileImage';
import { useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollab, useCanvasHostActivity } from '../canvasCollabContext';
import { renderMentionText, useMentionPicker } from './mentionUtils';

export function ChatFeedTab() {
  const collab = useCanvasCollab();
  const { hostCandidateActivity } = useCanvasHostActivity();
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);
  const summaryPeers = useCollabBridgeStore((s) => s.summary.peers);
  const comms = collab.comms;

  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [readThrough, setReadThrough] = useState<string | undefined>(undefined);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft('');
    setQuery('');
    setReadThrough(undefined);
  }, [collab.room, collab.self?.id]);

  const messages = comms?.messages ?? [];
  const allPeers = useMemo(
    () => [...collab.players, ...collab.spectators],
    [collab.players, collab.spectators],
  );
  const colorByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of summaryPeers) {
      map.set(p.name.trim().toLowerCase(), p.color);
    }
    return map;
  }, [summaryPeers]);

  const mention = useMentionPicker(
    draft,
    setDraft,
    allPeers.map((p) => ({ id: p.id, name: p.name })),
  );

  const search = query.trim().toLowerCase();
  const visibleMessages = search
    ? messages.filter(
        (msg) => msg.name.toLowerCase().includes(search) || msg.text.toLowerCase().includes(search),
      )
    : messages;
  const readingHistory = readThrough !== undefined;
  const marker = readingHistory ? messages.findIndex((item) => item.id === readThrough) : -1;
  const unread = marker === -1 ? 0 : messages.length - marker - 1;

  useEffect(() => {
    if (readingHistory || search) return;
    const frame = requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages.length, readingHistory, search]);

  const submit = () => {
    const clean = draft.trim();
    if (!clean || !comms || draft.length > 240) return;
    comms.sendChat(clean);
    setQuery('');
    setReadThrough(undefined);
    setDraft('');
  };

  if (!collab.isCollaborating || !comms) {
    return (
      <div className="collab-hub__card items-start">
        <h4 className="collab-hub__section-title">Room chat &amp; live feed</h4>
        <p className="m-0 text-xs leading-relaxed text-ink3">
          Start or join a live room to message everyone in the session with @mentions and live
          reactions.
        </p>
        <button
          tabIndex={0}
          type="button"
          className="collab-hub__btn-primary"
          onClick={() => setHubTab('room')}
        >
          <RadioIcon size={13} aria-hidden />
          Go to Room &amp; share
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">Room chat</h4>
            <p className="collab-hub__section-sub">Type @ to mention anyone in this room.</p>
          </div>
          <ReactionBar
            onPick={(emoji) => comms.sendReaction(emoji)}
            className="gap-1"
            buttonClassName="h-7 w-7 text-xs"
          />
        </div>

        {messages.length > 0 ? (
          <div className="collab-hub__row">
            <input
              type="search"
              aria-label="Search room chat"
              placeholder="Search messages or names"
              className="collab-hub__input flex-1"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setReadThrough(undefined);
                if (logRef.current) logRef.current.scrollTop = 0;
              }}
            />
            {search ? (
              <span role="status" className="text-xs text-ink3">
                {visibleMessages.length} of {messages.length}
              </span>
            ) : null}
          </div>
        ) : null}
        <div
          ref={logRef}
          role="log"
          aria-live={search ? 'off' : 'polite'}
          aria-relevant="additions"
          aria-label="Room chat messages"
          className="flex max-h-64 min-h-[160px] flex-col gap-2 overflow-y-auto rounded-lg border border-edge bg-bg p-2.5 text-xs"
          onScroll={({ currentTarget: el }) => {
            if (search) return;
            const away = el.scrollHeight - el.scrollTop - el.clientHeight >= 60;
            setReadThrough((prev) =>
              away ? (prev ?? messages[messages.length - 1]?.id) : undefined,
            );
          }}
        >
          {messages.length === 0 ? (
            <div className="m-auto py-10 text-center text-ink3">
              No messages yet — say hi or mention a teammate with{' '}
              <code className="rounded bg-panel2 px-1 py-0.5 font-mono">@</code>.
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="m-auto text-center text-ink3">No matching messages.</div>
          ) : (
            visibleMessages.map((msg) => {
              const mine = Boolean(comms.selfAuthorKey && msg.authorKey === comms.selfAuthorKey);
              const peerColor = colorByName.get(msg.name.trim().toLowerCase());
              return (
                <div
                  key={msg.id}
                  className={
                    mine
                      ? 'ml-auto flex max-w-[82%] flex-col items-end gap-0.5'
                      : 'mr-auto flex max-w-[82%] items-start gap-2'
                  }
                >
                  {!mine ? (
                    <ProfileImage
                      name={msg.name}
                      color={peerColor ?? 'var(--accent)'}
                      className="mt-0.5 size-6"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <div
                      className={
                        mine
                          ? 'mb-0.5 text-right text-[10.5px] font-medium text-ink3'
                          : 'mb-0.5 text-[10.5px] font-medium text-ink3'
                      }
                    >
                      {mine ? 'You' : msg.name}{' '}
                      <time className="ml-1 tabular-nums" title={new Date(msg.at).toLocaleString()}>
                        {new Date(msg.at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>
                    <div
                      className={
                        mine
                          ? 'rounded-2xl rounded-tr-sm bg-accentbg px-3 py-2 text-ink [overflow-wrap:anywhere]'
                          : 'rounded-2xl rounded-tl-sm border border-edge bg-panel px-3 py-2 text-ink [overflow-wrap:anywhere]'
                      }
                    >
                      {renderMentionText(msg.text, allPeers)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {readingHistory && messages.length > 0 ? (
          <button
            tabIndex={0}
            type="button"
            className="collab-hub__btn-ghost self-center"
            onClick={() => setReadThrough(undefined)}
          >
            <ArrowDownIcon size={13} aria-hidden />
            Jump to latest {unread > 0 ? `(${unread} new)` : ''}
          </button>
        ) : null}

        <div className="collab-hub__mentions">
          {mention.matches.length > 0 ? (
            <div className="collab-hub__mention-menu" role="listbox" aria-label="Mention teammate">
              {mention.matches.map((p, i) => (
                <button
                  tabIndex={0}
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

          <div className="flex items-center gap-2">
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
              aria-describedby="collab-chat-limit"
              className="collab-hub__input flex-1"
            />
            <button
              tabIndex={0}
              type="button"
              className="collab-hub__btn-primary"
              disabled={!draft.trim() || draft.length > 240}
              onClick={submit}
              aria-label="Send message"
            >
              <SendIcon size={13} aria-hidden />
            </button>
          </div>
          <span
            id="collab-chat-limit"
            className={draft.length > 240 ? 'text-xs text-bad' : 'text-xs text-ink3'}
          >
            {draft.length} / 240 characters
          </span>
        </div>
      </div>

      {hostCandidateActivity.length > 0 ? (
        <div className="collab-hub__card">
          <h4 className="collab-hub__section-title">Candidate timeline (host only)</h4>
          <ul className="m-0 flex max-h-40 list-none flex-col gap-1.5 overflow-y-auto p-0 text-xs text-ink2">
            {hostCandidateActivity
              .slice(-12)
              .reverse()
              .map((ev, idx) => (
                <li
                  key={`${ev.at}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-75 px-2.5 py-1.5"
                >
                  <span>
                    {ev.kind}
                    {ev.nodeId ? ` · ${ev.nodeId}` : ''}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-ink3">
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
