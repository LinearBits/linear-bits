import { useEffect, useRef, useState } from 'react';
import { MessageCircleIcon, UserRoundIcon } from 'lucide-react';
import { Btn, TextArea } from '@linearbits/shared/ui/formControls';
import { cn } from '@/lib/utils/cn';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import {
  MAX_ORBIT_COMMENT_CHARS,
  orbitCommentLength,
  orbitReactionMeta,
} from '@/lib/orbit/reactions';
import type { OrbitComment } from '@/platform';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import { ReactionGlyph } from '@/surfaces/learning/reactions/ReactionChips';
import { orbitCopy } from './orbitCopy';

function absoluteTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function OrbitCommentRow({
  comment,
  canModerate,
  showVote,
  busy,
  highlighted,
  onEdit,
  onDelete,
}: {
  readonly comment: OrbitComment;
  readonly canModerate: boolean;
  readonly showVote: boolean;
  readonly busy: boolean;
  readonly highlighted: boolean;
  readonly onEdit: (id: string, body: string) => Promise<boolean>;
  readonly onDelete: (id: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const editBoxRef = useRef<HTMLDivElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  /** The edit box closed with the keyboard focus inside it. */
  const refocusEdit = useRef(false);

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [highlighted]);

  // The Edit button and the edit box swap places. Without handing the focus
  // across, it falls back to the dialog (and the next keystrokes land in the
  // composer) as the box opens, or to <body> as it closes.
  useEffect(() => {
    if (!editing) {
      if (refocusEdit.current) editButtonRef.current?.focus({ preventScroll: true });
      refocusEdit.current = false;
      return;
    }
    const box = editRef.current;
    if (!box) return;
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
  }, [editing]);

  const meta = showVote && comment.reaction ? orbitReactionMeta(comment.reaction) : null;
  const name = comment.author?.displayName || orbitCopy.formerLearner;
  const used = orbitCommentLength(draft);
  const over = used > MAX_ORBIT_COMMENT_CHARS;
  const canAct = comment.mine || canModerate;

  const closeEdit = () => {
    refocusEdit.current = editBoxRef.current?.contains(document.activeElement) ?? false;
    setEditing(false);
  };

  const save = async () => {
    const body = draft.trim();
    if (!body || over || busy) return;
    if (body === comment.body || (await onEdit(comment.id, body))) closeEdit();
  };

  return (
    <li
      ref={ref}
      className="orb-comment"
      data-highlight={highlighted ? 'true' : undefined}
      data-mine={comment.mine ? 'true' : undefined}
      data-comment-id={comment.id}
    >
      <span className="orb-comment__avatar" aria-hidden>
        {comment.author ? (
          <ProfileCharacterAvatar seed={comment.author.avatarSeed} size={28} decorative />
        ) : (
          <UserRoundIcon />
        )}
      </span>
      <div className="orb-comment__main">
        <div className="orb-comment__head">
          <span className="orb-comment__name">{name}</span>
          {comment.mine ? <span className="orb-comment__you">{orbitCopy.you}</span> : null}
          {meta ? (
            <span className="orb-comment__vote" data-reaction={meta.key}>
              <ReactionGlyph reaction={meta.key} active />
              {meta.label}
            </span>
          ) : null}
          <time
            className="orb-comment__time"
            dateTime={comment.createdAt}
            title={absoluteTime(comment.createdAt)}
          >
            {relativeTime(comment.createdAt)}
            {comment.editedAt ? ` · ${orbitCopy.edited}` : ''}
          </time>
        </div>
        {editing ? (
          <div ref={editBoxRef} className="orb-comment__edit">
            <TextArea
              ref={editRef}
              rows={2}
              value={draft}
              aria-label={orbitCopy.edit}
              aria-invalid={over || undefined}
              // Read-only, not disabled, while saving, so the focus stays here.
              readOnly={busy}
              aria-busy={busy || undefined}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void save();
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setDraft(comment.body);
                  closeEdit();
                }
              }}
            />
            <div className="orb-comment__edit-foot">
              <span className={cn('orb-compose__count', over && 'orb-compose__count--over')}>
                {over ? orbitCopy.overLimit : orbitCopy.left(MAX_ORBIT_COMMENT_CHARS - used)}
              </span>
              <span className="orb-comment__edit-actions">
                <Btn
                  size="xs"
                  variant="quiet"
                  onClick={() => {
                    setDraft(comment.body);
                    closeEdit();
                  }}
                >
                  {orbitCopy.cancel}
                </Btn>
                <Btn
                  size="xs"
                  variant="primary"
                  disabled={!draft.trim() || over || busy}
                  onClick={() => void save()}
                >
                  {orbitCopy.save}
                </Btn>
              </span>
            </div>
          </div>
        ) : (
          <p className="orb-comment__body">{comment.body}</p>
        )}
        {!editing && canAct ? (
          <div className="orb-comment__actions" data-armed={armed ? 'true' : undefined}>
            {armed ? (
              <>
                <span className="orb-comment__confirm">
                  {comment.mine ? orbitCopy.confirmDelete : orbitCopy.moderatorConfirm}
                </span>
                <button
                  tabIndex={busy ? -1 : 0}
                  type="button"
                  className="orb-comment__action orb-comment__action--danger"
                  disabled={busy}
                  onClick={() => {
                    setArmed(false);
                    void onDelete(comment.id);
                  }}
                >
                  {comment.mine ? orbitCopy.delete : orbitCopy.moderatorDelete}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="orb-comment__action"
                  onClick={() => setArmed(false)}
                >
                  {orbitCopy.cancel}
                </button>
              </>
            ) : (
              <>
                {comment.mine ? (
                  <button
                    tabIndex={0}
                    ref={editButtonRef}
                    type="button"
                    className="orb-comment__action"
                    onClick={() => {
                      setDraft(comment.body);
                      setEditing(true);
                    }}
                  >
                    {orbitCopy.edit}
                  </button>
                ) : null}
                <button
                  tabIndex={0}
                  type="button"
                  className="orb-comment__action orb-comment__action--danger"
                  onClick={() => setArmed(true)}
                >
                  {comment.mine ? orbitCopy.delete : orbitCopy.moderatorDelete}
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function OrbitComments({
  comments,
  count,
  canModerate,
  showVotes,
  busy,
  hasMore,
  highlightId,
  signedIn,
  onEdit,
  onDelete,
  onLoadMore,
}: {
  readonly comments: readonly OrbitComment[];
  readonly count: number;
  readonly canModerate: boolean;
  /** Show each author's vote beside their name (entities that take votes). */
  readonly showVotes: boolean;
  readonly busy: boolean;
  readonly hasMore: boolean;
  readonly highlightId: string | null;
  readonly signedIn: boolean;
  readonly onEdit: (id: string, body: string) => Promise<boolean>;
  readonly onDelete: (id: string) => Promise<boolean>;
  readonly onLoadMore: () => void;
}) {
  const [query, setQuery] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);
  useEffect(() => {
    if (!highlightId) return;
    setQuery('');
    setMineOnly(false);
  }, [highlightId]);
  const search = query.trim().toLowerCase();
  const visible = comments.filter(
    (comment) =>
      (!mineOnly || comment.mine) &&
      (comment.body.toLowerCase().includes(search) ||
        comment.author?.displayName.toLowerCase().includes(search)),
  );
  if (oldestFirst) visible.reverse();
  return (
    <section className="orb-comments" aria-label={orbitCopy.commentsHeading(count)}>
      {comments.length > 1 || hasMore || search || mineOnly ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input
            type="search"
            className="h-8 min-w-0 flex-1 rounded-md border border-edge bg-bg px-2 text-xs text-ink focus-visible:outline-accent"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={orbitCopy.searchComments}
            aria-label={orbitCopy.searchComments}
          />
          {signedIn ? (
            <Btn
              variant="quiet"
              size="xs"
              aria-pressed={mineOnly}
              onClick={() => setMineOnly(!mineOnly)}
            >
              {orbitCopy.myComments}
            </Btn>
          ) : null}
          <Btn
            variant="quiet"
            size="xs"
            aria-pressed={oldestFirst}
            onClick={() => setOldestFirst(!oldestFirst)}
          >
            {orbitCopy.oldestFirst}
          </Btn>
          {search || mineOnly ? (
            <span role="status" className="text-xs text-ink2">
              {orbitCopy.matchCount(visible.length, comments.length)}
            </span>
          ) : null}
        </div>
      ) : null}
      {comments.length === 0 ? (
        signedIn ? (
          <div className="orb-empty">
            <MessageCircleIcon aria-hidden />
            <strong>{orbitCopy.noComments}</strong>
            <span>{orbitCopy.noCommentsHint}</span>
          </div>
        ) : (
          <p className="orb-empty orb-empty--quiet">{orbitCopy.noComments}</p>
        )
      ) : (
        <ol className="orb-comments__list">
          {visible.map((comment) => (
            <OrbitCommentRow
              key={comment.id}
              comment={comment}
              canModerate={canModerate}
              showVote={showVotes}
              busy={busy}
              highlighted={comment.id === highlightId}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </ol>
      )}
      {hasMore ? (
        <Btn className="orb-more" variant="quiet" size="xs" disabled={busy} onClick={onLoadMore}>
          {busy ? orbitCopy.loadingMore : orbitCopy.loadMore}
        </Btn>
      ) : null}
    </section>
  );
}
