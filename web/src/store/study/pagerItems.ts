import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { categoryIdForItem, getBrowseItemsForCategory } from '@/content/browse';
import { getCategoriesForTrack, type TrackId } from '@/content/taxonomy';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  getActiveGalleryPagerItems,
  readGalleryPagerSession,
  useGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { readPlanScope, usePlanScopeSelector } from '@/store/study/planRunSignal';

/**
 * A browse category's rows in stepping order: required core work first, then
 * practice and reference rows. Shared by the studio pager and the sidebar's
 * in-topic list so ←/→ and the list agree on what "next" means.
 */
export function categoryPagerItems(categoryId: string, catalog: Catalog): Item[] {
  const items = getBrowseItemsForCategory(categoryId, catalog);
  return [
    ...items.filter((item) => item.requiredForCompletion && item.curriculumRole !== 'reference'),
    ...items.filter((item) => !item.requiredForCompletion || item.curriculumRole === 'reference'),
  ];
}

/** Pager scope for the current browse selection: one category, else a whole track. */
export function browsePagerItems(
  catalog: Catalog,
  trackId: TrackId | null,
  categoryId: string | null,
): Item[] | undefined {
  if (categoryId) return categoryPagerItems(categoryId, catalog);
  if (!trackId) return undefined;

  const seen = new Set<string>();
  return getCategoriesForTrack(trackId).flatMap((category) =>
    categoryPagerItems(category.id, catalog).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }),
  );
}

/**
 * Course-local reading order — the unit a lesson pages through, and the one
 * LessonSurface's own prev/next uses. A micro-coding lesson belongs to its
 * course's forty-lesson run, not to the four-lesson folder it is filed under.
 */
export function courseReadingItems(catalog: Catalog, itemId: string): Item[] | undefined {
  const { course, item } = catalog.breadcrumb(itemId);
  if (!course || item?.kind !== 'reading') return undefined;
  const readings = course.topics
    .flatMap((topic) => topic.items)
    .map((entry) => catalog.getItem(entry.id))
    .filter((entry): entry is Item => entry?.kind === 'reading');
  return readings.length > 0 ? readings : undefined;
}

/**
 * Pager neighbours read module state (the picked list, a running plan, its
 * completion), so memoised resolutions take these as dependencies to follow
 * a scope change that leaves the open item where it is. Only the slices that
 * can move "next" are read: completion matters to "Skip done" alone, so a
 * tick or a save does not re-render pager chrome otherwise.
 */
export function usePagerScopeDeps(): readonly unknown[] {
  const session = useGalleryPagerSession();
  const skipsDone = session?.source === 'practice' && Boolean(session.todoOnly);
  const running = usePlanScopeSelector((plan) => plan.running);
  const runItems = usePlanScopeSelector((plan) => (plan.running ? plan.itemIds : null));
  // Identity, not the store's shallow compare: a Set has no own keys, so any
  // two Sets compare equal there and a tick would never re-resolve "next".
  const completed = usePlanScopeSelector((plan) => (skipsDone ? plan.completed : null), Object.is);
  return [session, running, runItems, completed];
}

/** Which list owns paging for an open item; null means browse/course/category. */
export type PagerScopeSource = 'run' | 'practice' | 'library';

function resolveIds(catalog: Catalog, ids: readonly string[]): Item[] {
  const items: Item[] = [];
  for (const id of ids) {
    const item = catalog.getItem(id);
    if (item) items.push(item);
  }
  return items;
}

/** A running plan pages through its own steps, in plan order. */
function planRunPagerItems(
  catalog: Catalog,
  itemId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] | undefined {
  const plan = readPlanScope(runtime);
  if (!itemId || !plan.running || !plan.itemIds.includes(itemId)) return undefined;
  const items = resolveIds(catalog, plan.itemIds);
  return items.length > 0 ? items : undefined;
}

/**
 * "To do only" practice drops what is already marked done — but never the
 * open problem, or the learner would lose their place the moment they tick it.
 */
function practiceTodoFilter(
  items: Item[],
  itemId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  const done = practiceDoneIds(runtime);
  if (!done) return items;
  return items.filter((item) => item.id === itemId || !done.has(item.id));
}

/** What "Skip done" skips right now, or null when it is off or cannot tell. */
function practiceDoneIds(runtime: AppRuntime = currentAppRuntime()): ReadonlySet<string> | null {
  const session = readGalleryPagerSession();
  if (session?.source !== 'practice' || !session.todoOnly) return null;
  const plan = readPlanScope(runtime);
  if (!plan.planId || plan.planId !== session.planId) return null;
  return plan.completed;
}

/** "Skip done" is on and the set's plan is loaded, so the walk really skips. */
export function practiceSkipsDone(runtime: AppRuntime = currentAppRuntime()): boolean {
  return practiceDoneIds(runtime) !== null;
}

/**
 * The active Practice set's walk as ids — "Skip done" applied, `keepId` kept —
 * for walks that are not catalog rows (the Memory House). Null outside a set.
 */
export function practiceWalkIds(
  keepId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): string[] | null {
  const session = readGalleryPagerSession();
  if (session?.source !== 'practice') return null;
  const done = practiceDoneIds(runtime);
  return done
    ? session.itemIds.filter((id) => id === keepId || !done.has(id))
    : [...session.itemIds];
}

/** Where ←/→ for `itemId` come from when a run or a picked list owns them. */
export function pagerScopeSourceForItem(
  itemId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): PagerScopeSource | null {
  if (!itemId) return null;
  const plan = readPlanScope(runtime);
  if (plan.running && plan.itemIds.includes(itemId)) return 'run';
  const session = readGalleryPagerSession();
  if (session?.itemIds.includes(itemId)) return session.source;
  return null;
}

/**
 * The rows ←/→ step through for an open item: a running plan's steps, then the
 * list the learner picked from (a Practice set or the library's filtered
 * gallery), else the browse scope while it holds the item, else the lesson's
 * course run, else the problem's own category.
 * Shared by the studio pager, the sidebar and the problem dialogs so all of
 * them answer "next" alike — and a Practice set never leaks into the catalog.
 */
export function pagerItemsForItem(
  catalog: Catalog,
  itemId: string,
  trackId: TrackId | null,
  categoryId: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] | undefined {
  const runItems = planRunPagerItems(catalog, itemId, runtime);
  if (runItems) return runItems;

  const galleryItems = getActiveGalleryPagerItems(catalog, itemId);
  if (galleryItems && galleryItems.length > 0) {
    return practiceTodoFilter(galleryItems, itemId, runtime);
  }

  const scoped = browsePagerItems(catalog, trackId, categoryId);
  if (scoped?.some((item) => item.id === itemId)) return scoped;
  const readings = courseReadingItems(catalog, itemId);
  if (readings) return readings;
  // Incomplete catalog stubs (tests) omit `courses` — skip browse indexing then.
  if (!Array.isArray(catalog.courses) || catalog.courses.length === 0) return undefined;
  const own = categoryIdForItem(itemId, catalog);
  return own ? categoryPagerItems(own, catalog) : undefined;
}
