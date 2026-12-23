import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { categoryIdForItem, getCategoryById, trackForCategory } from '@/content/browse';
import type { TrackId } from '@/content/taxonomy';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  categoryPagerItems,
  pagerItemsForItem,
  pagerScopeSourceForItem,
} from '@/store/study/pagerItems';
import { readGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { readPlanScope } from '@/store/study/planRunSignal';

/**
 * What the sidebar shows beside an open problem: the rows the learner is
 * working through, and where those rows live.
 */
export interface SidebarProblemContext {
  /** Browse track the rows come from; null for the catalog-topic fallback. */
  trackId: TrackId | null;
  /** Browse category the rows come from; null for the catalog-topic fallback. */
  categoryId: string | null;
  /** Track › category (or course › topic) trail, in display order. */
  trail: string[];
  /** The rows on screen: the open item's category (or topic), in pager order. */
  items: Item[];
  /** Position of the open item inside `items`. */
  index: number;
  /**
   * Neighbours the studio's ←/→ would open — taken from the same list the
   * pager steps through (`pagerItemsForItem`), so the two never disagree.
   * Usually `items[index ± 1]`, but a learner who browsed a whole course
   * without picking a topic pages across its categories, so at a category's
   * edge `next` can be the first row of the next category.
   */
  prev: Item | undefined;
  next: Item | undefined;
  /**
   * Set when the rows are a Practice set (picked from a plan, or a running
   * plan): the trail heads back to that plan instead of to browse.
   */
  practicePlanId?: string | null;
}

export interface SidebarProblemScope {
  /** Track the learner browsed in, if any. */
  trackId?: TrackId | null;
  /** Category the learner browsed in, if any. */
  categoryId?: string | null;
}

function findIndex(items: readonly Item[], ids: readonly string[]): number {
  return items.findIndex((item) => ids.includes(item.id));
}

/**
 * A Practice set lists every problem in the set, steps the way the pager does
 * (a running plan's steps, or "Skip done"), and names its plan as the trail.
 */
function resolvePracticeContext(
  itemId: string,
  ids: readonly string[],
  catalog: Catalog,
  browseTrackId: TrackId | null,
  browseCategoryId: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): SidebarProblemContext | null {
  const source = pagerScopeSourceForItem(itemId, runtime);
  if (source !== 'practice' && source !== 'run') return null;
  const plan = readPlanScope(runtime);
  const session = readGalleryPagerSession();
  const memberIds = source === 'run' ? plan.itemIds : (session?.itemIds ?? []);
  const items = memberIds
    .map((id) => catalog.getItem(id))
    .filter((item): item is Item => Boolean(item));
  const index = findIndex(items, ids);
  if (index < 0) return null;
  const walk =
    pagerItemsForItem(catalog, itemId, browseTrackId, browseCategoryId, runtime) ?? items;
  const walkIndex = findIndex(walk, ids);
  const title = source === 'run' ? plan.title : session?.filterDescription;
  return {
    trackId: null,
    categoryId: null,
    trail: ['Practice', title].filter((part): part is string => Boolean(part)),
    items,
    index,
    prev: walkIndex >= 0 ? walk[walkIndex - 1] : undefined,
    next: walkIndex >= 0 ? walk[walkIndex + 1] : undefined,
    practicePlanId: (source === 'run' ? plan.planId : session?.planId) ?? null,
  };
}

/**
 * Resolve the list an open item belongs to.
 *
 * Rows come from the category the learner browsed in when it holds the item —
 * an item can be shelved under more than one category, and the list they came
 * from is the one they expect to step through — else the item's own category,
 * else its catalog topic. Deliberately no fallback to *every* problem in the
 * catalog (which `getSiblingItems` does): three hundred rows is a search
 * result, not a context, so the caller renders nothing instead.
 */
export function resolveSidebarProblemContext(
  itemId: string,
  catalog: Catalog,
  scope: SidebarProblemScope = {},
  runtime: AppRuntime = currentAppRuntime(),
): SidebarProblemContext | null {
  if (!itemId || !Array.isArray(catalog.courses) || catalog.courses.length === 0) return null;
  const canonical = catalog.getItem(itemId)?.id ?? itemId;
  const ids = canonical === itemId ? [itemId] : [canonical, itemId];
  const browseTrackId = scope.trackId ?? null;
  const browseCategoryId = scope.categoryId ?? null;

  const practice = resolvePracticeContext(
    itemId,
    ids,
    catalog,
    browseTrackId,
    browseCategoryId,
    runtime,
  );
  if (practice) return practice;

  const candidates = [browseCategoryId, categoryIdForItem(itemId, catalog)];
  for (const categoryId of candidates) {
    if (!categoryId) continue;
    const items = categoryPagerItems(categoryId, catalog);
    const index = findIndex(items, ids);
    if (index < 0) continue;
    const category = getCategoryById(categoryId);
    const track = trackForCategory(categoryId);
    // Neighbours come from the pager's own list (the course walk when no topic
    // was picked, the item's category when the browse scope is stale), so the
    // step buttons answer exactly as ←/→ do.
    const walk = pagerItemsForItem(catalog, itemId, browseTrackId, browseCategoryId, runtime);
    const walkIndex = walk ? findIndex(walk, ids) : -1;
    const stepList = walk && walkIndex >= 0 ? walk : items;
    const stepIndex = walk && walkIndex >= 0 ? walkIndex : index;
    return {
      trackId: track?.id ?? null,
      categoryId,
      trail: [track?.title, category?.title].filter((part): part is string => Boolean(part)),
      items,
      index,
      prev: stepList[stepIndex - 1],
      next: stepList[stepIndex + 1],
    };
  }

  const { course, topic } = catalog.breadcrumb(itemId);
  // Readings sit beside problems in a topic, but only rows that can open
  // belong in a list you step through.
  const items = topic?.items.filter((item) => item.pluginId || item.kind === 'reading') ?? [];
  const index = findIndex(items, ids);
  if (index < 0) return null;
  return {
    trackId: null,
    categoryId: null,
    trail: [course?.title, topic?.title].filter((part): part is string => Boolean(part)),
    items,
    index,
    prev: items[index - 1],
    next: items[index + 1],
  };
}
