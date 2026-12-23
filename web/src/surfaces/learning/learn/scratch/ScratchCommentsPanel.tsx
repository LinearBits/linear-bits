import { useEffect, useState } from 'react';
import { useLiveCatalog } from '@/content/catalogStore';
import { pagePath } from '@/hooks/appRoute';
import { relativeTime } from '@/lib/utils/relativeTime';
import { listMyOrbitComments, type OrbitComment } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

const MY_COMMENTS_LIMIT = 50;

const ENTITY_LABEL: Record<OrbitComment['entityType'], string> = {
  item: 'Problem',
  memory_room: 'Memory room',
  plan_template: 'Study plan',
  topic: 'Topic',
  course: 'Course',
  scene: 'Scene',
  article: 'Article',
};

/** "build-the-palace" → "Build the palace": the slug is all a comment carries. */
function articleTitleFromSlug(slug: string): string {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ENTITY_LABEL.article;
}

/**
 * The learner's own public comments, newest first.
 *
 * Read from the server on every visit — comments are not a synced store, so
 * there is no local copy to show offline. A failed or refused read is never
 * shown as an empty list: an empty list is a real answer and must not be
 * invented. Without `showEmpty` every state but a non-empty list renders nothing.
 */
export function ScratchCommentsPanel({
  ready,
  onOpenProblem,
  onOpenRoom,
  showEmpty = false,
}: Readonly<{
  /** A settled, signed-in account; the read 401s for anyone else. */
  ready: boolean;
  onOpenProblem: (itemId: string) => void;
  onOpenRoom: (itemId: string) => void;
  /** A host that gives the list its own pane says why it is empty. */
  showEmpty?: boolean;
}>) {
  const enabled = useFeatureFlag('orbit');
  const auth = useAuthOptional();
  const audience = auth?.identityEpoch ?? 0;
  const catalog = useLiveCatalog();
  const [comments, setComments] = useState<readonly OrbitComment[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    // A new audience (account switch) must never keep showing the previous
    // account's comments while its own read is in flight.
    setComments([]);
    setStatus('loading');
    if (!enabled || !ready) return;
    const controller = new AbortController();
    listMyOrbitComments(MY_COMMENTS_LIMIT, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setComments(result.ok ? (result.data?.comments ?? []) : []);
        setStatus(result.ok ? 'ready' : 'failed');
      },
      () => {
        if (controller.signal.aborted) return;
        setComments([]);
        setStatus('failed');
      },
    );
    return () => controller.abort();
  }, [enabled, ready, audience]);

  if (!enabled) return null;
  if (comments.length === 0) {
    if (!showEmpty) return null;
    return (
      <p className="scratch-page__empty" role="status">
        {!ready
          ? auth && !auth.isAnonymous && !auth.loading
            ? 'Your comments load when account sync is back.'
            : 'Sign in to see the comments you post on problems, rooms, and articles.'
          : status === 'loading'
            ? 'Loading your comments…'
            : status === 'failed'
              ? 'Your comments could not be loaded right now.'
              : 'Comments you post on problems, rooms, and articles collect here.'}
      </p>
    );
  }

  return (
    <>
      <p className="scratch-page__comments-note">
        {comments.length === MY_COMMENTS_LIMIT
          ? `Your latest ${MY_COMMENTS_LIMIT} — visible to other learners`
          : 'Visible to other learners'}
      </p>
      <ul className="scratch-page__comments" aria-label="My comments">
        {comments.map((comment) => {
          const item =
            comment.entityType === 'item' || comment.entityType === 'memory_room'
              ? catalog.getItem(comment.entityId)
              : undefined;
          const where = item ? (item.title ?? item.id) : ENTITY_LABEL[comment.entityType];
          const open = item
            ? () =>
                comment.entityType === 'memory_room' ? onOpenRoom(item.id) : onOpenProblem(item.id)
            : null;
          return (
            <li key={comment.id} className="scratch-page__comment">
              <p className="scratch-page__comment-body">{comment.body}</p>
              <p className="scratch-page__comment-meta">
                {open ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="scratch-page__comment-where"
                    onClick={open}
                  >
                    {where}
                  </button>
                ) : comment.entityType === 'article' ? (
                  <a
                    className="scratch-page__comment-where"
                    href={`${pagePath('articles')}/${encodeURIComponent(comment.entityId)}`}
                  >
                    {articleTitleFromSlug(comment.entityId)}
                  </a>
                ) : (
                  <span>{where}</span>
                )}
                {comment.entityType === 'article' ? <span>article</span> : null}
                {item && comment.entityType === 'memory_room' ? <span>memory room</span> : null}
                <span>{relativeTime(comment.createdAt)}</span>
                {comment.editedAt ? <span>edited</span> : null}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
