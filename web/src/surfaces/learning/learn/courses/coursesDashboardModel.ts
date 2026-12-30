import { planWalledBy } from '@/content/catalogLock';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { BrowseCategory, BrowseTrack } from '@/content/taxonomy';
import type { Course, Item, ItemKind } from '@/content/types';
import { splitTrackSections } from '@/shell/chrome/sidebarSections';
import { itemMapStatus } from '@/domain/learn/courseGraphModel';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { selectNextUp } from '@/domain/learn/selectNextUp';

/**
 * Every course organizes its material the same three ways, whatever the
 * catalog calls the item: read a lesson, practice a problem, pass a check.
 */
export type MaterialKind = 'learn' | 'practice' | 'check';

export const MATERIAL_ORDER: readonly MaterialKind[] = ['learn', 'practice', 'check'];

export const MATERIAL_OF_KIND: Record<ItemKind, MaterialKind> = {
  reading: 'learn',
  problem: 'practice',
  quiz: 'check',
};

export type CourseState = 'not-started' | 'in-progress' | 'review-due' | 'completed';

/** Lesson-led courses teach first; practice sets are problem banks with a short primer. */
type CourseFormat = 'guided' | 'practice';

export interface MaterialTally {
  total: number;
  done: number;
}

export interface CourseNextStep {
  id: string;
  title: string;
  kind: ItemKind;
  /** The catalog topic (catalog "course") that owns the item — where the studio opens it. */
  courseId: string;
  sectionTitle: string;
  summary?: string;
  minutes?: number;
}

export interface CourseSummary {
  id: string;
  title: string;
  summary: string;
  icon?: string;
  state: CourseState;
  format: CourseFormat;
  /** Required items done / required items — the same share the course map shows. */
  progress: number;
  requiredDone: number;
  requiredTotal: number;
  materials: Record<MaterialKind, MaterialTally>;
  sections: number;
  sectionTitles?: string[];
  /** Authored minutes still ahead on the required path; 0 when nothing is estimated. */
  minutesLeft: number;
  reviewDue: number;
  next: CourseNextStep | null;
  /** First item whose spaced review is due, so Review opens that and not new material. */
  review: CourseNextStep | null;
  /** Epoch ms of the learner's latest attempt, lesson read or checkpoint pass here. */
  lastActivity: number;
  /**
   * The topics this course is made of. Learner-facing, a course is a browse
   * track (Data Structures) and its topics are catalog courses (Arrays, Trees);
   * a topic's own summary has none.
   */
  topics?: CourseSummary[];
  /** The page a card opens: the topic syllabus for a one-topic course, else the course page. */
  openId: string;
}

export interface CourseSectionShelf {
  id: string;
  label: string;
  courses: CourseSummary[];
}

export interface DashboardInputs extends GraphInputs {
  /** Most recent attempt, read or pass time for an item, if any. */
  lastActivity?: (itemId: string) => number | undefined;
}

const MORE_SECTION_ID = 'more';

function emptyTallies(): Record<MaterialKind, MaterialTally> {
  return {
    learn: { total: 0, done: 0 },
    practice: { total: 0, done: 0 },
    check: { total: 0, done: 0 },
  };
}

function courseItems(course: Course): Item[] {
  return course.topics.flatMap((topic) => topic.items);
}

function stepFor(course: Course, item: Item | null | undefined): CourseNextStep | null {
  if (!item) return null;
  const summary = item.summary?.trim() || item.learningObjectives?.[0]?.trim();
  const section = course.topics.find((topic) => topic.id === item.topicId);
  return {
    id: item.id,
    title: item.title,
    kind: item.kind,
    courseId: course.id,
    sectionTitle: section?.title ?? '',
    ...(summary ? { summary } : {}),
    ...(item.estimatedMinutes ? { minutes: item.estimatedMinutes } : {}),
  };
}

/** The step a course's main button opens: due review first, then new material. */
export function primaryStep(
  course: Pick<CourseSummary, 'state' | 'next' | 'review'>,
): CourseNextStep | null {
  if (course.state === 'review-due' && course.review) return course.review;
  return course.next ?? course.review;
}

export function summarizeCourse(course: Course, inputs: DashboardInputs): CourseSummary {
  const items = courseItems(course);
  const sectionTitles = course.topics
    .filter((topic) => topic.items.length > 0)
    .map((topic) => topic.title);
  const materials = emptyTallies();
  let requiredTotal = 0;
  let requiredDone = 0;
  let minutesLeft = 0;
  let reviewDue = 0;
  let touched = false;
  let lastActivity = 0;
  let firstDue: Item | undefined;

  for (const item of items) {
    const complete = inputs.isComplete(item.id);
    const tally = materials[MATERIAL_OF_KIND[item.kind]];
    tally.total += 1;
    if (complete) tally.done += 1;
    if (isRequiredCurriculumItem(item)) {
      requiredTotal += 1;
      if (complete) requiredDone += 1;
      else minutesLeft += item.estimatedMinutes ?? 0;
    }
    if (complete || inputs.attempted(item.id) || inputs.isMastered(item.id)) touched = true;
    if (itemMapStatus(item, inputs) === 'review-due') {
      reviewDue += 1;
      firstDue ??= item;
    }
    const at = inputs.lastActivity?.(item.id);
    if (at && at > lastActivity) lastActivity = at;
  }

  const progress = requiredTotal ? requiredDone / requiredTotal : 0;
  const state: CourseState =
    reviewDue > 0
      ? 'review-due'
      : requiredTotal > 0 && requiredDone >= requiredTotal
        ? 'completed'
        : touched
          ? 'in-progress'
          : 'not-started';

  return {
    id: course.id,
    title: course.title,
    summary: course.summary?.trim() ?? '',
    ...(course.icon ? { icon: course.icon } : {}),
    state,
    format: materials.learn.total > materials.practice.total ? 'guided' : 'practice',
    progress,
    requiredDone,
    requiredTotal,
    materials,
    sections: sectionTitles.length,
    sectionTitles,
    minutesLeft,
    reviewDue,
    next: stepFor(
      course,
      selectNextUp(items, { ...inputs, planWalled: planWalledBy(inputs.lockVerdict) }),
    ),
    review: stepFor(course, firstDue),
    lastActivity,
    openId: course.id,
  };
}

function inTopic(step: CourseNextStep | null, topic: CourseSummary): CourseNextStep | null {
  if (!step) return null;
  return {
    ...step,
    sectionTitle: step.sectionTitle ? `${topic.title} · ${step.sectionTitle}` : topic.title,
  };
}

/**
 * A course made of topics: totals are sums, the state is the most urgent of
 * its topics', and the next step continues the topic most recently studied
 * (else the first topic with work left, in path order).
 */
export function summarizeTrack(
  track: { id: string; title: string; summary?: string; icon?: string },
  topics: readonly CourseSummary[],
): CourseSummary {
  const materials = emptyTallies();
  for (const topic of topics) {
    for (const kind of MATERIAL_ORDER) {
      materials[kind].total += topic.materials[kind].total;
      materials[kind].done += topic.materials[kind].done;
    }
  }
  const sum = (pick: (topic: CourseSummary) => number) =>
    topics.reduce((total, topic) => total + pick(topic), 0);
  const requiredTotal = sum((topic) => topic.requiredTotal);
  const requiredDone = sum((topic) => topic.requiredDone);
  const state: CourseState = topics.some((topic) => topic.state === 'review-due')
    ? 'review-due'
    : // Topics with no required steps (extra practice) never complete, so they do not hold the course back.
      topics.some((topic) => topic.requiredTotal > 0) &&
        topics.every((topic) => topic.requiredTotal === 0 || topic.state === 'completed')
      ? 'completed'
      : topics.some((topic) => topic.state !== 'not-started')
        ? 'in-progress'
        : 'not-started';
  const withNext = topics.filter((topic) => topic.next);
  const resumeTopic =
    withNext
      .filter((topic) => topic.lastActivity > 0)
      .sort((a, b) => b.lastActivity - a.lastActivity)[0] ?? withNext[0];
  const reviewTopic = topics.find((topic) => topic.review);
  const only = topics.length === 1 ? topics[0] : undefined;
  return {
    id: track.id,
    title: track.title,
    summary: track.summary?.trim() ?? '',
    ...(track.icon ? { icon: track.icon } : {}),
    state,
    format: materials.learn.total > materials.practice.total ? 'guided' : 'practice',
    progress: requiredTotal ? requiredDone / requiredTotal : 0,
    requiredDone,
    requiredTotal,
    materials,
    // A one-topic course opens straight into its topic, so it counts that topic's sections.
    sections: only ? only.sections : topics.length,
    ...(only?.sectionTitles ? { sectionTitles: only.sectionTitles } : {}),
    minutesLeft: sum((topic) => topic.minutesLeft),
    reviewDue: sum((topic) => topic.reviewDue),
    next: resumeTopic ? inTopic(resumeTopic.next, resumeTopic) : null,
    review: reviewTopic ? inTopic(reviewTopic.review, reviewTopic) : null,
    lastActivity: Math.max(0, ...topics.map((topic) => topic.lastActivity)),
    topics: [...topics],
    openId: only ? only.openId : track.id,
  };
}

/** The parts of a browse track and category the home-track rule reads (API or static). */
type TrackLike = { id: string; categoryIds: readonly string[] };
type CategoryLike = { id: string; sources: ReadonlyArray<{ courseId: string }> };

/** Catalog course IDs a track lists, through its categories' sources, in track order. */
function trackCourseIds(track: TrackLike, categories: ReadonlyMap<string, CategoryLike>) {
  const ids: string[] = [];
  for (const categoryId of track.categoryIds) {
    const category = categories.get(categoryId);
    const sources: ReadonlyArray<{ courseId: string }> = category?.sources.length
      ? category.sources
      : [{ courseId: categoryId }];
    for (const source of sources) if (!ids.includes(source.courseId)) ids.push(source.courseId);
  }
  return ids;
}

/**
 * Each course belongs to one track. A track whose own category is named after
 * the course wins (Arrays is a Data Structures course even though an Algorithms
 * category borrows one of its sections); otherwise the first track that lists it.
 */
export function assignHomeTracks(
  courses: ReadonlyArray<{ id: string }>,
  tracks: readonly TrackLike[],
  categories: readonly CategoryLike[],
): Map<string, string> {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const known = new Set(courses.map((course) => course.id));
  const home = new Map<string, string>();
  for (const track of tracks) {
    for (const categoryId of track.categoryIds) {
      if (known.has(categoryId) && !home.has(categoryId)) home.set(categoryId, track.id);
    }
  }
  for (const track of tracks) {
    for (const courseId of trackCourseIds(track, byId)) {
      if (known.has(courseId) && !home.has(courseId)) home.set(courseId, track.id);
    }
  }
  return home;
}

/** Catalog topics grouped under their home track, in track category order. */
export function topicsByTrack<T extends { id: string }>(
  topics: readonly T[],
  tracks: readonly TrackLike[],
  categories: readonly CategoryLike[],
  home: ReadonlyMap<string, string>,
): Map<string, T[]> {
  const byTrack = new Map<string, T[]>();
  for (const topic of topics) {
    const trackId = home.get(topic.id);
    if (!trackId) continue;
    const list = byTrack.get(trackId) ?? [];
    list.push(topic);
    byTrack.set(trackId, list);
  }
  const byId = new Map(categories.map((category) => [category.id, category]));
  for (const track of tracks) {
    const list = byTrack.get(track.id);
    if (!list) continue;
    const order = new Map(trackCourseIds(track, byId).map((id, index) => [id, index]));
    list.sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));
  }
  return byTrack;
}

/**
 * Sections → courses, in the sidebar's section order. Each browse track is a
 * course whose topics are the catalog courses it claims; catalog courses no
 * track claims stand as one-topic courses on a final "More courses" shelf, so
 * nothing installed is ever unreachable from the dashboard.
 */
export function buildCourseShelves(
  topicSummaries: readonly CourseSummary[],
  tracks: readonly BrowseTrack[],
  categories: readonly BrowseCategory[],
  courses: readonly Course[],
  packSections: ReadonlyMap<string, string> = new Map(),
): CourseSectionShelf[] {
  const home = assignHomeTracks(courses, tracks, categories);
  const byTrack = topicsByTrack(topicSummaries, tracks, categories, home);
  const orphans = topicSummaries.filter((topic) => !home.has(topic.id));

  const shelves: CourseSectionShelf[] = splitTrackSections(tracks, packSections)
    .map((section) => ({
      id: section.id,
      label: section.label,
      courses: section.tracks.flatMap((track) => {
        const topics = byTrack.get(track.id) ?? [];
        return topics.length ? [summarizeTrack(track, topics)] : [];
      }),
    }))
    .filter((section) => section.courses.length > 0);

  if (orphans.length) {
    shelves.push({ id: MORE_SECTION_ID, label: 'More courses', courses: orphans });
  }
  return shelves;
}

export type CourseStateFilter = 'all' | CourseState;
type CourseFormatFilter = 'all' | CourseFormat;
export type CourseSort = 'path' | 'progress' | 'recent' | 'title' | 'shortest';

export interface CourseQuery {
  text: string;
  state: CourseStateFilter;
  format: CourseFormatFilter;
}

export function matchesCourseQuery(course: CourseSummary, query: CourseQuery): boolean {
  if (query.state !== 'all' && course.state !== query.state) return false;
  if (query.format !== 'all' && course.format !== query.format) return false;
  const text = query.text.trim().toLowerCase();
  if (!text) return true;
  return [
    course.title,
    course.summary,
    primaryStep(course)?.title,
    ...(course.sectionTitles ?? []),
    ...(course.topics?.flatMap((topic) => [topic.title, ...(topic.sectionTitles ?? [])]) ?? []),
  ].some((value) => value?.toLowerCase().includes(text));
}

function sortCourses(courses: readonly CourseSummary[], sort: CourseSort): CourseSummary[] {
  const list = courses.slice();
  if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === 'progress') list.sort((a, b) => b.progress - a.progress);
  else if (sort === 'recent') list.sort((a, b) => b.lastActivity - a.lastActivity);
  else if (sort === 'shortest') {
    const remaining = (course: CourseSummary) =>
      course.state !== 'completed' && course.minutesLeft > 0 ? course.minutesLeft : Infinity;
    list.sort((a, b) => remaining(a) - remaining(b));
  }
  return list;
}

/** Narrow every shelf to the query; empty sections drop out. */
export function filterShelves(
  shelves: readonly CourseSectionShelf[],
  query: CourseQuery,
  sort: CourseSort,
): CourseSectionShelf[] {
  return shelves
    .map((section) => ({
      ...section,
      courses: sortCourses(
        section.courses.filter((course) => matchesCourseQuery(course, query)),
        sort,
      ),
    }))
    .filter((section) => section.courses.length > 0);
}

export function sortTopics(topics: readonly CourseSummary[], sort: CourseSort): CourseSummary[] {
  return sortCourses(topics, sort);
}

/**
 * The course to resume: the most recently worked one that still has a step
 * left, else the course that holds the global up-next item, else the first
 * course with a next step.
 */
export function pickContinueCourse(
  summaries: readonly CourseSummary[],
  nextUpItemId: string | null | undefined,
  courses: readonly Course[],
): CourseSummary | null {
  const open = summaries.filter((course) => primaryStep(course) && course.state !== 'completed');
  const recent = open
    .filter((course) => course.lastActivity > 0)
    .sort((a, b) => b.lastActivity - a.lastActivity)[0];
  if (recent) return recent;
  const started = open.find((course) => course.state !== 'not-started');
  if (started) return started;
  if (nextUpItemId) {
    const owner = courses.find((course) =>
      course.topics.some((topic) => topic.items.some((item) => item.id === nextUpItemId)),
    );
    const match = owner
      ? open.find(
          (course) =>
            course.id === owner.id || course.topics?.some((topic) => topic.id === owner.id),
        )
      : undefined;
    if (match) return match;
  }
  return open[0] ?? null;
}

export interface CoursesOverview {
  total: number;
  inProgress: number;
  completed: number;
  reviewDue: number;
  notStarted: number;
  itemsDone: number;
  itemsTotal: number;
}

export function coursesOverview(summaries: readonly CourseSummary[]): CoursesOverview {
  const count = (state: CourseState) => summaries.filter((c) => c.state === state).length;
  return {
    total: summaries.length,
    inProgress: count('in-progress'),
    completed: count('completed'),
    reviewDue: count('review-due'),
    notStarted: count('not-started'),
    itemsDone: summaries.reduce((sum, c) => sum + c.requiredDone, 0),
    itemsTotal: summaries.reduce((sum, c) => sum + c.requiredTotal, 0),
  };
}

/** "45 min" / "3 h" / "2 h 30 min" — authored estimates are rough, so round to 5 min. */
export function formatMinutes(minutes: number): string {
  const rounded = Math.max(5, Math.round(minutes / 5) * 5);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
