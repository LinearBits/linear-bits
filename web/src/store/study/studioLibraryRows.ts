import type { Catalog } from '@/content/catalog';
import { accessRankComparator } from '@/content/catalogLock';
import { catalogCacheKey } from '@/content/catalogStore';
import { canonicalItemId } from '@/content/catalog';
import {
  categoryIdForItem,
  getAllCategories,
  getBrowseItemsForCategory,
  getCategoriesForTrack,
  type TrackId,
} from '@/content/browse';
import { getInterviewCompany } from '@/content/companyInterviews';
import { companyAskedRank, getProblemCompanyBreadth } from '@/content/companyFrequency';
import { problemFamilySlot, type ProblemFamilySlot } from '@/content/problemFamilies';
import type { Difficulty, Item } from '@/content/types';
import type { CompanyFrequencyPayload } from '@/platform/api/companyFrequencyApi';
import { parseSearchTerms, scoreDocument } from '@/lib/search/score';
import type { SearchDocument } from '@/lib/search/types';
import type { LibraryGameProgress, LibraryGameStage } from './libraryGames';
import { libraryCompanyIds, libraryPatternLabel } from './libraryPreview';
import {
  matchesGalleryItem,
  type GalleryFacetMarks,
  type GalleryFacets,
  type GalleryKindFacet,
  type GalleryStatusFacet,
} from './studioGalleryFacets';

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export const LIBRARY_PAGE_SIZE = 50;

export const LIBRARY_SORT_KEYS = [
  'default',
  'path',
  'free',
  'asked',
  'title',
  'difficulty',
  'status',
  'topic',
  'game',
] as const;
export type LibrarySortKey = (typeof LIBRARY_SORT_KEYS)[number];
export type LibrarySortDir = 'asc' | 'desc';

const DIFFICULTY_RANK: Readonly<Record<string, number>> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

/** Flatten every browse-visible catalog item, deduped by canonical id. */
export function listLibraryItems(catalogRef: Catalog): Item[] {
  // Taxonomy can swap without a new catalog identity, so this list is rebuilt
  // on each call. Category item lists below are already cached on the catalog.
  const catalog = catalogCacheKey(catalogRef);
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const category of getAllCategories()) {
    for (const item of getBrowseItemsForCategory(category.id, catalog)) {
      const id = canonicalItemId(item.id);
      if (seen.has(id)) continue;
      seen.add(id);
      items.push(item);
    }
  }
  return items;
}

function itemMatchesLibraryScope(
  item: Item,
  catalog: Catalog,
  trackId: TrackId | null,
  categoryId: string | null,
  /** The course's category ids, when the caller scopes many items at once. */
  trackCategoryIds?: ReadonlySet<string>,
): boolean {
  if (categoryId) return categoryIdForItem(item.id, catalog) === categoryId;
  if (!trackId) return true;
  const catId = categoryIdForItem(item.id, catalog);
  if (!catId) return false;
  if (trackCategoryIds) return trackCategoryIds.has(catId);
  return getCategoriesForTrack(trackId).some((category) => category.id === catId);
}

const itemDocCache = new WeakMap<Item, SearchDocument>();

function itemSearchDoc(item: Item): SearchDocument {
  const cached = itemDocCache.get(item);
  if (cached) return cached;
  const doc: SearchDocument = {
    kind: 'problem',
    id: item.id,
    title: item.title,
    subtitle: item.difficulty ?? item.kind,
    keywords: [item.summary, ...item.tags].filter((value): value is string => Boolean(value)),
  };
  itemDocCache.set(item, doc);
  return doc;
}

/**
 * `query` may be pre-parsed terms: the scorer caches compacted terms by array
 * identity, so a caller filtering many items must parse once and pass the array.
 */
function itemMatchesLibrarySearch(item: Item, query: string | string[]): boolean {
  const terms = typeof query === 'string' ? parseSearchTerms(query) : query;
  if (terms.length === 0) return true;
  return scoreDocument(itemSearchDoc(item), terms) > 0;
}

/** Curriculum-only courses have no problems — show every kind instead of an empty table. */
export function effectiveLibraryKind(
  items: readonly Item[],
  kind: GalleryKindFacet,
): GalleryKindFacet {
  if (kind !== 'problem') return kind;
  return items.some((item) => item.kind === 'problem') ? 'problem' : 'all';
}

function scopeLibraryItems(
  items: readonly Item[],
  opts: {
    catalog: Catalog;
    query?: string;
    trackId?: TrackId | null;
    categoryId?: string | null;
    taggedIds?: ReadonlySet<string>;
  },
): { inScope: Item[]; scoped: Item[] } {
  const trackId = opts.trackId ?? null;
  const categoryId = opts.categoryId ?? null;
  const trackCategoryIds =
    trackId && !categoryId
      ? new Set(getCategoriesForTrack(trackId).map((category) => category.id))
      : undefined;
  const inScope = items.filter((item) =>
    itemMatchesLibraryScope(item, opts.catalog, trackId, categoryId, trackCategoryIds),
  );
  if (!opts.query?.trim()) return { inScope, scoped: inScope };
  const terms = parseSearchTerms(opts.query);
  const tagged = opts.taggedIds;
  return {
    inScope,
    scoped: inScope.filter(
      (item) => itemMatchesLibrarySearch(item, terms) || tagged?.has(item.id) === true,
    ),
  };
}

interface LibraryCompanyCount {
  id: string;
  name: string;
  count: number;
}

interface LibraryPatternCount {
  label: string;
  count: number;
}

export interface LibraryFacetCounts {
  total: number;
  saved: number;
  status: Record<Exclude<GalleryStatusFacet, 'all'>, number>;
  difficulty: Record<Difficulty, number>;
  kind: Record<'problem' | 'reading' | 'quiz', number>;
  /** The course/topic scope by kind, before search and chips — what the Type switch offers. */
  kindInScope: Record<'problem' | 'reading' | 'quiz', number>;
  game: Record<LibraryGameStage, number>;
  /** Companies with at least one scoped item, most items first. */
  companies: LibraryCompanyCount[];
  /** Algorithm patterns present in the current scope, most items first. */
  patterns: LibraryPatternCount[];
  /** Free vs Pro breakdown within the current scope. */
  access: { free: number; pro: number };
}

/**
 * `kind` is tallied over every scoped item (the kind chips switch between
 * them); every other facet counts only rows of `rowKind`, the kind the table
 * actually shows, so a chip never promises more rows than clicking it yields.
 *
 * With `facets`, each group is also counted with every OTHER active chip
 * applied (the board filter's rule): with Solved on, the Easy chip used to
 * count every Easy row, then clicking it showed only the solved ones.
 */
export function libraryFacetCounts(
  items: readonly Item[],
  marks: GalleryFacetMarks,
  rowKind: GalleryKindFacet = 'all',
  facets?: GalleryFacets,
  inScope: readonly Item[] = items,
): LibraryFacetCounts {
  const status = { todo: 0, attempted: 0, solved: 0 };
  const difficulty = { Easy: 0, Medium: 0, Hard: 0 };
  const kind = { problem: 0, reading: 0, quiz: 0 };
  const kindInScope = { problem: 0, reading: 0, quiz: 0 };
  const game = { unplayed: 0, playing: 0, cleared: 0 };
  const companies = new Map<string, number>();
  const patterns = new Map<string, number>();
  const access = { free: 0, pro: 0 };
  let saved = 0;
  let total = 0;
  const others = facets ? { ...facets, kind: 'all' as const } : null;
  const passesWithout = (item: Item, neutral: Partial<GalleryFacets>): boolean =>
    others === null || matchesGalleryItem(item, { ...others, ...neutral }, marks);
  for (const item of inScope) {
    if (item.kind === 'problem' || item.kind === 'reading' || item.kind === 'quiz') {
      kindInScope[item.kind] += 1;
    }
  }
  for (const item of items) {
    if (item.kind === 'problem' || item.kind === 'reading' || item.kind === 'quiz') {
      if (passesWithout(item, {})) kind[item.kind] += 1;
    }
    if (rowKind !== 'all' && item.kind !== rowKind) continue;
    total += 1;
    if (
      (item.difficulty === 'Easy' || item.difficulty === 'Medium' || item.difficulty === 'Hard') &&
      passesWithout(item, { difficulty: null })
    ) {
      difficulty[item.difficulty] += 1;
    }
    if (marks.savedIds.has(item.id) && passesWithout(item, { saved: false })) saved += 1;
    if (passesWithout(item, { status: 'all' })) {
      if (marks.solvedIds.has(item.id)) status.solved += 1;
      else if (marks.attemptedIds.has(item.id)) status.attempted += 1;
      else status.todo += 1;
    }
    const stage = marks.gameStages?.get(item.id);
    if (stage && passesWithout(item, { game: 'all' })) game[stage] += 1;
    if (passesWithout(item, { company: null })) {
      for (const companyId of libraryCompanyIds(item)) {
        companies.set(companyId, (companies.get(companyId) ?? 0) + 1);
      }
    }
    if (passesWithout(item, { pattern: null })) {
      const pattern = libraryPatternLabel(item);
      if (pattern) patterns.set(pattern, (patterns.get(pattern) ?? 0) + 1);
    }
    if (marks.freeIds && passesWithout(item, { access: 'all' })) {
      if (marks.freeIds.has(item.id)) access.free += 1;
      else access.pro += 1;
    }
  }
  return {
    total,
    saved,
    status,
    difficulty,
    kind,
    kindInScope,
    game,
    companies: [...companies]
      .map(([id, count]) => ({ id, name: getInterviewCompany(id)?.name ?? id, count }))
      .sort((left, right) => right.count - left.count || collator.compare(left.name, right.name)),
    patterns: [...patterns]
      .map(([label, count]) => ({ label, count }))
      .sort((left, right) => right.count - left.count || collator.compare(left.label, right.label)),
    access,
  };
}

export function filterLibraryItems(
  items: readonly Item[],
  opts: {
    catalog: Catalog;
    query?: string;
    trackId?: TrackId | null;
    categoryId?: string | null;
    /** Items whose learner tags match `query` — the typeahead lists them, so search keeps them. */
    taggedIds?: ReadonlySet<string>;
    facets: GalleryFacets;
    marks: GalleryFacetMarks;
  },
): { items: Item[]; effectiveKind: GalleryKindFacet; scoped: Item[]; inScope: Item[] } {
  const { inScope, scoped } = scopeLibraryItems(items, opts);
  const kind = effectiveLibraryKind(scoped, opts.facets.kind);
  const facets = kind === opts.facets.kind ? opts.facets : { ...opts.facets, kind };
  return {
    items: scoped.filter((item) => matchesGalleryItem(item, facets, opts.marks)),
    effectiveKind: kind,
    scoped,
    inScope,
  };
}

/** Per-row values the non-catalog sort keys read; hosts pass what they track. */
export interface LibrarySortContext {
  /** Item ids the operator pinned to the top of Recommended, in order. */
  pinnedIds?: readonly string[];
  /** 0 new, 1 started, 2 done, 3 mastered. */
  statusRank?: (item: Item) => number;
  topicTitle?: (item: Item) => string | null;
  /** Share of game levels cleared, or null when the row has no game. */
  gameShare?: (item: Item) => number | null;
  /** Exact company scores when the viewer's plan includes them. */
  companyFrequency?: CompanyFrequencyPayload | undefined;
}

type ValueSortKey = Exclude<LibrarySortKey, 'default' | 'path' | 'free'>;

function librarySortValue(
  item: Item,
  key: ValueSortKey,
  context: LibrarySortContext,
): string | number | null {
  switch (key) {
    case 'asked': {
      // Most asked first when ascending; rows with no company reports sink.
      if (getProblemCompanyBreadth(item).companyCount === 0) return null;
      return -companyAskedRank(item, context.companyFrequency);
    }
    case 'title':
      return item.title;
    case 'difficulty':
      return DIFFICULTY_RANK[item.difficulty ?? ''] ?? null;
    case 'status':
      return context.statusRank?.(item) ?? null;
    case 'topic':
      return context.topicTitle?.(item) || null;
    case 'game':
      return context.gameShare?.(item) ?? null;
  }
}

/**
 * Recommended order: all Free rows first, then Pro rows. Within each access
 * tier, the operator's pins come first in their order, followed by the rest of
 * each pinned problem's family in that tier; after that, rows follow path order
 * and the first row met from a family pulls the rest of its tier-mates from
 * that family in behind it in family order. So Two Sum, Two Sum II and 3Sum
 * read as one run at the top without pulling locked Pro family members ahead of
 * the remaining Free problems.
 *
 * Only rows already in `items` take part: a filter or topic narrows a family
 * to its members on screen.
 */
export function recommendedLibraryOrder(
  items: readonly Item[],
  catalog: Catalog,
  pinnedIds: readonly string[] = [],
): Item[] {
  const pinRank = new Map<string, number>();
  pinnedIds.forEach((id, index) => {
    const canonical = canonicalItemId(id);
    if (!pinRank.has(canonical)) pinRank.set(canonical, index);
  });
  const rankOfPin = (item: Item): number | undefined =>
    pinRank.get(canonicalItemId(item.id)) ??
    (item.pluginId ? pinRank.get(canonicalItemId(item.pluginId)) : undefined);

  const orderTier = (tierItems: readonly Item[]): Item[] => {
    const slots = new Map<Item, ProblemFamilySlot | null>();
    const members = new Map<string, Item[]>();
    for (const item of tierItems) {
      const slot = problemFamilySlot(item);
      slots.set(item, slot);
      if (!slot) continue;
      const list = members.get(slot.family.id);
      if (list) list.push(item);
      else members.set(slot.family.id, [item]);
    }
    for (const list of members.values()) {
      list.sort((left, right) => slots.get(left)!.index - slots.get(right)!.index);
    }

    const tierOut: Item[] = [];
    const placed = new Set<Item>();
    const place = (item: Item) => {
      if (placed.has(item)) return;
      placed.add(item);
      tierOut.push(item);
    };
    const placeFamily = (item: Item) => {
      const slot = slots.get(item);
      if (!slot) return place(item);
      for (const member of members.get(slot.family.id) ?? []) place(member);
    };

    const pinned = tierItems
      .filter((item) => rankOfPin(item) !== undefined)
      .sort((left, right) => rankOfPin(left)! - rankOfPin(right)!);
    for (const item of pinned) place(item);
    for (const item of pinned) placeFamily(item);
    for (const item of tierItems) placeFamily(item);
    return tierOut;
  };

  const byAccess = accessRankComparator(catalog);
  const position = new Map(items.map((item, index) => [item, index]));
  const byTier = [...items].sort(
    (left, right) => byAccess(left, right) || position.get(left)! - position.get(right)!,
  );
  if (byTier.length === 0) return [];
  const tiers: Item[][] = [];
  for (const item of byTier) {
    const prev = tiers.at(-1);
    if (!prev || byAccess(prev[0], item) !== 0) {
      tiers.push([item]);
    } else {
      prev.push(item);
    }
  }
  return tiers.flatMap(orderTier);
}

/**
 * Recommended order by default (see {@link recommendedLibraryOrder}); `path`
 * keeps catalog order and `free` lists rows the viewer can open first, then
 * by title. Every other key breaks ties by title ascending, and rows with no
 * value for the key — a lesson has no difficulty, a quiz no game — sink below
 * the rest whichever way the column points.
 */
export function sortLibraryItems(
  items: readonly Item[],
  catalog: Catalog,
  key: LibrarySortKey = 'default',
  dir: LibrarySortDir = 'asc',
  context: LibrarySortContext = {},
): Item[] {
  const sign = dir === 'desc' ? -1 : 1;
  if (key === 'default') {
    const order = recommendedLibraryOrder(items, catalog, context.pinnedIds);
    return dir === 'desc' ? order.reverse() : order;
  }
  if (key === 'path') return dir === 'desc' ? [...items].reverse() : [...items];
  if (key === 'free') {
    const byAccess = accessRankComparator(catalog);
    return [...items].sort(
      (left, right) => sign * (byAccess(left, right) || collator.compare(left.title, right.title)),
    );
  }
  const keyed = items.map((item) => ({ item, value: librarySortValue(item, key, context) }));
  keyed.sort((left, right) => {
    const byTitle = collator.compare(left.item.title, right.item.title);
    if (left.value === null || right.value === null) {
      if (left.value === right.value) return byTitle;
      return left.value === null ? 1 : -1;
    }
    const primary =
      typeof left.value === 'string' || typeof right.value === 'string'
        ? collator.compare(String(left.value), String(right.value))
        : left.value - right.value;
    if (primary !== 0) return primary * sign;
    return key === 'title' ? 0 : byTitle;
  });
  return keyed.map((entry) => entry.item);
}

export interface LibraryProgressSummary {
  total: number;
  solved: number;
  attempted: number;
  difficulty: Record<Difficulty, { total: number; solved: number }>;
  games: {
    /** Rows that offer a game. */
    total: number;
    cleared: number;
    levelsCleared: number;
    levelsTotal: number;
  };
}

/** Where the learner stands across a set of rows — the strip above the table. */
export function libraryProgressSummary(
  items: readonly Item[],
  marks: GalleryFacetMarks,
  gameProgressFor: (item: Item) => LibraryGameProgress | null,
): LibraryProgressSummary {
  const difficulty = {
    Easy: { total: 0, solved: 0 },
    Medium: { total: 0, solved: 0 },
    Hard: { total: 0, solved: 0 },
  };
  const games = { total: 0, cleared: 0, levelsCleared: 0, levelsTotal: 0 };
  let solved = 0;
  let attempted = 0;
  for (const item of items) {
    const isSolved = marks.solvedIds.has(item.id);
    if (isSolved) solved += 1;
    else if (marks.attemptedIds.has(item.id)) attempted += 1;
    if (item.difficulty === 'Easy' || item.difficulty === 'Medium' || item.difficulty === 'Hard') {
      difficulty[item.difficulty].total += 1;
      if (isSolved) difficulty[item.difficulty].solved += 1;
    }
    const progress = gameProgressFor(item);
    if (progress && progress.total > 0) {
      games.total += 1;
      games.levelsTotal += progress.total;
      games.levelsCleared += progress.completed;
      if (progress.completed >= progress.total) games.cleared += 1;
    }
  }
  return { total: items.length, solved, attempted, difficulty, games };
}

/**
 * A random row to start on, so "Pick one" is a real next step: an unsolved
 * problem the viewer can practice first, then any unsolved row they can open,
 * then anything they can open, then anything at all. Null only for an empty list.
 */
export function pickLibraryItem(
  items: readonly Item[],
  marks: { isSolved: (item: Item) => boolean; isBlocked?: (item: Item) => boolean },
  random: () => number = Math.random,
): Item | null {
  const playable = (item: Item) => !marks.isBlocked?.(item);
  const tiers: readonly ((item: Item) => boolean)[] = [
    (item) => item.kind === 'problem' && !marks.isSolved(item) && playable(item),
    (item) => !marks.isSolved(item) && playable(item),
    playable,
    () => true,
  ];
  for (const tier of tiers) {
    const pool = items.filter(tier);
    if (pool.length === 0) continue;
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? null;
  }
  return null;
}

export function paginateLibraryItems<T>(
  items: readonly T[],
  page: number,
  pageSize = LIBRARY_PAGE_SIZE,
): {
  page: number;
  pageCount: number;
  start: number;
  end: number;
  items: T[];
} {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize) || 1);
  const safePage = Math.min(Math.max(0, page), pageCount - 1);
  const start = items.length === 0 ? 0 : safePage * pageSize;
  const end = Math.min(start + pageSize, items.length);
  return {
    page: safePage,
    pageCount,
    start,
    end,
    items: items.slice(start, end),
  };
}

export function libraryCountLabel(start: number, end: number, total: number): string {
  if (total === 0) return '0 of 0';
  return `${start + 1}–${end} of ${total}`;
}

export function libraryPageWindow(page: number, pageCount: number, radius = 2): number[] {
  if (pageCount <= 0) return [];
  const start = Math.max(0, page - radius);
  const end = Math.min(pageCount - 1, page + radius);
  const pages: number[] = [];
  for (let index = start; index <= end; index += 1) pages.push(index);
  return pages;
}
