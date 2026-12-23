import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AtSignIcon,
  CheckIcon,
  CornerDownLeftIcon,
  CrosshairIcon,
  MessageSquareIcon,
  RotateCcwIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { escapeRegExp } from '@/lib/utils/escapeRegExp';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  COMMENT_MAX,
  type CardComment,
  type CardThread,
  type CommentAuthor,
} from './ideaBoardComments';
import type { RosterEntry } from './ideaBoardCollabStore';

/** An invalid Date's `toISOString` throws (a peer's out-of-range stamp). */
function isoTime(at: number): string | undefined {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function timeAgo(at: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const MENTION_REGEX_CACHE = new WeakMap<readonly RosterEntry[], RegExp | null>();

function getMentionRegex(roster: readonly RosterEntry[]): RegExp | null {
  if (MENTION_REGEX_CACHE.has(roster)) return MENTION_REGEX_CACHE.get(roster) ?? null;
  const names = roster
    .map((entry) => entry.name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const compiled = names.length
    ? new RegExp(`(@(?:${names.map(escapeRegExp).join('|')}))`, 'gi')
    : null;
  MENTION_REGEX_CACHE.set(roster, compiled);
  return compiled;
}

function MentionText({ text, roster }: { text: string; roster: readonly RosterEntry[] }) {
  const pattern = useMemo(() => getMentionRegex(roster), [roster]);
  if (!pattern || !text.includes('@')) return <>{text}</>;
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="idea-collab__mention">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

/** A textarea that offers roster names after `@`. */
function CommentComposer({
  roster,
  placeholder,
  submitLabel,
  autoFocus = false,
  onSubmit,
}: {
  roster: readonly RosterEntry[];
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  onSubmit: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  const query = /(^|\s)@([^\s@]{0,24})$/u.exec(text.slice(0, caret));
  const suggestions = query
    ? roster
        .filter(
          (entry) => !entry.isSelf && entry.name.toLowerCase().startsWith(query[2]!.toLowerCase()),
        )
        .slice(0, 5)
    : [];
  const insert = (name: string) => {
    if (!query) return;
    const start = caret - query[2]!.length - 1;
    const next = `${text.slice(0, start)}@${name} ${text.slice(caret)}`;
    setText(next);
    const at = start + name.length + 2;
    setCaret(at);
    setPick(0);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(at, at);
    });
  };
  const submit = () => {
    if (!text.trim()) return;
    onSubmit(text);
    setText('');
    setCaret(0);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length && !isImeComposing(event)) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setPick((index) => (index + step + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        insert(suggestions[Math.min(pick, suggestions.length - 1)]!.name);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !isImeComposing(event)) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <div className="idea-collab__composer">
      <textarea
        ref={ref}
        value={text}
        rows={2}
        maxLength={COMMENT_MAX}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        onChange={(event) => {
          setText(event.target.value);
          setCaret(event.target.selectionStart);
          setPick(0);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
      />
      {suggestions.length ? (
        <ul className="idea-collab__mentions" role="listbox" aria-label="Mention someone">
          {suggestions.map((entry, index) => (
            <li key={entry.id} role="option" aria-selected={index === pick}>
              <button
                tabIndex={0}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(entry.name)}
              >
                <span
                  className="idea-collab__dot"
                  style={{ ['--peer-color' as string]: entry.color }}
                  aria-hidden
                />
                {entry.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="idea-collab__composer-row">
        <span className="idea-collab__hint">
          <AtSignIcon size={11} aria-hidden /> to mention · Enter to send
        </span>
        <button tabIndex={0} type="button" className="idea-collab__btn is-primary" onClick={submit}>
          <CornerDownLeftIcon size={12} aria-hidden /> {submitLabel}
        </button>
      </div>
    </div>
  );
}

function CommentLine({
  comment,
  roster,
  children,
}: {
  comment: CardComment;
  roster: readonly RosterEntry[];
  children?: ReactNode;
}) {
  return (
    <div className="idea-collab__comment">
      <div className="idea-collab__comment-head">
        <strong>{comment.authorName}</strong>
        <time dateTime={isoTime(comment.at)}>{timeAgo(comment.at)}</time>
        {children}
      </div>
      <p>
        <MentionText text={comment.text} roster={roster} />
      </p>
    </div>
  );
}

function ThreadView({
  thread,
  roster,
  author,
  canWrite,
  canDelete,
  title,
  onReply,
  onResolve,
  onDelete,
  onReveal,
}: {
  thread: CardThread;
  roster: readonly RosterEntry[];
  author: CommentAuthor;
  canWrite: boolean;
  canDelete: boolean;
  title: string | null;
  onReply: (text: string) => void;
  onResolve: (resolved: boolean) => void;
  onDelete: () => void;
  onReveal: () => void;
}) {
  const [replying, setReplying] = useState(false);
  // Comments are outside undo: a thread others replied to takes a second click.
  const othersReplied = thread.replies.some((reply) => reply.authorId !== author.id);
  const [deleteArmed, setDeleteArmed] = useState(false);
  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);
  const requestDelete = () => {
    if (othersReplied && !deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteArmed(false);
    onDelete();
  };
  return (
    <article className="idea-collab__thread" data-resolved={thread.resolved || undefined}>
      {title !== null ? (
        <button tabIndex={0} type="button" className="idea-collab__thread-card" onClick={onReveal}>
          <CrosshairIcon size={11} aria-hidden /> {title}
        </button>
      ) : null}
      <CommentLine comment={thread} roster={roster}>
        <span className="idea-collab__thread-tools">
          {canWrite ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-collab__icon-btn"
              aria-label={thread.resolved ? 'Reopen thread' : 'Resolve thread'}
              title={thread.resolved ? 'Reopen' : 'Resolve'}
              onClick={() => onResolve(!thread.resolved)}
            >
              {thread.resolved ? <RotateCcwIcon size={13} /> : <CheckIcon size={13} />}
            </button>
          ) : null}
          {canDelete ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-collab__icon-btn"
              aria-label={
                deleteArmed
                  ? `Delete thread and ${thread.replies.length} replies for everyone?`
                  : 'Delete thread'
              }
              title={deleteArmed ? 'Click again to delete for everyone' : 'Delete thread'}
              data-armed={deleteArmed || undefined}
              onClick={requestDelete}
            >
              <Trash2Icon size={13} />
            </button>
          ) : null}
        </span>
      </CommentLine>
      {thread.replies.map((reply) => (
        <CommentLine key={reply.id} comment={reply} roster={roster} />
      ))}
      {thread.resolved ? (
        <p className="idea-collab__resolved">
          Resolved{thread.resolvedBy ? ` by ${thread.resolvedBy}` : ''}
        </p>
      ) : null}
      {canWrite ? (
        replying ? (
          <CommentComposer
            roster={roster}
            placeholder={`Reply to ${thread.authorId === author.id ? 'your thread' : thread.authorName}`}
            submitLabel="Reply"
            autoFocus
            onSubmit={(text) => {
              onReply(text);
              setReplying(false);
            }}
          />
        ) : (
          <button
            tabIndex={0}
            type="button"
            className="idea-collab__btn"
            onClick={() => setReplying(true)}
          >
            Reply
          </button>
        )
      ) : null}
    </article>
  );
}

export const CommentsPanel = memo(function CommentsPanel({
  threads,
  noteId,
  roster,
  author,
  canWrite,
  isHost,
  titleOf,
  onClose,
  onShowAll,
  onAdd,
  onReply,
  onResolve,
  onDelete,
  onReveal,
}: {
  threads: readonly CardThread[];
  noteId: string | null;
  roster: readonly RosterEntry[];
  author: CommentAuthor;
  canWrite: boolean;
  isHost: boolean;
  titleOf: (id: string) => string;
  onClose: () => void;
  onShowAll: () => void;
  onAdd: (noteId: string, text: string) => void;
  onReply: (threadId: string, text: string) => void;
  onResolve: (threadId: string, resolved: boolean) => void;
  onDelete: (threadId: string) => void;
  onReveal: (noteId: string) => void;
}) {
  const [showResolved, setShowResolved] = useState(false);
  const scoped = noteId ? threads.filter((thread) => thread.noteId === noteId) : threads;
  const shown = scoped.filter((thread) => thread.resolved === showResolved);
  const resolvedCount = scoped.filter((thread) => thread.resolved).length;
  return (
    <section className="idea-collab idea-collab__panel" aria-label="Comments">
      <header className="idea-collab__panel-head">
        <MessageSquareIcon size={14} aria-hidden />
        <h3>{noteId ? `Comments · ${titleOf(noteId)}` : 'All comments'}</h3>
        <button
          tabIndex={0}
          type="button"
          className="idea-collab__icon-btn"
          aria-label="Close comments"
          onClick={onClose}
        >
          <XIcon size={14} />
        </button>
      </header>
      <div className="idea-collab__tabs" role="group" aria-label="Show">
        <button
          tabIndex={0}
          type="button"
          aria-pressed={!showResolved}
          onClick={() => setShowResolved(false)}
        >
          Open {scoped.length - resolvedCount}
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-pressed={showResolved}
          onClick={() => setShowResolved(true)}
        >
          Resolved {resolvedCount}
        </button>
        {noteId ? (
          <button tabIndex={0} type="button" className="idea-collab__link" onClick={onShowAll}>
            All cards
          </button>
        ) : null}
      </div>
      {noteId && canWrite ? (
        <CommentComposer
          roster={roster}
          placeholder="Comment on this card"
          submitLabel="Comment"
          autoFocus
          onSubmit={(text) => onAdd(noteId, text)}
        />
      ) : null}
      <div className="idea-collab__threads">
        {shown.length === 0 ? (
          <p className="idea-collab__empty">
            {showResolved
              ? 'Nothing resolved yet.'
              : noteId
                ? 'No open comments on this card.'
                : canWrite
                  ? 'No open comments. Right-click a card → Comment to start a thread.'
                  : 'No open comments.'}
          </p>
        ) : null}
        {shown.map((thread) => (
          <ThreadView
            key={thread.id}
            thread={thread}
            roster={roster}
            author={author}
            canWrite={canWrite}
            canDelete={canWrite && (thread.authorId === author.id || isHost)}
            title={noteId ? null : titleOf(thread.noteId)}
            onReply={(text) => {
              if (thread.resolved) setShowResolved(false);
              onReply(thread.id, text);
            }}
            onResolve={(resolved) => onResolve(thread.id, resolved)}
            onDelete={() => onDelete(thread.id)}
            onReveal={() => onReveal(thread.noteId)}
          />
        ))}
      </div>
    </section>
  );
});
