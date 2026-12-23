import { memo, useMemo, useState } from 'react';
import { MessageCircleIcon, SendIcon, Trash2Icon, XIcon } from 'lucide-react';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual, studyProblemTitlesSlice } from './studyBoardViews';
import {
  isOwnStudyReaction,
  STUDY_REACTION_EMOJIS,
  type StudyPost,
  type StudyReactor,
} from './studyBoardDocument';
import {
  studyPostThreads,
  studyReactionTallies,
  type StudyReactionTally,
} from './studyBoardSelectors';
import { StudyBoardEmpty } from './StudyBoardEmpty';
import { StudyConfirmRemove } from './StudyConfirmRemove';

/** The handler accepts Ctrl+Enter too; the hint should not promise ⌘ on Windows or Linux. */
const SUBMIT_GLYPH =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')
    ? '⌘↵'
    : 'Ctrl+↵';

const NO_REACTIONS: StudyReactionTally = [];

interface PostProps {
  post: StudyPost;
  reply?: boolean;
  /** This post's reactions, tallied for the whole board at once. */
  tally: StudyReactionTally;
  /** False for a seat that only watches: the tally shows, the buttons do nothing. */
  canReact: boolean;
  onReply?: ((postId: string) => void) | undefined;
  onReact: (postId: string, emoji: string) => void;
  /** Present when this viewer may take the post back (its author, or a moderator). */
  onRemove?: ((postId: string) => void) | undefined;
}

const sameTally = (a: StudyReactionTally, b: StudyReactionTally) =>
  a === b ||
  (a.length === b.length &&
    a.every(
      (row, index) =>
        row.emoji === b[index]!.emoji &&
        row.count === b[index]!.count &&
        row.mine === b[index]!.mine,
    ));

/**
 * A post re-renders only when it, its reactions or this seat's say changed:
 * the board's other edits (a teammate typing a note) leave it as it was.
 * Callbacks take the post id, so the list hands every post the same ones.
 */
const Post = memo(function Post({
  post,
  reply,
  tally,
  canReact,
  onReply,
  onReact,
  onRemove,
}: PostProps) {
  const createdAt = new Date(post.createdAt);
  const validDate = Number.isFinite(createdAt.getTime());
  return (
    <article className={`study-post${reply ? ' study-post--reply' : ''}`}>
      <div className="study-post__avatar" aria-hidden>
        {post.author.slice(0, 2).toUpperCase()}
      </div>
      <div>
        <div className="study-post__meta">
          <strong>{post.author}</strong>
          {validDate ? (
            <time dateTime={createdAt.toISOString()}>
              {createdAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </time>
          ) : null}
        </div>
        <p>{post.text}</p>
        <div className="study-post__tools">
          {onReply ? (
            <button
              tabIndex={0}
              type="button"
              className="study-post__reply"
              onClick={() => onReply(post.id)}
            >
              Reply
            </button>
          ) : null}
          {onRemove ? (
            <StudyConfirmRemove label="Remove discussion post" onConfirm={() => onRemove(post.id)}>
              <Trash2Icon size={13} />
            </StudyConfirmRemove>
          ) : null}
          <div className="study-post__reactions" aria-label="Reactions">
            {STUDY_REACTION_EMOJIS.map((emoji) => {
              const row = tally.find((entry) => entry.emoji === emoji);
              return (
                <button
                  tabIndex={!canReact ? -1 : 0}
                  key={emoji}
                  type="button"
                  aria-pressed={row?.mine === true}
                  aria-label={`${emoji} reaction`}
                  disabled={!canReact}
                  onClick={() => onReact(post.id, emoji)}
                >
                  {emoji}
                  {row?.count ? <small>{row.count}</small> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}, samePost);

function samePost(prev: Readonly<PostProps>, next: Readonly<PostProps>): boolean {
  return (
    prev.post === next.post &&
    prev.reply === next.reply &&
    prev.canReact === next.canReact &&
    prev.onReply === next.onReply &&
    prev.onReact === next.onReact &&
    prev.onRemove === next.onRemove &&
    sameTally(prev.tally, next.tally)
  );
}

interface StudyDiscussionProps {
  board: StudyBoardApi;
  /** Who is reading: their own reactions show pressed. */
  self: StudyReactor;
  contextProblemId?: string | undefined;
  onClearContext: () => void;
  onSelectProblem: (problemId: string) => void;
}

/** Re-renders for the posts, reactions, shelf titles and this seat's say — not for the rest of the board. */
export const StudyDiscussion = memo(
  StudyDiscussionView,
  studyBoardViewEqual<StudyDiscussionProps>([
    'posts',
    'reactions',
    studyProblemTitlesSlice,
    'canDiscuss',
    'canModerate',
  ]),
);

function StudyDiscussionView({
  board,
  self,
  contextProblemId,
  onClearContext,
  onSelectProblem,
}: StudyDiscussionProps) {
  const [postText, setPostText] = useState('');
  const [replyTo, setReplyTo] = useState<string | undefined>();
  const threads = useMemo(() => studyPostThreads(board.posts), [board.posts]);
  // Once per snapshot, not once per post: a busy board re-renders on every
  // teammate's edit, and per-post scans made that posts × reactions.
  const tallies = useMemo(
    () => studyReactionTallies(board.reactions, self),
    [board.reactions, self],
  );
  const titles = useMemo(
    () => new Map(board.problems.map((item) => [item.id, item.title] as const)),
    [board.problems],
  );
  const roots = contextProblemId
    ? threads.roots.filter((post) => post.problemId === contextProblemId)
    : threads.roots;
  const contextTitle = contextProblemId ? titles.get(contextProblemId) : undefined;
  const replyTarget = threads.roots.find((post) => post.id === replyTo);
  const removeFor = (post: StudyPost) =>
    board.canDiscuss && (board.canModerate || isOwnStudyReaction(post, self))
      ? board.removePost
      : undefined;
  const startReply = board.canDiscuss ? setReplyTo : undefined;

  const sendPost = () => {
    if (!postText.trim()) return;
    // A refused post (the board is full, or this seat lost its say) keeps the
    // draft: clearing it threw away what was typed behind a toast.
    if (!board.addPost(postText, contextProblemId ?? replyTarget?.problemId, replyTo)) return;
    setPostText('');
    setReplyTo(undefined);
  };

  return (
    <section
      className="study-workspace__section study-workspace__section--discussion"
      aria-label="Problem discussion"
    >
      <div className="study-workspace__section-head">
        <div>
          <span>03 / Discussion</span>
          <h3>Think out loud</h3>
        </div>
        <MessageCircleIcon size={19} />
      </div>
      {board.problems.length ? (
        <label className="study-discussion__attach">
          <span>About</span>
          <select
            value={contextProblemId ?? ''}
            onChange={(event) => {
              setReplyTo(undefined);
              if (event.target.value) onSelectProblem(event.target.value);
              else onClearContext();
            }}
            aria-label="Attach discussion to a problem"
          >
            <option value="">The whole session</option>
            {board.problems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {contextProblemId ? (
        <div className="study-discussion__filter">
          <span>Discussing {contextTitle || 'a problem'}</span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onClearContext();
              setReplyTo(undefined);
            }}
          >
            Show all <XIcon size={13} />
          </button>
        </div>
      ) : null}
      {roots.length ? (
        <div className="study-discussion-list">
          {roots.map((post) => (
            <div key={post.id} className="study-thread">
              {post.problemId && !contextProblemId ? (
                <span className="study-post__context">
                  On {titles.get(post.problemId) || 'a problem'}
                </span>
              ) : null}
              <Post
                post={post}
                tally={tallies.get(post.id) ?? NO_REACTIONS}
                canReact={board.canDiscuss}
                onReply={startReply}
                onReact={board.toggleReaction}
                onRemove={removeFor(post)}
              />
              {threads.replies.get(post.id)?.map((reply) => (
                <Post
                  key={reply.id}
                  post={reply}
                  reply
                  tally={tallies.get(reply.id) ?? NO_REACTIONS}
                  canReact={board.canDiscuss}
                  onReact={board.toggleReaction}
                  onRemove={removeFor(reply)}
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <StudyBoardEmpty
          icon={MessageCircleIcon}
          title="Keep the reasoning visible"
          body="Ask a question, compare approaches, or explain why a solution works."
        />
      )}
      {board.canDiscuss ? (
        <div className="study-compose">
          {replyTarget ? (
            <div className="study-compose__context">
              <span>Replying to {replyTarget.author}</span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setReplyTo(undefined)}
                aria-label="Cancel reply"
              >
                <XIcon size={13} />
              </button>
            </div>
          ) : null}
          <label htmlFor="study-board-message" className="sr-only">
            Write a discussion post
          </label>
          <textarea
            id="study-board-message"
            value={postText}
            onChange={(event) => setPostText(event.target.value)}
            maxLength={4000}
            placeholder={replyTarget ? 'Add to this thread…' : 'Share a thought or ask your group…'}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                sendPost();
              }
            }}
          />
          <button
            tabIndex={0}
            type="button"
            onClick={sendPost}
            disabled={!postText.trim()}
            aria-label={replyTarget ? 'Send reply' : 'Post discussion message'}
          >
            <SendIcon size={15} /> {replyTarget ? 'Reply' : 'Post'}{' '}
            <span aria-hidden>{SUBMIT_GLYPH}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
