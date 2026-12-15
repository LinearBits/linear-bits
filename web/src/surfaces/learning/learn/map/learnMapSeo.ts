/**
 * SEO for the two surfaces the map route serves: the atlas at `/learn/map` and
 * a single course board at `/learn/map/{courseId}`.
 *
 * They need separate metadata, not one shared block. Course boards are listed
 * in sitemap.xml, and a page that declares `canonical` pointing at its parent is
 * telling the crawler it is a duplicate — which would drop every course board
 * out of the index and make those sitemap entries actively harmful.
 *
 * Pure so it can be unit-tested without mounting the react-flow canvas.
 */
import type { Course } from '@/content/types';
import { FREE_TIER_COURSE_IDS } from '@/content/freePracticePlan';
import type { UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import {
  breadcrumbNode,
  courseNode,
  itemListNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export interface LearnMapSeoInput {
  origin: string;
  /** The `learn-map` row from the route table — the atlas's own metadata. */
  route: SeoRoute;
  /** Every course, for the atlas listing. */
  courses: readonly Course[];
  /** Set when drilled into a single board; null on the atlas. */
  course: Course | undefined;
  /** The course a topic page belongs to, for its breadcrumb. */
  parent?: { id: string; title: string };
}

function courseDescription(course: Course): string {
  return course.summary ?? `${course.title} — interview problems and the patterns behind them.`;
}

/**
 * The board's meta description. Course summaries are one short clause ("Halve
 * the search space on sorted data."), which is a thin search snippet; the board
 * adds what the page offers, trimmed to fit the ~160-character budget.
 */
export function courseBoardDescription(course: Course): string {
  const base = `${course.title} for coding interviews: ${courseDescription(course)}`;
  const withOffer = `${base} Memory rooms, notes-away rebuilds and spaced review.`;
  return withOffer.length <= 160 ? withOffer : base;
}

function coursePath(route: SeoRoute, course: Course): string {
  return `${route.path}/${course.id}`;
}

/**
 * The claims the Course node used to hardcode, resolved per course.
 *
 * `isAccessibleForFree` was `true` for every course while most of the library is
 * behind Pro — a paywall misstatement Google reads structurally. Only the
 * chapters the shipped free policy opens whole may claim it; everything else
 * omits the field rather than asserting either extreme.
 *
 * `courseWorkload` was a flat `PT2H` on every course. The catalog carries a
 * per-item estimate, so the real total is available.
 */
function courseClaims(course: Course): { accessibleForFree?: boolean; workloadMinutes?: number } {
  const free = (FREE_TIER_COURSE_IDS as readonly string[]).includes(course.id);
  const workloadMinutes = course.topics.reduce(
    (total, topic) =>
      total + topic.items.reduce((sum, item) => sum + (item.estimatedMinutes ?? 0), 0),
    0,
  );
  return {
    ...(free ? { accessibleForFree: true } : {}),
    ...(workloadMinutes > 0 ? { workloadMinutes } : {}),
  };
}

/** Atlas: the whole curriculum, one Course node per course. */
function atlasSeo({ origin, route, courses }: LearnMapSeoInput): UsePageSeoOptions {
  const trail = [{ name: 'Course map', path: route.path }];
  return {
    title: route.title,
    description: route.description,
    path: route.path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path: route.path,
        name: route.title,
        description: route.description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, route.path, trail),
      itemListNode(
        origin,
        route.path,
        'Courses',
        courses.map((course) => ({
          name: course.title,
          path: coursePath(route, course),
          description: courseDescription(course),
        })),
      ),
      ...courses.map((course) =>
        courseNode(origin, {
          id: course.id,
          name: course.title,
          description: courseDescription(course),
          path: coursePath(route, course),
          topics: course.topics.map((topic) => topic.title),
          ...courseClaims(course),
        }),
      ),
    ],
  };
}

/**
 * A board's page title. "course" keeps it apart from a problem that shares the
 * course's name (the Binary Search course and the Binary Search problem).
 */
export function courseBoardTitle(course: Pick<Course, 'title'>): string {
  return pageTitle(`${course.title} course`);
}

/** One board: its own canonical, title, and Course node with the topic syllabus. */
function courseBoardSeo(input: LearnMapSeoInput, course: Course): UsePageSeoOptions {
  const { origin, route } = input;
  const path = coursePath(route, course);
  const description = courseBoardDescription(course);
  const trail = [
    { name: 'Course map', path: route.path },
    ...(input.parent
      ? [{ name: input.parent.title, path: `${route.path}/${input.parent.id}` }]
      : []),
    { name: course.title, path },
  ];
  return {
    title: courseBoardTitle(course),
    description,
    path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path,
        name: courseBoardTitle(course),
        description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, path, trail),
      courseNode(origin, {
        id: course.id,
        name: course.title,
        description,
        path,
        topics: course.topics.map((topic) => topic.title),
        ...courseClaims(course),
      }),
      itemListNode(
        origin,
        path,
        `${course.title} topics`,
        course.topics.map((topic) => ({
          name: topic.title,
          ...(topic.summary ? { description: topic.summary } : {}),
        })),
      ),
    ],
  };
}

export function buildLearnMapSeo(input: LearnMapSeoInput): UsePageSeoOptions {
  return input.course ? courseBoardSeo(input, input.course) : atlasSeo(input);
}
