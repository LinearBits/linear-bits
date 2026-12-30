import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Item } from '@/content/types';
import type { LessonDef } from '@/content/lessons/types';
import { catalogCacheKey } from '@/content/catalogStore';
import { useCatalog } from '@/content/catalogLive';
import { lockPlanLabel } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { lessonFromBody } from '@/content/lessonBody';
import { isPublicOfflineLessonItem, loadOfflineLesson } from '@/content/offlineLessonSnapshot';
import { isMicroCodingCourseId, microCodingLanguageLabel } from '@/content/microCodingCourses';
import {
  getContentBodyCacheEpoch,
  invalidateContentItem,
  loadContentItemResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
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
import { LessonClassicView } from './LessonClassicView';
import { LessonJumpControls } from './LessonJumpControls';
import {
  LessonGuideAside,
  LessonState,
  lessonHeadingId,
  type LessonActivityCounts,
} from './LessonGuideAside';
import { courseReadingItems } from '@/store/study/pagerItems';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { NOTEBOOK_SKIN_LESSON_IDS } from './notebook/notebookSkinLessonIds';
import { BOOK_PAGE_LESSON_IDS } from './lessonBookLayout';
import type { LessonBookViewProps } from './LessonBookView';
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

function LessonCoachEntry({ item }: { item: Item }) {
  return <AiCoachPopover item={item} context="lesson" />;
}

/** Renders a `kind:'reading'` lesson — no plugin, no frame. */
export function LessonSurface({ item }: { item: Item }) {
  const runtime = useAppRuntime();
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
  const { catalog, source: catalogSource } = useCatalog();
  const authReady = useAuthOptional()?.loading !== true;
  const titleId = useId();
  const pagesRef = useRef<HTMLDivElement>(null);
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
  const [loadAttempt, setLoadAttempt] = useState(0);
  const seenCacheEpoch = useRef({ itemId: item.id, epoch: cacheEpoch });
  if (seenCacheEpoch.current.itemId !== item.id) {
    seenCacheEpoch.current = { itemId: item.id, epoch: cacheEpoch };
  }
  const cacheDropped = seenCacheEpoch.current.epoch !== cacheEpoch;
  const useEmbeddedBody = !cacheDropped && trustEmbeddedBody && item.lessonBody != null;

  type LessonLoadResult = {
    body: unknown;
    fallbackLesson: LessonDef | null;
    bodyLoadError: boolean;
    locked: boolean;
    unlockHint: Item['unlock'];
  };

  const lessonQuery = useMemo(
    () =>
      authReady && !useEmbeddedBody
        ? accountQuery<LessonLoadResult>(
            [
              'learning',
              'lesson-body',
              item.id,
              item.contentVersion,
              lessonId,
              cacheEpoch,
              loadAttempt,
            ],
            async (signal) => {
              const loadFallback = async (): Promise<LessonLoadResult> => {
                if (!trustEmbeddedBody || !isPublicOfflineLessonItem(item.id)) {
                  return {
                    body: null,
                    fallbackLesson: null,
                    bodyLoadError: true,
                    locked: item.locked === true,
                    unlockHint: item.unlock,
                  };
                }
                try {
                  const offlineLesson = await loadOfflineLesson(item.id, lessonId);
                  if (offlineLesson) {
                    markLearnLessonBodyReady(item.id);
                    neighborPrefetch.curriculum(item.id);
                  }
                  return {
                    body: null,
                    fallbackLesson: offlineLesson,
                    bodyLoadError: offlineLesson == null,
                    locked: item.locked === true,
                    unlockHint: item.unlock,
                  };
                } catch {
                  return {
                    body: null,
                    fallbackLesson: null,
                    bodyLoadError: true,
                    locked: item.locked === true,
                    unlockHint: item.unlock,
                  };
                }
              };

              try {
                const result = await loadContentItemResult(item.id, { signal });
                if (!result.ok) {
                  if (result.status === 0 || result.status >= 500) return loadFallback();
                  return {
                    body: null,
                    fallbackLesson: null,
                    bodyLoadError: result.status === 408 || result.status === 429,
                    locked: item.locked === true,
                    unlockHint: item.unlock,
                  };
                }
                const row = result.data;
                if (row?.locked) {
                  const hint = row.unlock;
                  return {
                    body: null,
                    fallbackLesson: null,
                    bodyLoadError: false,
                    locked: true,
                    unlockHint: hint
                      ? {
                          ...(hint.min_plan
                            ? { required_plan: hint.min_plan, min_plan: hint.min_plan }
                            : {}),
                          ...(hint.required_offer_id
                            ? { required_offer_id: hint.required_offer_id }
                            : {}),
                          ...(hint.required_entitlement
                            ? { required_entitlement: hint.required_entitlement }
                            : {}),
                          ...(hint.requires_auth ? { requires_auth: true } : {}),
                        }
                      : item.unlock,
                  };
                }
                const nextBody = row?.lessonBody ?? null;
                if (nextBody != null) {
                  markLearnLessonBodyReady(item.id);
                  neighborPrefetch.curriculum(item.id);
                }
                return {
                  body: nextBody,
                  fallbackLesson: null,
                  bodyLoadError: false,
                  locked: false,
                  unlockHint: item.unlock,
                };
              } catch {
                return loadFallback();
              }
            },
            { staleTime: Infinity },
          )
        : null,
    [
      authReady,
      cacheEpoch,
      item.contentVersion,
      item.id,
      item.locked,
      item.unlock,
      lessonId,
      loadAttempt,
      neighborPrefetch,
      trustEmbeddedBody,
      useEmbeddedBody,
    ],
  );
  const lessonResult = useAccountQuery(lessonQuery);

  useEffect(() => {
    if (authReady && useEmbeddedBody) {
      markLearnLessonBodyReady(item.id);
      neighborPrefetch.curriculum(item.id);
    }
  }, [authReady, item.id, neighborPrefetch, useEmbeddedBody]);

  const bodyCurrent = useEmbeddedBody || (Boolean(lessonQuery) && !lessonResult.isPending);
  const loaded = !useEmbeddedBody && lessonResult.data ? lessonResult.data : null;
  const lazyBody = useEmbeddedBody ? item.lessonBody : (loaded?.body ?? null);
  const fallbackLesson = loaded?.fallbackLesson ?? null;
  const bodyLoadError = loaded?.bodyLoadError ?? false;
  const locked = loaded ? loaded.locked : item.locked === true;
  const unlockHint = loaded?.unlockHint ?? item.unlock;
  const loadingBody = !bodyCurrent;

  // Coercing the body walks every block; memoized so readings writes, appearance
  // prefs and catalog flips re-render without rebuilding the lesson and its pages.
  const fromDb = useMemo(
    () => lessonFromBody(lessonId, item.title, item.summary, item.estimatedMinutes, lazyBody),
    [lessonId, item.title, item.summary, item.estimatedMinutes, lazyBody],
  );
  // Until the body resolves for this item, `locked` and the load flags
  // still describe the lesson paged away from: read that window as loading.
  const paywalled = ((bodyCurrent && locked) || item.locked === true) && !staff;
  const lesson = paywalled || !bodyCurrent ? null : (fromDb ?? fallbackLesson);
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
  const notebookSkin = isNotebookSkinLesson(item.id, runtime);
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
        loading={!paywalled && (!bodyCurrent || loadingBody)}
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
        pagesRef={pagesRef}
        before={
          <LessonJumpControls
            key={item.id}
            pages={pagesRef}
            outline={outline}
            codeCount={activityCounts.codeCount}
          />
        }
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
