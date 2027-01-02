import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { memoizeByObject } from '@/lib/utils/pureMemo';
import type { Catalog } from './catalog';
import { accessRankComparator, catalogFreeSetGeneration } from './catalogLock';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { catalogCacheKey } from './catalogStore';
import type { Item, Topic } from './types';
import { catalogScorer, parseSearchTerms } from '@/lib/search/score';
import type { SearchDocument } from '@/lib/search/types';
import {
  browseTopicId,
  getAllCategories,
  getCategoriesForTrack,
  getCategoryById,
  getTrackById,
  getTracks,
  type BrowseCategory,
  type BrowseTrack,
  type TrackId,
} from './taxonomy';
import { getLiveCategories } from './taxonomyLive';

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export type { BrowseCategory, BrowseTrack, TrackId };
export { getAllCategories, getCategoriesForTrack, getCategoryById, getTrackById };

/**
 * Order a problem list the way its chips read: free first, then the ones a
 * free account clears, then Pro — alphabetical inside each tier.
 *
 * Ranking is a fact about the published free set, not about the viewer (see
 * `itemAccessRank`), so a chapter does not reshuffle itself on sign-in or on
 * checkout.
 */
function sortByAccessThenTitle(items: Item[], catalog: Catalog): Item[] {
  const byAccess = accessRankComparator(catalog);
  return items.sort((a, b) => byAccess(a, b) || collator.compare(a.title, b.title));
}

function collectItemsForCategory(
  categoryId: string,
  catalog: Catalog,
  include: (item: Item) => boolean,
  sorted = true,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  const cat = getCategoryById(categoryId, runtime);
  if (!cat) return [];

  // Keyed by canonical id, not raw id: a drifted backend can publish a legacy
  // twin (`imp-26-subsets`) alongside the curated item it aliases (`subsets`),
  // and raw-id dedupe lets both survive as separate rows for the same problem.
  const byCanonicalId = new Map<string, Item>();
  const order: string[] = [];

  for (const src of cat.sources) {
    const course = catalog.courses.find((c) => c.id === src.courseId);
    if (!course) continue;

    const topicIds = src.topicIds;
    let topics = course.topics;
    if (topicIds) {
      const topicSet = new Set(topicIds);
      topics = course.topics.filter((t) => topicSet.has(t.id));
    }

    for (const topic of topics) {
      for (const item of topic.items) {
        if (!include(item)) continue;
        const canonicalId = canonicalItemId(item.id);
        const seen = byCanonicalId.get(canonicalId);
        if (!seen) {
          byCanonicalId.set(canonicalId, item);
          order.push(canonicalId);
          continue;
        }
        // Twins collapse onto the curated item wherever it is in the catalog,
        // so the row keeps the canonical id, title, and route regardless of
        // which copy the source order happened to reach first.
        if (seen.id !== canonicalId && item.id === canonicalId) {
          byCanonicalId.set(canonicalId, item);
        }
      }
    }
  }

  const items = order.map((id) => byCanonicalId.get(id) as Item);
  return sorted ? sortByAccessThenTitle(items, catalog) : items;
}

// Category → items is invariant for a given catalog instance, taxonomy snapshot,
// and free-set generation. Stored per AppRuntime; omitting runtime derives directly.
interface BrowseCacheState {
  browseItems: WeakMap<Catalog, Map<string, Item[]>> | null;
  drillableItems: WeakMap<Catalog, Map<string, Item[]>> | null;
  itemToCategory: WeakMap<Catalog, Map<string, string>> | null;
  freeSetGeneration: number;
  categories: readonly BrowseCategory[] | null;
  categoryByCourseId: Map<string, BrowseCategory> | null;
  categoryByCourseIdCategoriesRef: readonly BrowseCategory[] | null;
}

const BROWSE_STATE_TOKEN = createRuntimeToken<BrowseCacheState>('content/browse');

function browseStateFor(runtime: AppRuntime): BrowseCacheState {
  return runtime.get(BROWSE_STATE_TOKEN, () => ({
    browseItems: null,
    drillableItems: null,
    itemToCategory: null,
    freeSetGeneration: catalogFreeSetGeneration(runtime),
    categories: null,
    categoryByCourseId: null,
    categoryByCourseIdCategoriesRef: null,
  }));
}

/**
 * Order now depends on the free set, which an operator can republish without
 * the catalog changing at all — so a WeakMap keyed on the catalog would serve
 * the pre-edit order for the rest of the session. Membership depends on the
 * live taxonomy's category sources the same way: the API taxonomy hydrates
 * after the catalog, and an admin can re-source a category. Drop every cached
 * list when either moves.
 */
function discardStaleCaches(state: BrowseCacheState, runtime: AppRuntime): void {
  const generation = catalogFreeSetGeneration(runtime);
  const categories = getLiveCategories(runtime);
  if (generation === state.freeSetGeneration && categories === state.categories) return;
  state.freeSetGeneration = generation;
  state.categories = categories;
  state.browseItems = null;
  state.drillableItems = null;
  state.itemToCategory = null;
}

function computeBrowseItems(
  categoryId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  const category = getCategoryById(categoryId, runtime);
  return category
    ? collectItemsForCategory(
        categoryId,
        catalog,
        category.itemMode === 'curriculum' ? () => true : (item) => Boolean(item.pluginId),
        // Curriculum categories keep source order. A lesson sequence teaches in
        // the order it is authored; reordering it by paywall tier would put the
        // reading that explains a technique after the drills that use it.
        category.itemMode !== 'curriculum',
        runtime,
      )
    : [];
}

/** Resolve the item mode declared by a category, deduped and sorted for generic browse surfaces. */
export function getBrowseItemsForCategory(
  categoryId: string,
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  // Unwrap the store proxy: its identity never changes across live-catalog
  // swaps, so caching under it would pin boot-catalog results for the session.
  const catalog = catalogCacheKey(catalogRef);
  const state = browseStateFor(runtime);
  discardStaleCaches(state, runtime);
  state.browseItems ??= new WeakMap<Catalog, Map<string, Item[]>>();
  let byCategory = state.browseItems.get(catalog);
  if (!byCategory) {
    byCategory = new Map<string, Item[]>();
    state.browseItems.set(catalog, byCategory);
  }
  let items = byCategory.get(categoryId);
  if (items) return items;

  items = computeBrowseItems(categoryId, catalog, runtime);
  byCategory.set(categoryId, items);
  return items;
}

/** Collect all drillable problems for a browse category, deduped and sorted. */
export function getItemsForCategory(
  categoryId: string,
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  const catalog = catalogCacheKey(catalogRef);
  const state = browseStateFor(runtime);
  discardStaleCaches(state, runtime);
  state.drillableItems ??= new WeakMap<Catalog, Map<string, Item[]>>();
  let byCategory = state.drillableItems.get(catalog);
  if (!byCategory) {
    byCategory = new Map<string, Item[]>();
    state.drillableItems.set(catalog, byCategory);
  }
  let items = byCategory.get(categoryId);
  if (items) return items;

  items = collectItemsForCategory(
    categoryId,
    catalog,
    (item) => Boolean(item.pluginId),
    true,
    runtime,
  );
  byCategory.set(categoryId, items);
  return items;
}

/** Build a synthetic Topic for mobile deck / sidebar sibling navigation. */
export function topicForCategory(
  categoryId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Topic | undefined {
  const cat = getCategoryById(categoryId, runtime);
  if (!cat) return undefined;
  // The same rows the browse tree shows — lesson-only (curriculum) categories
  // must resolve to a topic too, or tapping them deals nothing. The deck build
  // itself drops rows it cannot deal.
  const items = getBrowseItemsForCategory(categoryId, catalog, runtime);
  if (items.length === 0) return undefined;
  return {
    id: browseTopicId(categoryId),
    title: cat.title,
    courseId: cat.sources[0]?.courseId ?? '',
    items,
    ...(cat.summary ? { summary: cat.summary } : {}),
  };
}

/** Find which track owns a category (first match). */
export function trackForCategory(
  categoryId: string,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseTrack | undefined {
  for (const track of getTracks(runtime)) {
    if (track.id === 'interview-prep') continue;
    if (track.categoryIds.includes(categoryId)) return track;
  }
  return getTrackById('interview-prep', runtime);
}

/**
 * Documents are cached per item/category object, not rebuilt per keystroke.
 *
 * `searchBrowse` runs from a `useMemo` keyed on the raw query in StudioBrowser
 * and MobileBrowse, so a fresh document (plus a fresh `keywords` array) used to
 * be allocated for all ~381 items and 72 categories on every character typed —
 * and `scoreDocument` then rebuilt its field blob from each one. The WeakMap is
 * keyed on the object identity the browse caches already hand out, so it
 * invalidates exactly when they do.
 */
const itemSearchDoc = memoizeByObject<Item, SearchDocument>((item) => ({
  kind: 'problem',
  id: item.id,
  title: item.title,
  subtitle: item.difficulty ?? item.kind,
  keywords: [item.summary, ...item.tags].filter((v): v is string => !!v),
}));

const categorySearchDoc = memoizeByObject<BrowseCategory, SearchDocument>((cat) => ({
  kind: 'category',
  id: cat.id,
  title: cat.title,
  subtitle: 'category',
  keywords: [cat.summary, cat.description].filter((v): v is string => !!v),
}));

type ScoredItem = { item: Item; score: number; order: number };

/**
 * Search categories and their learner-facing items across all tracks (ranked).
 *
 * `itemLimit` keeps only the best N items (a typeahead shows a handful) instead
 * of sorting every match; categories still follow the full ranked match list.
 */
export function searchBrowse(
  query: string,
  catalog: Catalog,
  { itemLimit, runtime }: { itemLimit?: number; runtime?: AppRuntime } = {},
): { categories: BrowseCategory[]; items: Item[] } {
  const terms = parseSearchTerms(query);
  if (terms.length === 0) return { categories: getAllCategories(runtime), items: [] };

  const liveCategories = getLiveCategories(runtime);
  const scoreCatalog = catalogScorer(terms);
  const scoredCats: Array<{ cat: BrowseCategory; score: number }> = [];
  for (const cat of liveCategories) {
    const score = scoreCatalog(categorySearchDoc(cat));
    if (score > 0) scoredCats.push({ cat, score });
  }

  const itemSeen = new Set<string>();
  const scoredItems: ScoredItem[] = [];
  for (const cat of liveCategories) {
    for (const item of getBrowseItemsForCategory(cat.id, catalog, runtime)) {
      // Canonical id, so a legacy twin surviving in another category cannot
      // score a second result row for the same problem.
      const canonicalId = canonicalItemId(item.id);
      if (itemSeen.has(canonicalId)) continue;
      itemSeen.add(canonicalId);
      const score = scoreCatalog(itemSearchDoc(item));
      if (score > 0) scoredItems.push({ item, score, order: scoredItems.length });
    }
  }

  const byAccess = accessRankComparator(catalog);
  scoredCats.sort((a, b) => b.score - a.score || collator.compare(a.cat.title, b.cat.title));
  // Relevance still wins — a searcher typed something. Access only breaks ties,
  // so equally-good matches lead with the one they can open. `order` reproduces
  // the stable sort's tie-break for the top-k path.
  const rank = (a: ScoredItem, b: ScoredItem) =>
    b.score - a.score ||
    byAccess(a.item, b.item) ||
    collator.compare(a.item.title, b.item.title) ||
    a.order - b.order;

  const categories = scoredCats.map((r) => r.cat);
  let items: Item[];
  // Categories that contain a matching item, in the order their best item ranks.
  let catIdsFromItems: string[];
  if (itemLimit === undefined || itemLimit >= scoredItems.length) {
    scoredItems.sort(rank);
    items = scoredItems.map((r) => r.item);
    catIdsFromItems = [
      ...new Set(
        items
          .map((it) => categoryIdForItem(it.id, catalog, runtime))
          .filter((id): id is string => !!id),
      ),
    ];
  } else {
    const top: ScoredItem[] = [];
    const bestByCategory = new Map<string, ScoredItem>();
    for (const scored of scoredItems) {
      const catId = categoryIdForItem(scored.item.id, catalog, runtime);
      if (catId) {
        const best = bestByCategory.get(catId);
        if (!best || rank(scored, best) < 0) bestByCategory.set(catId, scored);
      }
      if (itemLimit <= 0) continue;
      if (top.length === itemLimit && rank(scored, top[top.length - 1]!) >= 0) continue;
      let at = top.length;
      while (at > 0 && rank(scored, top[at - 1]!) < 0) at -= 1;
      top.splice(at, 0, scored);
      if (top.length > itemLimit) top.pop();
    }
    items = top.map((r) => r.item);
    catIdsFromItems = [...bestByCategory.entries()]
      .sort(([, a], [, b]) => rank(a, b))
      .map(([id]) => id);
  }

  // Include categories that contain a matching item even if the category title did not match.
  const present = new Set(categories.map((cat) => cat.id));
  for (const id of catIdsFromItems) {
    if (present.has(id)) continue;
    const cat = getCategoryById(id, runtime);
    if (!cat) continue;
    present.add(id);
    categories.push(cat);
  }

  return { categories, items };
}

function buildItemCategoryIndex(
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Map<string, string> {
  const map = new Map<string, string>();
  for (const cat of getLiveCategories(runtime)) {
    for (const item of getBrowseItemsForCategory(cat.id, catalog, runtime)) {
      if (!map.has(item.id)) map.set(item.id, cat.id);
      const canonicalId = canonicalItemId(item.id);
      if (!map.has(canonicalId)) map.set(canonicalId, cat.id);
    }
  }
  return map;
}

/** Which browse category contains this item? */
export function categoryIdForItem(
  itemId: string,
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): string | undefined {
  const catalog = catalogCacheKey(catalogRef);
  let index: Map<string, string> | undefined;
  if (runtime) {
    const state = browseStateFor(runtime);
    discardStaleCaches(state, runtime);
    state.itemToCategory ??= new WeakMap<Catalog, Map<string, string>>();
    index = state.itemToCategory.get(catalog);
    if (!index) {
      index = buildItemCategoryIndex(catalog, runtime);
      state.itemToCategory.set(catalog, index);
    }
  } else {
    index = buildItemCategoryIndex(catalog);
  }
  // Resolve legacy-aliased ids to their canonical id so aliased problems still
  // find their category. `canonicalItemId` first, because getItem hands back the
  // legacy twin itself when a drifted backend published it as a real item — and
  // that id is exactly what the browse index no longer carries.
  return (
    index.get(itemId) ??
    index.get(canonicalItemId(itemId)) ??
    index.get(catalog.getItem(itemId)?.id ?? itemId)
  );
}

/** Full sibling list for in-problem navigation — category items if found, else catalog topic fallback. */
export function getSiblingItems(
  itemId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Item[] {
  const catId = categoryIdForItem(itemId, catalog, runtime);
  if (catId) return getBrowseItemsForCategory(catId, catalog, runtime);
  const topic = catalog.breadcrumb(itemId).topic;
  const sibs = topic?.items.filter((i) => i.pluginId) ?? [];
  return sibs.length >= 2 ? sibs : catalog.items.filter((i) => i.pluginId);
}

/** Display breadcrumb: Track › Category › Item */
export function browseBreadcrumbForItem(
  itemId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): {
  track?: BrowseTrack;
  category?: BrowseCategory;
  item?: Item;
} {
  const item = catalog.getItem(itemId);
  const catId = categoryIdForItem(itemId, catalog, runtime);
  const category = catId
    ? getCategoryById(catId, runtime)
    : categoryForCourseId(item?.courseId, runtime);
  const track = category ? trackForCategory(category.id, runtime) : undefined;
  return {
    ...(track ? { track } : {}),
    ...(category ? { category } : {}),
    ...(item ? { item } : {}),
  };
}

/** Browse category that sources a catalog course (readings may not be problem-indexed). */
function categoryForCourseId(
  courseId: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseCategory | undefined {
  if (!courseId) return undefined;
  const categories = getLiveCategories(runtime);
  const state = browseStateFor(runtime);
  if (state.categoryByCourseIdCategoriesRef !== categories || !state.categoryByCourseId) {
    state.categoryByCourseIdCategoriesRef = categories;
    state.categoryByCourseId = new Map<string, BrowseCategory>();
    for (const cat of categories) {
      for (const src of cat.sources) {
        if (!state.categoryByCourseId.has(src.courseId)) {
          state.categoryByCourseId.set(src.courseId, cat);
        }
      }
    }
  }
  return state.categoryByCourseId.get(courseId);
}

export type CatalogTrailSegment = {
  kind: 'track' | 'category' | 'topic';
  label: string;
  trackId?: string;
  categoryId?: string;
};

/**
 * Compact location trail for studio chrome: Track › Category/Course › Topic.
 * Omits the item title (already shown as the page H1).
 */
export function catalogSegmentsForItem(
  itemId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): CatalogTrailSegment[] {
  const { course, topic } = catalog.breadcrumb(itemId);
  // Incomplete catalog stubs (tests) omit `courses` — skip browse indexing then.
  const browse =
    Array.isArray(catalog.courses) && catalog.courses.length > 0
      ? browseBreadcrumbForItem(itemId, catalog, runtime)
      : {};
  const category = browse.category ?? categoryForCourseId(course?.id, runtime);
  const track = browse.track ?? (category ? trackForCategory(category.id, runtime) : undefined);

  const segments: CatalogTrailSegment[] = [];
  if (track?.title) {
    segments.push({ kind: 'track', label: track.title, trackId: track.id });
  }
  const mid = category?.title ?? course?.title;
  if (mid && mid !== segments[0]?.label) {
    segments.push({
      kind: 'category',
      label: mid,
      ...(track?.id ? { trackId: track.id } : {}),
      ...(category?.id ? { categoryId: category.id } : {}),
    });
  }
  if (topic?.title && topic.title !== mid) {
    segments.push({
      kind: 'topic',
      label: topic.title,
      ...(track?.id ? { trackId: track.id } : {}),
      ...(category?.id ? { categoryId: category.id } : {}),
    });
  }
  return segments;
}

export function catalogTrailForItem(
  itemId: string,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): string[] {
  return catalogSegmentsForItem(itemId, catalog, runtime).map((segment) => segment.label);
}
