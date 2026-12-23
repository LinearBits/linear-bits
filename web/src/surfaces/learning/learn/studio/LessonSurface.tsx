import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  BookOpenIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  Clock3Icon,
  RefreshCwIcon,
} from 'lucide-react';
import type { Item } from '@/content/types';
import type { LessonDef } from '@/content/lessons/types';
import { catalog, catalogCacheKey } from '@/content/catalogStore';
import { useCatalog } from '@/content/catalogLive';
import { lockPlanLabel } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { lessonFromBody } from '@/content/lessonBody';
import { isPublicOfflineLessonItem, loadOfflineLesson } from '@/content/offlineLessonSnapshot';
import { isMicroCodingCourseId, microCodingLanguageLabel } from '@/content/microCodingCourses';
import {
  getContentBodyCacheEpoch,
  invalidateContentItem,
  loadContentItemResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { useNeighborPrefetch } from '@/surfaces/learning/learn/studio/prefetchStudioNeighbors';
import { markLearnLessonBodyReady } from '@/lib/performance/learnLoadTiming';
import { useBookAppearancePrefs } from '@/store/user-prefs/bookAppearancePrefs';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { markRead, unmarkRead, useReadingDone } from '@/store/persistence';
import { useLearningStateResolver } from '@/store/study';
import { recordLearningEvent, stableLearningEventId } from '@/store/persistence/learningEventQueue';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { AiCoachPopover } from '@/surfaces/learning/learn/ai/AiCoachPopover';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { cn } from '@/lib/utils/cn';
import {
  partitionLessonBlocks,
  partitionLessonBookBlocks,
  partitionMicroCodingLessonBlocks,
  type IndexedLessonBlock,
} from './lessonPagePartition';
import { BookSpreadShell } from '@/surfaces/learning/book';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { BOOK_PAGE_LESSON_IDS } from './lessonBookLayout';
import type { LessonBookViewProps } from './LessonBookView';
import { LESSON_TYPE_ALONG_PENDING_LABEL, LessonClassicView } from './LessonClassicView';
import { LessonEncyclopediaChips } from './LessonEncyclopediaChips';
import { courseReadingItems } from '@/store/study/pagerItems';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { NOTEBOOK_SKIN_LESSON_IDS } from './notebook/notebookSkinLessonIds';
import { LessonBlockView } from './LessonBlockView';
import { FeedbackPrompt } from '@linearbits/shared/feedback/FeedbackPrompt';
import { FeatureGate } from '@/shell/config/FeatureGate';
import { LessonPageSkeleton, NotebookLessonPageSkeleton } from '@/shell/RouteFallback';
import { LazyBoundary } from '@/shell/LazyBoundary';
import { lazyOf, preloadableLazy } from '@/shell/preloadableLazy';
import { notebookLessonViewImport } from './notebook/notebookLessonViewImport';
import './lesson-surface.css';

const NotebookLessonView = lazyOf(notebookLessonViewImport, (module) => module.default);
// Lazy: this route sits at its deferred-file budget (bundle-budget.mjs).
const LessonBookView = preloadableLazy(() =>
  import('./LessonBookView').then((module) => module.LessonBookView),
);
const AddToBoardButton = preloadableLazy(() =>
  import('@/shell/chrome/AddToBoardButton').then((module) => module.AddToBoardButton),
);

function lessonHeadingId(text: string, index: number): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `lesson-${slug || 'section'}-${index}`;
}

type LessonOutlineEntry = {
  id: string;
  level: 2 | 3;
  text: string;
};

type LessonActivityCounts = {
  codeCount: number;
  problemCount: number;
  keyPointCount: number;
};

function LessonGuideAside({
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

function LessonCoachEntry({ item }: { item: Item }) {
  return <AiCoachPopover item={item} context="lesson" />;
}

/** Renders a `kind:'reading'` lesson — no plugin, no frame. */
export function LessonSurface({ item }: { item: Item }) {
  const { backToBrowse, enterCourseMap, openProblem, enterStore } = useWorkspaceNavigation();
  const coachAvailable = useAiCoachAvailable();
  // Memoized blocks need a callback that keeps its identity across navigation re-renders.
  const openProblemRef = useRef(openProblem);
  useEffect(() => {
    openProblemRef.current = openProblem;
  }, [openProblem]);
  const onOpenProblem = useCallback((id: string) => openProblemRef.current(id), []);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const staff = useStaffAccess();
  const neighborPrefetch = useNeighborPrefetch();
  const { canMark: canSaveProgress, requireAccount } = usePersonalizationAccess();
  const savedDone = useReadingDone(item.id);
  const read = canSaveProgress && savedDone;
  // Completion is the shared resolver's verdict, the one the map, course
  // progress, unlocks and the completion latch read. A reading with code also
  // needs a type-along pass, so "read" alone is not "complete".
  const resolvedComplete = useLearningStateResolver()(item).completed;
  const done = read && resolvedComplete;
  const typeAlongPending = read && !resolvedComplete;
  const [appearance] = useBookAppearancePrefs();
  const { source: catalogSource } = useCatalog();
  const authReady = useAuthOptional()?.loading !== true;
  const titleId = useId();
  const lessonId = item.lessonId ?? item.id;
  // The static/offline catalog snapshot ships every lesson body — including
  // paywalled ones — for offline reading. Only the live, entitlement-aware
  // catalog (and the per-item endpoint, which re-checks the paywall server-side
  // on every request) can be trusted to say a body is safe to render unlocked.
  const trustEmbeddedBody = catalogSource === 'api' && item.locked !== true;
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  const [bodyState, setBodyState] = useState<{
    itemId: string;
    contentVersion: string;
    epoch: number;
    body: unknown;
  }>(() => ({
    itemId: item.id,
    contentVersion: item.contentVersion,
    epoch: cacheEpoch,
    body: trustEmbeddedBody ? item.lessonBody : null,
  }));
  const bodyCurrent =
    bodyState.itemId === item.id &&
    bodyState.contentVersion === item.contentVersion &&
    bodyState.epoch === cacheEpoch;
  // Paging to a lesson whose trusted body already rides on the catalog item:
  // the body effect has not run for it yet, but nothing it does changes what
  // renders. Waiting for it unmounted the whole book for a skeleton commit and
  // mounted it again. Same cache epoch only — a dropped cache must refetch.
  const embeddedBodyCurrent =
    !bodyCurrent && bodyState.epoch === cacheEpoch && trustEmbeddedBody && item.lessonBody != null;
  const lazyBody = bodyCurrent ? bodyState.body : embeddedBodyCurrent ? item.lessonBody : null;
  const [loadingBody, setLoadingBody] = useState(!trustEmbeddedBody || item.lessonBody == null);
  const [fallbackLesson, setFallbackLesson] = useState<LessonDef | null>(null);
  const [loadingFallback, setLoadingFallback] = useState(false);
  const [bodyLoadError, setBodyLoadError] = useState(false);
  const [locked, setLocked] = useState(item.locked === true);
  const [unlockHint, setUnlockHint] = useState(item.unlock);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const seenCacheEpoch = useRef(cacheEpoch);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const setLazyBody = (body: unknown) =>
      setBodyState({
        itemId: item.id,
        contentVersion: item.contentVersion,
        epoch: cacheEpoch,
        body,
      });
    const cacheDropped = seenCacheEpoch.current !== cacheEpoch;
    seenCacheEpoch.current = cacheEpoch;
    setFallbackLesson(null);
    setLoadingFallback(false);
    setBodyLoadError(false);
    setLocked(item.locked === true);
    setUnlockHint(item.unlock);
    // A dropped body cache means the embedded lesson was painted for the
    // previous viewer. Refetch it instead of putting that body back on screen.
    if (!cacheDropped && trustEmbeddedBody && item.lessonBody != null) {
      setLazyBody(item.lessonBody);
      setLoadingBody(false);
      markLearnLessonBodyReady(item.id);
      neighborPrefetch.curriculum(item.id);
      return;
    }

    // Catalog omits lesson_body, or the body isn't trustworthy yet (static
    // catalog / unconfirmed entitlement) — always confirm via the per-item
    // endpoint, which applies server-side paywall gating on every request.
    setLazyBody(null);
    setLoadingBody(true);
    const loadFallback = async () => {
      setLazyBody(null);
      setLoadingBody(false);
      if (!trustEmbeddedBody || !isPublicOfflineLessonItem(item.id)) {
        setBodyLoadError(true);
        setLoadingFallback(false);
        return;
      }
      setLoadingFallback(true);
      let offlineLesson: Awaited<ReturnType<typeof loadOfflineLesson>> = null;
      try {
        offlineLesson = await loadOfflineLesson(item.id, lessonId);
      } catch {
        if (cancelled) return;
        setFallbackLesson(null);
        setBodyLoadError(true);
        setLoadingFallback(false);
        return;
      }
      if (cancelled) return;
      setFallbackLesson(offlineLesson);
      setBodyLoadError(offlineLesson == null);
      setLoadingFallback(false);
      if (offlineLesson) {
        markLearnLessonBodyReady(item.id);
        neighborPrefetch.curriculum(item.id);
      }
    };
    const bodyRequest = new AbortController();
    void loadContentItemResult(item.id, { signal: bodyRequest.signal })
      .then(async (result) => {
        if (cancelled) return;
        if (!result.ok) {
          if (result.status === 0 || result.status >= 500) await loadFallback();
          else {
            setLazyBody(null);
            // 401/402/404 are authoritative answers. A rate limit or a request
            // timeout is a failed load and gets the Retry affordance.
            setBodyLoadError(result.status === 408 || result.status === 429);
            setLoadingFallback(false);
            setLoadingBody(false);
          }
          return;
        }
        const row = result.data;
        if (row?.locked) {
          setLocked(true);
          if (row.unlock) {
            const hint = row.unlock;
            setUnlockHint({
              ...(hint.min_plan ? { required_plan: hint.min_plan, min_plan: hint.min_plan } : {}),
              ...(hint.required_offer_id ? { required_offer_id: hint.required_offer_id } : {}),
              ...(hint.required_entitlement
                ? { required_entitlement: hint.required_entitlement }
                : {}),
              ...(hint.requires_auth ? { requires_auth: true } : {}),
            });
          }
          setLazyBody(null);
          setLoadingFallback(false);
          setLoadingBody(false);
          return;
        }
        const nextBody = row?.lessonBody ?? null;
        setLazyBody(nextBody);
        setLoadingFallback(false);
        setLoadingBody(false);
        if (nextBody != null) {
          markLearnLessonBodyReady(item.id);
          neighborPrefetch.curriculum(item.id);
        }
      })
      .catch(async () => {
        if (cancelled) return;
        await loadFallback();
      });
    return () => {
      cancelled = true;
      // Paging past a lesson withdraws its body request; the cache cancels the GET
      // once no other reader still waits for it (prefetch hints do not count).
      bodyRequest.abort();
    };
  }, [
    item.id,
    item.contentVersion,
    item.lessonBody,
    item.locked,
    item.unlock,
    lessonId,
    trustEmbeddedBody,
    loadAttempt,
    authReady,
    cacheEpoch,
    neighborPrefetch,
  ]);

  // Coercing the body walks every block; memoized so readings writes, appearance
  // prefs and catalog flips re-render without rebuilding the lesson and its pages.
  const fromDb = useMemo(
    () => lessonFromBody(lessonId, item.title, item.summary, item.estimatedMinutes, lazyBody),
    [lessonId, item.title, item.summary, item.estimatedMinutes, lazyBody],
  );
  // Until the body effect has run for this item, `locked` and the load flags
  // still describe the lesson paged away from: read that window as loading.
  const paywalled = ((bodyCurrent && locked) || item.locked === true) && !staff;
  // The offline fallback still belongs to the lesson paged away from until the
  // effect clears it.
  const lesson =
    paywalled || !(bodyCurrent || embeddedBodyCurrent)
      ? null
      : (fromDb ?? (bodyCurrent ? fallbackLesson : null));
  const breadcrumb = catalog.breadcrumb(item.id);
  const course = breadcrumb.course;
  const topicTitle = breadcrumb.topic?.title;
  const microCourseId = isMicroCodingCourseId(item.courseId)
    ? item.courseId
    : isMicroCodingCourseId(course?.id)
      ? course.id
      : undefined;
  const microLanguage = microCodingLanguageLabel(microCourseId);
  const isMicroCodingLesson = microCourseId !== undefined;
  const notebookSkin = isNotebookSkinLesson(item.id);
  /** Lesson books read as one numbered sequence ("Lesson 3 of 7") through their course. */
  const isSequencedLessonCourse =
    notebookSkin || isMicroCodingLesson || course?.id === 'algorithm-patterns';
  const catalogSnapshot = catalogCacheKey(catalog);
  const microCourseLessons = useMemo(
    () => (isSequencedLessonCourse ? (courseReadingItems(catalogSnapshot, item.id) ?? []) : []),
    [isSequencedLessonCourse, catalogSnapshot, item.id],
  );
  const usesCompactGrid = isMicroCodingLesson || notebookSkin || BOOK_PAGE_LESSON_IDS.has(lessonId);
  // Start the book chunk beside the body request. Left to the lazy render, it
  // was only requested once the body had arrived — two round trips in series.
  const bookChunkWanted = usesCompactGrid && !notebookSkin && item.locked !== true;
  useEffect(() => {
    if (bookChunkWanted) void LessonBookView.preload().catch(() => undefined);
  }, [bookChunkWanted]);
  const surfaceClassName = cn(
    'lesson-surface',
    usesCompactGrid && 'lesson-surface--compact-grid',
    usesCompactGrid && 'lesson-surface--book-pages',
    isMicroCodingLesson && 'lesson-surface--micro-coding',
  );
  const outline = useMemo(
    () =>
      lesson
        ? lesson.blocks.flatMap((block, index) =>
            block.kind === 'heading'
              ? [{ id: lessonHeadingId(block.text, index), level: block.level, text: block.text }]
              : [],
          )
        : [],
    [lesson],
  );
  const pagePartition = useMemo(
    () =>
      lesson && usesCompactGrid
        ? // Hand-designed notebook courses keep their authored Reference | Practice pages.
          isMicroCodingLesson || NOTEBOOK_SKIN_LESSON_IDS.has(item.id)
          ? partitionMicroCodingLessonBlocks(lesson.blocks)
          : notebookSkin
            ? partitionLessonBookBlocks(lesson.blocks)
            : partitionLessonBlocks(lesson.blocks)
        : null,
    [lesson, usesCompactGrid, isMicroCodingLesson, notebookSkin, item.id],
  );

  const completeLesson = () => {
    if (read) return;
    if (!requireAccount()) return;
    markRead(item.id);
    recordLearningEvent({
      eventId: stableLearningEventId(`lesson-read:${item.id}:${item.contentVersion}`),
      itemId: item.id,
      skillIds: item.skillIds,
      source: 'lesson',
      contentVersion: item.contentVersion,
      correct: true,
      policyVersion: 'lesson-read-v1',
    });
  };

  if (!lesson) {
    const state = (
      <LessonState
        loading={!paywalled && (!bodyCurrent || loadingBody || loadingFallback)}
        notebook={notebookSkin}
        failed={bodyCurrent && bodyLoadError}
        locked={paywalled}
        unlock={unlockHint}
        planUnconfirmed={planUnconfirmed}
        planPending={planStillUnread}
        onRecheckPlan={() => void entitlements?.refresh?.()}
        onRetry={() => {
          invalidateContentItem(item.id);
          setLoadAttempt((attempt) => attempt + 1);
        }}
        onDone={backToBrowse}
        onUnlock={() => {
          if (staff || planStillUnread) return;
          if (!premiumUpgrade) {
            enterStore();
            return;
          }
          premiumUpgrade.open({
            source: 'locked-lesson',
            planId: unlockHint?.required_plan ?? unlockHint?.min_plan ?? 'pro',
            title: `Unlock ${item.title}`,
            lede: `Choose your ${lockPlanLabel(unlockHint)} cadence and continue to secure checkout without navigating away from this lesson.`,
            featureLabel: item.title,
          });
        }}
      />
    );
    return (
      <div className={surfaceClassName} data-micro-language={microLanguage?.toLowerCase()}>
        <BookSpreadShell
          theme={appearance.theme}
          typeSize={appearance.typeSize}
          surface="lesson"
          ariaLabel="Lesson content"
        >
          {state}
        </BookSpreadShell>
      </div>
    );
  }

  const minutes = item.estimatedMinutes ?? lesson.estimatedMinutes;
  const microLessonIndex = microCourseLessons.findIndex((entry) => entry.id === item.id);
  const microLessonPosition =
    microLessonIndex >= 0
      ? { current: microLessonIndex + 1, total: microCourseLessons.length }
      : undefined;
  const tags = (item.tags.length ? item.tags : (lesson.tags ?? [])).slice(0, 3);

  const renderBlock = (entry: IndexedLessonBlock) => {
    const { index, block } = entry;
    return (
      <div
        key={index}
        className={cn(
          'lesson-block',
          `lesson-block--${block.kind}`,
          index === 0 && block.kind === 'prose' && 'lesson-block--lead',
        )}
      >
        <LessonBlockView
          block={block}
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          topicId={item.topicId}
          microVisual={isMicroCodingLesson}
          microLanguage={microLanguage}
          blockIndex={index}
          onOpenProblem={onOpenProblem}
          {...(block.kind === 'heading' ? { headingId: lessonHeadingId(block.text, index) } : {})}
        />
      </div>
    );
  };

  const onToggleComplete = () => (read ? unmarkRead(item.id) : completeLesson());
  const activityCounts: LessonActivityCounts = {
    codeCount: lesson.blocks.filter((b) => b.kind === 'code').length,
    problemCount: lesson.blocks.filter((b) => b.kind === 'problemRef').length,
    keyPointCount: lesson.blocks.reduce(
      (sum, b) => (b.kind === 'keyPoints' ? sum + (b.points?.length ?? 0) : sum),
      0,
    ),
  };
  const guide = (
    <LessonGuideAside
      key={item.id}
      itemId={item.id}
      title={lesson.title}
      done={done}
      typeAlongPending={typeAlongPending}
      {...(minutes ? { minutes } : {})}
      tags={tags}
      outline={outline}
      activityCounts={activityCounts}
      {...(!pagePartition && coachAvailable ? { coach: <LessonCoachEntry item={item} /> } : {})}
      {...(pagePartition ? { bookFallback: true } : {})}
      encyclopediaChips={!notebookSkin}
    />
  );

  const bookViewProps: LessonBookViewProps | null = pagePartition
    ? {
        bookId: item.id,
        titleId,
        title: lesson.title,
        ...(lesson.summary ? { summary: lesson.summary } : {}),
        ...(topicTitle ? { topicTitle } : {}),
        ...(course?.title ? { courseTitle: course.title } : {}),
        ...(tags.length ? { tags } : {}),
        ...(microLanguage ? { microLanguage } : {}),
        ...(minutes ? { minutes } : {}),
        ...(microLessonPosition ? { position: microLessonPosition } : {}),
        isMicroCodingLesson,
        done,
        typeAlongPending,
        onToggleComplete,
        left: pagePartition.left,
        right: pagePartition.right,
        renderBlock,
        guide,
        ...(coachAvailable ? { coach: <LessonCoachEntry key={item.id} item={item} /> } : {}),
      }
    : null;

  return (
    <div
      className={surfaceClassName}
      data-micro-language={microLanguage?.toLowerCase()}
      {...(notebookSkin ? { 'data-lesson-skin': 'notebook' } : {})}
    >
      <BookSpreadShell
        theme={appearance.theme}
        typeSize={appearance.typeSize}
        surface="lesson"
        ariaLabelledBy={titleId}
      >
        {bookViewProps ? (
          notebookSkin ? (
            // The skin's own page shape while its chunk lands, never the
            // standard book: that painted the lesson twice, then restyled it.
            <LazyBoundary fallback={<NotebookLessonPageSkeleton />}>
              <NotebookLessonView {...bookViewProps} lessonBody={lazyBody} />
            </LazyBoundary>
          ) : (
            <LazyBoundary fallback={<LessonPageSkeleton />}>
              <LessonBookView {...bookViewProps} />
            </LazyBoundary>
          )
        ) : (
          <LessonClassicView
            itemId={item.id}
            titleId={titleId}
            title={lesson.title}
            {...(lesson.summary ? { summary: lesson.summary } : {})}
            {...(topicTitle ? { topicTitle } : {})}
            isMicroCodingLesson={isMicroCodingLesson}
            {...(microLanguage ? { microLanguage } : {})}
            done={done}
            typeAlongPending={typeAlongPending}
            onToggleComplete={onToggleComplete}
            backToBrowse={backToBrowse}
            {...(course ? { course } : {})}
            enterCourseMap={enterCourseMap}
            articleBlocks={
              <>
                {lesson.blocks.map((block, index) => renderBlock({ index, block }))}
                <FeatureGate flags={['feedback']}>
                  <FeedbackPrompt
                    target={{ type: 'lesson', id: lesson.id, label: lesson.title }}
                    prompt="Was this lesson helpful?"
                  />
                </FeatureGate>
              </>
            }
            guide={guide}
          />
        )}
      </BookSpreadShell>
    </div>
  );
}

function LessonState({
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
          : // Not the literal "Pro": the body directly below already names the real
            // plan via `lockPlanLabel`, so a Starter lock read "part of Pro" over
            // "Upgrade to Starter".
            `This lesson is part of ${lockPlanLabel(unlock)}`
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
