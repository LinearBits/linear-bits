import { useEffect, useMemo, useState } from 'react';
import {
  CheckIcon,
  MessageSquarePlusIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { ProfileImage } from '@linearbits/design/ui/ProfileImage';
import { useCanvasCollab } from '../canvasCollabContext';
import {
  canWriteComments,
  commentsLockedIn,
  isCommentAuthor,
  MAX_COMMENT_CHARS,
} from '../state/useCommentState';
import { renderMentionText, useMentionPicker } from './mentionUtils';

type CommentFilter = 'all' | 'open' | 'resolved';

export function CommentsTab() {
  const collab = useCanvasCollab();
  const [filter, setFilter] = useState<CommentFilter>('open');
  const [query, setQuery] = useState('');
  const [newText, setNewText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setNewText('');
    setReplyDrafts({});
    setConfirmDeleteId(null);
  }, [collab.room, collab.self?.id]);

  const locked = commentsLockedIn(collab.session);
  const canWrite = canWriteComments(collab.role ?? collab.self?.role, locked);
  const allPeers = useMemo(
    () => [...collab.players, ...collab.spectators],
    [collab.players, collab.spectators],
  );
  const newMention = useMentionPicker(
    newText,
    setNewText,
    allPeers.map((p) => ({ id: p.id, name: p.name })),
  );

  const openCount = collab.comments.filter((c) => !c.resolved).length;
  const resolvedCount = collab.comments.length - openCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return collab.comments.filter((c) => {
      if (filter === 'open' && c.resolved) return false;
      if (filter === 'resolved' && !c.resolved) return false;
      if (!q) return true;
      return (
        c.text.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q) ||
        (c.replies ?? []).some((r) => r.text.toLowerCase().includes(q))
      );
    });
  }, [collab.comments, filter, query]);

  const submitNew = () => {
    const clean = newText.trim();
    if (!clean || !canWrite) return;
    collab.addComment(120, 120, clean);
    setNewText('');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div className="collab-hub__segmented" role="group" aria-label="Filter comments">
            {(
              [
                ['open', `Open (${openCount})`],
                ['resolved', `Resolved (${resolvedCount})`],
                ['all', `All (${collab.comments.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                tabIndex={0}
                key={key}
                type="button"
                className="collab-hub__seg-btn tabular-nums"
                data-active={filter === key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative flex items-center">
            <SearchIcon
              size={13}
              className="pointer-events-none absolute left-2.5 text-ink3"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter comments…"
              className="collab-hub__input collab-hub__input--search w-44"
            />
          </label>
        </div>

        {canWrite ? (
          <div className="collab-hub__mentions">
            {newMention.matches.length > 0 ? (
              <div className="collab-hub__mention-menu">
                {newMention.matches.map((p, i) => (
                  <button
                    tabIndex={0}
                    key={p.id}
                    type="button"
                    data-selected={i === newMention.selectedIndex}
                    className="collab-hub__mention-item"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      newMention.pick(p.name);
                    }}
                  >
                    @{p.name}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (newMention.handleKeyDown(e)) return;
                  if (e.key === 'Enter' && newText.trim()) {
                    e.preventDefault();
                    submitNew();
                  }
                }}
                maxLength={MAX_COMMENT_CHARS}
                placeholder="Start a comment thread (use @ to mention)…"
                aria-label="New comment"
                className="collab-hub__input flex-1"
              />
              <button
                tabIndex={0}
                type="button"
                className="collab-hub__btn-primary"
                disabled={!newText.trim()}
                onClick={submitNew}
              >
                <MessageSquarePlusIcon size={13} aria-hidden />
                Post
              </button>
            </div>
          </div>
        ) : (
          <p className="m-0 text-xs text-ink3">
            {locked ? 'Board is locked — comments are read-only.' : 'Viewers cannot post comments.'}
          </p>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="collab-hub__card items-center py-6 text-center">
          <p className="m-0 text-xs text-ink3">
            {query.trim()
              ? `No ${filter === 'all' ? '' : `${filter} `}comments match “${query.trim()}”.`
              : `No ${filter === 'all' ? '' : `${filter} `}comments yet.`}
          </p>
        </div>
      ) : (
        filtered.map((c) => {
          const isAuthor = isCommentAuthor(collab.self, c.authorId);
          const canDelete = isAuthor || collab.isHost;
          const reply = replyDrafts[c.id] ?? '';
          return (
            <div key={c.id} className="collab-hub__card">
              <div className="collab-hub__section-head">
                <div className="flex items-center gap-2 text-xs">
                  <ProfileImage name={c.authorName} className="size-6" />
                  <strong className="text-ink">{c.authorName}</strong>
                  <span className="collab-hub__tag">{c.resolved ? 'Resolved' : 'Open'}</span>
                </div>
                {canWrite ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      tabIndex={0}
                      type="button"
                      className="collab-hub__btn-ghost"
                      onClick={() => collab.resolveComment(c.id, !c.resolved)}
                      title={c.resolved ? 'Reopen thread' : 'Resolve thread'}
                    >
                      {c.resolved ? (
                        <RotateCcwIcon size={12} aria-hidden />
                      ) : (
                        <CheckIcon size={12} aria-hidden />
                      )}
                      {c.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                    {canDelete ? (
                      confirmDeleteId === c.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            tabIndex={0}
                            type="button"
                            className="collab-hub__btn-danger"
                            onClick={() => {
                              collab.removeComment(c.id);
                              setConfirmDeleteId(null);
                            }}
                          >
                            Confirm
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            className="collab-hub__btn-ghost"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          tabIndex={0}
                          type="button"
                          className="collab-hub__btn-danger"
                          onClick={() => setConfirmDeleteId(c.id)}
                          aria-label="Delete comment"
                        >
                          <Trash2Icon size={12} aria-hidden />
                        </button>
                      )
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">
                {renderMentionText(c.text, allPeers)}
              </div>

              {(c.replies ?? []).length > 0 ? (
                <div
                  className="flex flex-col gap-1.5 border-l-2 pl-3"
                  style={{ borderColor: 'color-mix(in srgb, var(--accent) 42%, var(--edge))' }}
                >
                  {(c.replies ?? []).map((r) => (
                    <div key={r.id} className="text-xs text-ink2 [overflow-wrap:anywhere]">
                      <strong className="text-ink">{r.authorName}: </strong>
                      {renderMentionText(r.text, allPeers)}
                    </div>
                  ))}
                </div>
              ) : null}

              {canWrite ? (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={reply}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === 'Enter' && reply.trim()) {
                        e.preventDefault();
                        collab.replyComment(c.id, reply.trim());
                        setReplyDrafts((prev) => ({ ...prev, [c.id]: '' }));
                      }
                    }}
                    maxLength={MAX_COMMENT_CHARS}
                    placeholder="Write a reply…"
                    aria-label="Reply to comment"
                    className="collab-hub__input flex-1"
                  />
                  <button
                    tabIndex={0}
                    type="button"
                    className="collab-hub__btn-ghost"
                    disabled={!reply.trim()}
                    onClick={() => {
                      if (!reply.trim()) return;
                      collab.replyComment(c.id, reply.trim());
                      setReplyDrafts((prev) => ({ ...prev, [c.id]: '' }));
                    }}
                  >
                    Reply
                  </button>
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );
}
