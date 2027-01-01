import { useId, useMemo } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { getBrowseItemsForCategory } from '@/content/browse';
import { courseLessonLeafCategories } from '@/content/builtInCourseSources';
import { useLiveCatalog } from '@/content/catalogStore';
import { Meter } from '@linearbits/design/components';
import { useLearningStateResolver } from '@/store/study';
import { getCategoriesForTrack, type BrowseCategory, type BrowseTrack } from '@/content/taxonomy';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { parseBrowseNavKey } from './appSidebarNavKeys';
import { ROW, ROW_CURRENT, ROW_IDLE, ROW_TRAIL } from './appSidebarRow';
import { LeafBullet, TreeNode, Twisty } from './appSidebarTree';

function CourseTopics({
  track,
  categories,
  activeCategoryId,
  onPickTopic,
}: {
  track: BrowseTrack;
  categories: ReadonlyArray<{ id: string; title: string }>;
  activeCategoryId: string | null;
  onPickTopic: (track: BrowseTrack, categoryId: string) => void;
}) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  // Counted when the inputs move, not on every hover, route and header tick.
  const rows = useMemo(
    () =>
      categories.map((cat) => {
        const problems = getBrowseItemsForCategory(cat.id, catalog);
        return {
          cat,
          total: problems.length,
          done: problems.filter((item) => learningStateFor(item).completed).length,
        };
      }),
    [catalog, categories, learningStateFor],
  );
  return (
    <div className="flex flex-col gap-px">
      {rows.map(({ cat, total, done }) => {
        if (total === 0) return null;
        const active = activeCategoryId === cat.id;
        return (
          <TreeNode key={cat.id} depth={1}>
            <button
              tabIndex={0}
              type="button"
              data-sidebar-destination
              onClick={() => {
                recordEngagement('library_viewed', {
                  section: 'library',
                  feature: 'library',
                  action: 'category',
                  contentId: cat.id,
                });
                onPickTopic(track, cat.id);
              }}
              title={`${cat.title} · ${done}/${total}`}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'app-sidebar__topic flex min-w-0 flex-1 flex-col gap-0.5 text-start transition-colors',
                active ? ROW_CURRENT : ROW_IDLE,
              )}
            >
              <span className="flex min-w-0 items-center gap-1">
                <LeafBullet />
                <span className="min-w-0 flex-1 truncate">{cat.title}</span>
                <span
                  className="app-sidebar__progress-count shrink-0"
                  data-started={done > 0 ? 'true' : undefined}
                >
                  {done}/{total}
                </span>
              </span>
              {/* Count text carries the progress; the bar is visual only — and an
                  empty bar on every untouched topic was ten rows of furniture
                  saying nothing, so it appears once there is progress to show. */}
              {done > 0 ? (
                <span aria-hidden className="contents">
                  <Meter
                    value={done}
                    max={Math.max(total, 1)}
                    tone="good"
                    height={2}
                    label={`${cat.title} progress`}
                  />
                </span>
              ) : null}
            </button>
          </TreeNode>
        );
      })}
    </div>
  );
}

/**
 * Direct lesson rows from the categories that register them.
 */
function CourseLessons({
  categories,
  activeItemId,
  onOpen,
}: {
  categories: ReadonlyArray<{ id: string }>;
  /** Item currently open in the workspace, or null when none is focused. */
  activeItemId: string | null;
  onOpen: (id: string) => void;
}) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const lessons = useMemo(() => {
    const seen = new Set<string>();
    return categories.flatMap((cat) =>
      getBrowseItemsForCategory(cat.id, catalog).filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      }),
    );
  }, [categories, catalog]);
  return (
    <div className="flex flex-col gap-px">
      {lessons.map((lesson) => {
        const lock = catalogLockPresentation(lesson, lockVerdictFor(lesson.id), lockHold);
        const done = learningStateFor(lesson).completed;
        const current = activeItemId === lesson.id;
        return (
          <TreeNode key={lesson.id} depth={1}>
            <button
              tabIndex={0}
              type="button"
              data-sidebar-destination
              onClick={() => {
                recordEngagement('library_viewed', {
                  section: 'library',
                  feature: 'library',
                  action: 'lesson',
                  contentId: lesson.id,
                });
                onOpen(lesson.id);
              }}
              title={lesson.title}
              aria-label={`${lesson.title}${done ? ', done' : ''}${lock.ariaSuffix}`}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'app-sidebar__topic flex min-w-0 flex-1 items-center gap-1 text-start transition-colors',
                current ? ROW_CURRENT : ROW_IDLE,
              )}
            >
              {done ? (
                <CheckIcon
                  className="app-sidebar__lesson-done shrink-0"
                  strokeWidth={2.5}
                  aria-hidden
                />
              ) : (
                <LeafBullet />
              )}
              <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
              {lock.locked ? (
                <ContentLockChip unlock={lock.unlock} itemKind={lesson.kind} className="shrink-0" />
              ) : null}
            </button>
          </TreeNode>
        );
      })}
    </div>
  );
}

/**
 * Completion across a whole track, deduped by item — topics share problems
 * (a two-pointer problem can sit in Arrays and in Two Pointers), and counting
 * it twice would let a learner finish "121 of 120".
 */
function useTrackProgress(categories: ReadonlyArray<{ id: string }>) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  return useMemo(() => {
    const seen = new Set<string>();
    let done = 0;
    for (const cat of categories) {
      for (const item of getBrowseItemsForCategory(cat.id, catalog)) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        if (learningStateFor(item).completed) done += 1;
      }
    }
    return { done, total: seen.size };
  }, [catalog, categories, learningStateFor]);
}

function TrackRow({
  track,
  categories,
  browse,
  openCourses,
  activeItemId,
  trailTrackId,
  onPickCourse,
  onPickTopic,
  onToggleCourse,
  onOpenItem,
}: {
  track: BrowseTrack;
  categories: ReadonlyArray<BrowseCategory>;
  browse: ReturnType<typeof parseBrowseNavKey>;
  openCourses: readonly string[];
  activeItemId: string | null;
  trailTrackId: string | null;
  onPickCourse: (track: BrowseTrack) => void;
  onPickTopic: (track: BrowseTrack, categoryId: string) => void;
  onToggleCourse: (trackId: string) => void;
  onOpenItem: (id: string) => void;
}) {
  const progressId = useId();
  const progress = useTrackProgress(categories);
  const Logo = microCodingLogo(track.id);
  const Icon = courseIcon(track.icon);
  const { topicCategories, lessonCategories } = useMemo(
    () => ({
      topicCategories: categories.filter(({ id }) => !courseLessonLeafCategories.has(id)),
      lessonCategories: categories.filter(({ id }) => courseLessonLeafCategories.has(id)),
    }),
    [categories],
  );
  const topicsOpen = categories.length > 0 && openCourses.includes(track.id);
  const active = (browse.trackId ?? trailTrackId) === track.id;
  // Defer aria-current to the topic row when one is showing.
  const topicCurrent =
    topicsOpen &&
    !browse.map &&
    browse.categoryId != null &&
    topicCategories.some((c) => c.id === browse.categoryId);
  // On the map route the "Map" nav item is already the current page; the
  // course stays highlighted, not marked.
  const courseCurrent = browse.trackId === track.id && !topicCurrent && !browse.map;
  return (
    <>
      <TreeNode depth={0}>
        <button
          tabIndex={0}
          type="button"
          data-sidebar-destination
          data-active={active ? 'true' : undefined}
          onClick={() => {
            recordEngagement('library_viewed', {
              section: 'library',
              feature: 'library',
              action: 'track',
              contentId: track.id,
            });
            onPickCourse(track);
          }}
          title={
            progress.total > 0
              ? `${track.title} · ${progress.done}/${progress.total} done`
              : track.title
          }
          aria-label={track.title}
          aria-describedby={progress.total > 0 ? progressId : undefined}
          aria-current={courseCurrent ? 'page' : undefined}
          className={cn(ROW, courseCurrent ? ROW_CURRENT : active ? ROW_TRAIL : ROW_IDLE)}
        >
          {Logo ? (
            <span className="shrink-0" aria-hidden>
              <Logo className="h-[0.8125rem] w-[0.8125rem]" />
            </span>
          ) : (
            <Icon className="shrink-0" strokeWidth={1.85} aria-hidden />
          )}
          <span className="app-sidebar__label min-w-0 flex-1 truncate">{track.title}</span>
          {progress.total > 0 ? (
            <span
              id={progressId}
              className="app-sidebar__progress-count app-sidebar__track-count shrink-0"
              data-started={progress.done > 0 ? 'true' : undefined}
            >
              <span aria-hidden>
                {progress.done}/{progress.total}
              </span>
              <span className="sr-only">
                {progress.done} of {progress.total} done
              </span>
            </span>
          ) : null}
        </button>
        {categories.length > 0 ? (
          <Twisty
            expanded={topicsOpen}
            onToggle={() => onToggleCourse(track.id)}
            controlsId={`app-sidebar-topics-${track.id}`}
            label={`${track.title} ${topicCategories.length ? 'topics' : 'lessons'}`}
          />
        ) : null}
      </TreeNode>
      {topicsOpen ? (
        <div id={`app-sidebar-topics-${track.id}`} className="app-sidebar__subtree">
          {topicCategories.length > 0 && (
            <CourseTopics
              track={track}
              categories={topicCategories}
              activeCategoryId={browse.map ? null : browse.categoryId}
              onPickTopic={onPickTopic}
            />
          )}
          {lessonCategories.length > 0 && (
            <CourseLessons
              categories={lessonCategories}
              activeItemId={activeItemId}
              onOpen={onOpenItem}
            />
          )}
        </div>
      ) : null}
    </>
  );
}

/**
 * Each track expands into its topic and direct lesson rows.
 * Only the deepest matching row announces "current page".
 */
export function TrackRows({
  tracks,
  browse,
  openCourses,
  activeItemId,
  trailTrackId,
  onPickCourse,
  onPickTopic,
  onToggleCourse,
  onOpenItem,
}: {
  tracks: readonly BrowseTrack[];
  browse: ReturnType<typeof parseBrowseNavKey>;
  openCourses: readonly string[];
  /** Item open in the workspace, for flat-lesson tracks whose leaves are items. */
  activeItemId: string | null;
  /** Course holding the open problem: lit as the trail, never the current page. */
  trailTrackId: string | null;
  onPickCourse: (track: BrowseTrack) => void;
  onPickTopic: (track: BrowseTrack, categoryId: string) => void;
  onToggleCourse: (trackId: string) => void;
  onOpenItem: (id: string) => void;
}) {
  // Read once per track list so the rows below can memoize on the arrays.
  const categoriesByTrack = useMemo(
    () => new Map(tracks.map((track) => [track.id, getCategoriesForTrack(track.id)])),
    [tracks],
  );
  return (
    <>
      {tracks.map((track) => (
        <TrackRow
          key={track.id}
          track={track}
          categories={categoriesByTrack.get(track.id) ?? EMPTY_CATEGORIES}
          browse={browse}
          openCourses={openCourses}
          activeItemId={activeItemId}
          trailTrackId={trailTrackId}
          onPickCourse={onPickCourse}
          onPickTopic={onPickTopic}
          onToggleCourse={onToggleCourse}
          onOpenItem={onOpenItem}
        />
      ))}
    </>
  );
}

const EMPTY_CATEGORIES: readonly BrowseCategory[] = [];
