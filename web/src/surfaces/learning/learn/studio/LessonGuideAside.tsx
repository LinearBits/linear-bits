import { Suspense, type ReactNode } from 'react';
import {
  BookOpenIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  Clock3Icon,
  RefreshCwIcon,
} from 'lucide-react';
import type { Item } from '@/content/types';
import { lockPlanLabel } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { cn } from '@/lib/utils/cn';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { LessonPageSkeleton, NotebookLessonPageSkeleton } from '@/shell/RouteFallback';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { LESSON_TYPE_ALONG_PENDING_LABEL } from './LessonClassicView';
import { LessonEncyclopediaChips } from './LessonEncyclopediaChips';

const AddToBoardButton = preloadableLazy(() =>
  import('@/shell/chrome/AddToBoardButton').then((module) => module.AddToBoardButton),
);

export function lessonHeadingId(text: string, index: number): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `lesson-${slug || 'section'}-${index}`;
}

export type LessonOutlineEntry = {
  id: string;
  level: 2 | 3;
  text: string;
};

export type LessonActivityCounts = {
  codeCount: number;
  problemCount: number;
  keyPointCount: number;
};

export function LessonGuideAside({
  itemId,
  title,
  done,
  typeAlongPending = false,
  minutes,
  tags,
  outline,
  activityCounts,
  coach,
  bookFallback = false,
  encyclopediaChips = true,
}: {
  itemId: string;
  title: string;
  done: boolean;
  /** Marked read, but a code snippet still needs its type-along pass. */
  typeAlongPending?: boolean;
  minutes?: number;
  tags: string[];
  outline: LessonOutlineEntry[];
  activityCounts?: LessonActivityCounts;
  coach?: ReactNode;
  bookFallback?: boolean;
  /**
   * Off for notebook-skin lessons: their masthead carries the Tech Encyclopedia
   * chips, and this guide also shows as the book's narrow-width fallback.
   */
  encyclopediaChips?: boolean;
}) {
  return (
    <aside
      className={cn('lesson-guide', bookFallback && 'lesson-guide--book-fallback')}
      aria-label="Lesson guide"
    >
      <div className="lesson-guide__flare" aria-hidden="true" />
      <div className="lesson-guide__header">
        <span className="lesson-guide__icon">
          <BookOpenIcon aria-hidden="true" />
        </span>
        <div>
          <span>Guided lesson</span>
          <strong>
            {done ? 'Complete' : typeAlongPending ? 'Type along to finish' : 'Ready when you are'}
          </strong>
        </div>
        {done ? <CheckCircle2Icon className="lesson-guide__done" aria-hidden="true" /> : null}
        <OrbitButton entityType="item" entityId={itemId} title={title} variant="chip" />
      </div>

      <div className="lesson-guide__meta" aria-label="Lesson details">
        {minutes ? (
          <span>
            <Clock3Icon aria-hidden="true" /> {minutes} min
          </span>
        ) : null}
        {tags.map((tag) => (
          <span key={tag}>{tag.replaceAll('-', ' ')}</span>
        ))}
        <Suspense fallback={null}>
          <AddToBoardButton compact entity={{ kind: 'app', type: 'lesson', id: itemId, title }} />
        </Suspense>
      </div>
      {encyclopediaChips ? <LessonEncyclopediaChips lessonId={itemId} /> : null}

      <div className="lesson-guide__rule" />
      {activityCounts &&
      (activityCounts.codeCount > 0 ||
        activityCounts.problemCount > 0 ||
        activityCounts.keyPointCount > 0) ? (
        <div
          className="mb-2 flex flex-wrap gap-1.5 text-xs text-ink3"
          data-testid="lesson-guide-breakdown"
          aria-label="Lesson activity breakdown"
        >
          {activityCounts.codeCount > 0 ? (
            <span className="rounded bg-panel2 px-2 py-0.5">
              {activityCounts.codeCount} {activityCounts.codeCount === 1 ? 'code lab' : 'code labs'}
            </span>
          ) : null}
          {activityCounts.problemCount > 0 ? (
            <span className="rounded bg-panel2 px-2 py-0.5">
              {activityCounts.problemCount}{' '}
              {activityCounts.problemCount === 1 ? 'practice link' : 'practice links'}
            </span>
          ) : null}
          {activityCounts.keyPointCount > 0 ? (
            <span className="rounded bg-panel2 px-2 py-0.5">
              {activityCounts.keyPointCount}{' '}
              {activityCounts.keyPointCount === 1 ? 'key point' : 'key points'}
            </span>
          ) : null}
        </div>
      ) : null}
      <p className="lesson-guide__label">In this lesson</p>
      {outline.length ? (
        <nav className="lesson-outline" aria-label="Lesson outline">
          {outline.map((entry, index) => (
            <a
              key={entry.id}
              href={`#${entry.id}`}
              className={cn(entry.level === 3 && 'lesson-outline__subsection')}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              {entry.text}
            </a>
          ))}
        </nav>
      ) : (
        <p className="lesson-guide__empty">One focused read, from idea to application.</p>
      )}

      {coach}

      <div className="lesson-guide__finish">
        <CheckCircle2Icon aria-hidden="true" />
        <p>
          <strong>
            {done ? 'Lesson captured' : typeAlongPending ? 'One step left' : 'Close the loop'}
          </strong>
          <span>
            {done
              ? 'Come back when this pattern is due for review.'
              : typeAlongPending
                ? LESSON_TYPE_ALONG_PENDING_LABEL
                : 'Mark it read when you can explain the key invariant.'}
          </span>
        </p>
      </div>
    </aside>
  );
}

export function LessonState({
  loading,
  notebook = false,
  failed,
  locked = false,
  unlock,
  planUnconfirmed = false,
  planPending = false,
  onRecheckPlan,
  onRetry,
  onDone,
  onUnlock,
}: {
  loading: boolean;
  /** Paint the notebook spread's skeleton while the body loads. */
  notebook?: boolean;
  failed: boolean;
  locked?: boolean;
  unlock?: Item['unlock'];
  planUnconfirmed?: boolean;
  planPending?: boolean;
  onRecheckPlan?: () => void;
  onRetry: () => void;
  onDone: () => void;
  onUnlock: () => void;
}) {
  const auth = useAuthOptional();
  const guest = !auth?.profile || auth.isAnonymous;
  const askSignIn = locked && guest;
  const planUnread = locked && !askSignIn && planUnconfirmed;
  const planWaiting = locked && !askSignIn && planPending && !planUnread;
  if (loading && !locked) {
    // The lesson page's own shape while the body loads. A centered spinner
    // card here was one more layout between the route skeleton and the page.
    return (
      <div className="lesson-state-shell" role="status" aria-live="polite">
        <h1 className="sr-only">Loading lesson</h1>
        <p className="sr-only">Preparing the latest lesson content…</p>
        <div className="flex min-w-0 flex-1">
          {notebook ? <NotebookLessonPageSkeleton /> : <LessonPageSkeleton />}
        </div>
      </div>
    );
  }
  const title = locked
    ? askSignIn
      ? 'This lesson starts with a free account'
      : planWaiting
        ? 'Checking your plan…'
        : planUnread
          ? 'We could not confirm your plan'
          : `This lesson is part of ${lockPlanLabel(unlock)}`
    : failed
      ? 'Lesson could not be loaded'
      : 'Lesson content unavailable';
  const detail = locked
    ? askSignIn
      ? 'Sign in free to keep reading — no card needed. Your progress has not been changed.'
      : planWaiting
        ? 'Nothing was charged.'
        : planUnread
          ? 'A subscription you already have stays open. Nothing was charged.'
          : `Upgrade to ${lockPlanLabel(unlock)} to read this lesson — your progress has not been changed.`
    : failed
      ? 'Check your connection and try again. Your progress has not been changed.'
      : 'This lesson has no published content yet. Your progress has not been changed.';

  return (
    <div className="lesson-state-shell">
      <div
        className="lesson-state"
        role={failed || locked ? 'alert' : 'status'}
        {...(!failed && !locked ? { 'aria-live': 'polite' as const } : {})}
      >
        <CircleAlertIcon aria-hidden="true" />
        <h1>{title}</h1>
        <p>{detail}</p>
        <div className="lesson-state__actions">
          <button tabIndex={0} type="button" onClick={onDone}>
            Back to learning
          </button>
          {locked ? (
            askSignIn ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => openAuthDialog({ tab: 'signup', source: 'locked-lesson' })}
                className="lesson-state__primary"
              >
                Sign in free
              </button>
            ) : planWaiting ? null : planUnread ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onRecheckPlan}
                className="lesson-state__primary"
              >
                Check again
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                onClick={onUnlock}
                className="lesson-state__primary"
              >
                Unlock with {lockPlanLabel(unlock)}
              </button>
            )
          ) : failed ? (
            <button tabIndex={0} type="button" onClick={onRetry} className="lesson-state__primary">
              <RefreshCwIcon aria-hidden="true" />
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
