import type { Catalog } from '@/content/catalog';
import { getCatalogGeneration, getLiveCatalog } from '@/content/catalogStore';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { Item } from '@/content/types';
import { GLOSSARY } from '@/content/glossary';
import {
  categoryIdForItem,
  getAllCategories,
  getBrowseItemsForCategory,
  trackForCategory,
  type BrowseCategory,
} from '@/content/browse';
import { getContentTracks, type BrowseTrack } from '@/content/taxonomy';
import { getLiveTechSkills, getTechSkillsGeneration } from '@/content/techSkillsLive';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  catalogScorer,
  compactDocumentTitle,
  compactSearchText,
  documentMatchesFacets,
  parseSearchTerms,
  scoreDocument,
  titleCollator,
} from '@/lib/search/score';
import { createFuzzySearchIndex, type FuzzySearchIndex } from '@/lib/search/fuzzyIndex';
import type {
  ClientSearchOptions,
  SearchDocument,
  SearchHit,
  SearchHitKind,
} from '@/lib/search/types';

const DEFAULT_LIMIT = 40;
const RECENT_BOOST = 5;
const EXACT_TITLE_BOOST = 100;
const CATALOG_SEARCH_KINDS = new Set<SearchHitKind>([
  'course',
  'category',
  'problem',
  'glossary',
  'skill',
]);
const EMPTY_SEARCH_INDEX: readonly SearchDocument[] = [];

function uniqueKeywords(values: Array<string | undefined>): string[] {
  const set = new Set<string>();
  for (const v of values) {
    const trimmed = v?.trim();
    if (trimmed) set.add(trimmed);
  }
  return Array.from(set);
}

/** courseId → display title, so a lesson is findable by its course's human name. */
function courseTitlesById(runtime: AppRuntime = currentAppRuntime()): Map<string, string> {
  return new Map(getContentTracks(runtime).map((track) => [track.id, track.title]));
}

function itemToSearchDocument(
  item: Item,
  catalogRef: Catalog,
  courseTitles?: ReadonlyMap<string, string>,
  runtime: AppRuntime = currentAppRuntime(),
): SearchDocument {
  const categoryId = categoryIdForItem(item.id, catalogRef, runtime);
  const track = categoryId ? trackForCategory(categoryId, runtime) : undefined;
  // Indexing only `courseId` made lessons reachable by slug but not by course
  // title — they silently dropped out of search whenever a course was renamed.
  const courseTitle = item.courseId
    ? (courseTitles ?? courseTitlesById(runtime)).get(item.courseId)
    : undefined;
  return {
    kind: 'problem',
    id: item.id,
    title: item.title,
    subtitle: item.difficulty ?? item.kind,
    keywords: uniqueKeywords([
      item.id,
      item.pluginId,
      item.summary,
      item.courseId,
      courseTitle,
      item.topicId,
      item.source?.label,
      ...item.tags,
    ]),
    facets: {
      ...(item.difficulty ? { difficulty: item.difficulty } : {}),
      ...(track ? { track: track.id } : {}),
      ...(categoryId ? { categoryId } : {}),
    },
  };
}

function categoryToSearchDocument(cat: BrowseCategory): SearchDocument {
  return {
    kind: 'category',
    id: cat.id,
    title: cat.title,
    subtitle: 'category',
    keywords: uniqueKeywords([cat.summary, cat.description]),
  };
}

function techSkillToSearchDocument(skill: TechSkillDef): SearchDocument {
  return {
    kind: 'skill',
    id: skill.id,
    title: skill.name,
    subtitle: skill.kind,
    keywords: uniqueKeywords([
      skill.summary,
      skill.lexiconName,
      ...(skill.aliases ?? []),
      ...skill.categoryIds,
    ]),
  };
}

function courseToSearchDocument(track: BrowseTrack): SearchDocument {
  return {
    kind: 'course',
    id: track.id,
    title: track.title,
    subtitle: 'course',
    keywords: uniqueKeywords([track.id, track.summary]),
    facets: { track: track.id },
  };
}

function buildStaticIndex(
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): SearchDocument[] {
  const docs: SearchDocument[] = [];
  const seenItems = new Set<string>();
  // Resolved once — every indexed item would otherwise rebuild the same map.
  const courseTitles = courseTitlesById(runtime);

  for (const track of getContentTracks(runtime)) {
    docs.push(courseToSearchDocument(track));
  }

  for (const cat of getAllCategories(runtime)) {
    docs.push(categoryToSearchDocument(cat));
    for (const item of getBrowseItemsForCategory(cat.id, catalogRef, runtime)) {
      if (seenItems.has(item.id)) continue;
      seenItems.add(item.id);
      docs.push(itemToSearchDocument(item, catalogRef, courseTitles, runtime));
    }
  }

  for (const item of catalogRef.items) {
    if (!item.pluginId || seenItems.has(item.id)) continue;
    seenItems.add(item.id);
    docs.push(itemToSearchDocument(item, catalogRef, courseTitles, runtime));
  }

  for (const term of GLOSSARY) {
    docs.push({
      kind: 'glossary',
      id: `glossary:${term.term}`,
      title: term.term,
      subtitle: 'glossary',
      keywords: uniqueKeywords([term.def, ...(term.tags ?? [])]),
    });
  }

  for (const skill of getLiveTechSkills(runtime)) {
    docs.push(techSkillToSearchDocument(skill));
  }

  return docs;
}

interface ClientSearchIndexCache {
  cachedCatalog: Catalog | null;
  cachedIndex: SearchDocument[] | null;
  cachedFuzzyIndex: FuzzySearchIndex | null;
  cachedGeneration: number;
  cachedTechSkillsGeneration: number;
}

const CLIENT_SEARCH_INDEX_TOKEN = createRuntimeToken<ClientSearchIndexCache>('clientSearchIndex');

function searchIndexCacheFor(runtime: AppRuntime): ClientSearchIndexCache {
  return runtime.get(CLIENT_SEARCH_INDEX_TOKEN, () => ({
    cachedCatalog: null,
    cachedIndex: null,
    cachedFuzzyIndex: null,
    cachedGeneration: -1,
    cachedTechSkillsGeneration: -1,
  }));
}

/** Reset cached index on a runtime (tests + catalog swaps). */
export function resetClientSearchIndex(runtime: AppRuntime): void {
  const cache = searchIndexCacheFor(runtime);
  cache.cachedCatalog = null;
  cache.cachedIndex = null;
  cache.cachedFuzzyIndex = null;
  cache.cachedGeneration = -1;
  cache.cachedTechSkillsGeneration = -1;
}

function getClientSearchIndex(
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): SearchDocument[] {
  const cache = searchIndexCacheFor(runtime);
  const gen = getCatalogGeneration(runtime);
  // The tech-skill knowledge base swaps on its own counter (the API payload lands
  // when /learn/tech hydrates it), so a catalog generation alone cannot see it.
  const techGen = getTechSkillsGeneration(runtime);
  if (
    cache.cachedIndex &&
    cache.cachedCatalog === catalogRef &&
    cache.cachedGeneration === gen &&
    cache.cachedTechSkillsGeneration === techGen
  ) {
    return cache.cachedIndex;
  }
  cache.cachedCatalog = catalogRef;
  cache.cachedGeneration = gen;
  cache.cachedTechSkillsGeneration = techGen;
  cache.cachedIndex = buildStaticIndex(catalogRef, runtime);
  cache.cachedFuzzyIndex = null;
  return cache.cachedIndex;
}

function getFuzzyClientSearchIndex(
  catalogRef: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): FuzzySearchIndex {
  const docs = getClientSearchIndex(catalogRef, runtime);
  const cache = searchIndexCacheFor(runtime);
  if (!cache.cachedFuzzyIndex) {
    cache.cachedFuzzyIndex = createFuzzySearchIndex(docs);
  }
  return cache.cachedFuzzyIndex;
}

function kindAllowed(kind: SearchHitKind, kinds?: SearchHitKind[]): boolean {
  if (!kinds || kinds.length === 0) return true;
  return kinds.includes(kind);
}

/**
 * Ranked client search over the static catalog (+ optional extra docs).
 * Empty query returns docs with score 1 (useful for recent/all lists); callers
 * that want no results on empty query should check `query.trim()` themselves.
 */
export function searchClient(
  query: string,
  opts: ClientSearchOptions & { catalog?: Catalog; runtime?: AppRuntime } = {},
): SearchHit[] {
  const catalogRef = opts.catalog ?? getLiveCatalog(opts.runtime);
  const terms = parseSearchTerms(query);
  const compactQuery = compactSearchText(query);
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const recent = new Set(opts.recentIds ?? []);
  const usesCatalog =
    !opts.kinds?.length || opts.kinds.some((kind) => CATALOG_SEARCH_KINDS.has(kind));
  const base = usesCatalog ? getClientSearchIndex(catalogRef, opts.runtime) : EMPTY_SEARCH_INDEX;
  // Iterate the two sources rather than concatenating them: `base` is the whole
  // ~450-600 document index and this runs on every keystroke.
  const pools: readonly (readonly SearchDocument[])[] = opts.extra?.length
    ? [base, opts.extra]
    : [base];

  const scored: { doc: SearchDocument; score: number }[] = [];
  const scoreCatalog = catalogScorer(terms);
  for (const pool of pools) {
    for (const doc of pool) {
      if (!kindAllowed(doc.kind, opts.kinds)) continue;
      if (!documentMatchesFacets(doc, opts.facets)) continue;

      let score: number;
      if (terms.length === 0) {
        score = 1;
      } else {
        score = pool === base ? scoreCatalog(doc) : scoreDocument(doc, terms);
        if (score <= 0) continue;
      }
      if (compactQuery && compactDocumentTitle(doc) === compactQuery) score += EXACT_TITLE_BOOST;
      if (recent.has(doc.id) || recent.has(`${doc.kind}:${doc.id}`)) score += RECENT_BOOST;

      scored.push({ doc, score });
    }
  }

  if (terms.length > 0 && scored.length < limit) {
    const seen = new Set(scored.map((item) => `${item.doc.kind}:${item.doc.id}`));
    const fuzzyPools: SearchHit[][] = [];
    if (usesCatalog) {
      fuzzyPools.push(
        getFuzzyClientSearchIndex(catalogRef, opts.runtime).search(query, {
          limit: limit * 2,
          ...(opts.facets ? { facets: opts.facets } : {}),
          fuzzy: 0.2,
        }),
      );
    }
    if (opts.extra?.length) {
      fuzzyPools.push(
        createFuzzySearchIndex(opts.extra).search(query, {
          limit: limit * 2,
          ...(opts.facets ? { facets: opts.facets } : {}),
          fuzzy: 0.2,
        }),
      );
    }
    for (const hits of fuzzyPools) {
      for (const hit of hits) {
        if (!kindAllowed(hit.kind, opts.kinds)) continue;
        const key = `${hit.kind}:${hit.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const recentBoost = recent.has(hit.id) || recent.has(key) ? 0.1 : 0;
        const { score: fuzzyRaw, ...doc } = hit;
        scored.push({
          doc,
          score: Math.min(0.49, Math.max(0.01, fuzzyRaw / 1000)) + recentBoost,
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || titleCollator.compare(a.doc.title, b.doc.title));
  return scored.slice(0, limit).map(({ doc, score }) => ({ ...doc, score }));
}
