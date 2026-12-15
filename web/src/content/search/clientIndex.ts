import type { Catalog } from '@/content/catalog';
import { catalog, getCatalogGeneration, subscribeCatalog } from '@/content/catalogStore';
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
  compactDocumentTitle,
  compactSearchText,
  documentMatchesFacets,
  parseSearchTerms,
  scoreDocument,
  titleCollator,
} from '@/lib/search/score';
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

let cachedCourseTitles: Map<string, string> | null = null;

/** courseId → display title, so a lesson is findable by its course's human name. */
function courseTitlesById(): Map<string, string> {
  if (!cachedCourseTitles) {
    cachedCourseTitles = new Map(getContentTracks().map((track) => [track.id, track.title]));
  }
  return cachedCourseTitles;
}

function itemToSearchDocument(
  item: Item,
  catalogRef: Catalog = catalog,
  courseTitles?: ReadonlyMap<string, string>,
): SearchDocument {
  const categoryId = categoryIdForItem(item.id, catalogRef);
  const track = categoryId ? trackForCategory(categoryId) : undefined;
  // Indexing only `courseId` made lessons reachable by slug but not by course
  // title — they silently dropped out of search whenever a course was renamed.
  const courseTitle = item.courseId
    ? (courseTitles ?? courseTitlesById()).get(item.courseId)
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

function buildStaticIndex(catalogRef: Catalog): SearchDocument[] {
  const docs: SearchDocument[] = [];
  const seenItems = new Set<string>();
  // Resolved once — every indexed item would otherwise rebuild the same map.
  const courseTitles = courseTitlesById();

  for (const track of getContentTracks()) {
    docs.push(courseToSearchDocument(track));
  }

  for (const cat of getAllCategories()) {
    docs.push(categoryToSearchDocument(cat));
    for (const item of getBrowseItemsForCategory(cat.id, catalogRef)) {
      if (seenItems.has(item.id)) continue;
      seenItems.add(item.id);
      docs.push(itemToSearchDocument(item, catalogRef, courseTitles));
    }
  }

  for (const item of catalogRef.items) {
    if (!item.pluginId || seenItems.has(item.id)) continue;
    seenItems.add(item.id);
    docs.push(itemToSearchDocument(item, catalogRef, courseTitles));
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

  for (const skill of getLiveTechSkills()) {
    docs.push(techSkillToSearchDocument(skill));
  }

  return docs;
}

let cachedCatalog: Catalog | null = null;
let cachedIndex: SearchDocument[] | null = null;
let cachedGeneration = -1;
let cachedTechSkillsGeneration = -1;

/** Reset cached index (tests + catalog swaps). */
export function resetClientSearchIndex(): void {
  cachedCatalog = null;
  cachedIndex = null;
  cachedGeneration = -1;
  cachedTechSkillsGeneration = -1;
  cachedCourseTitles = null;
}

subscribeCatalog(() => {
  resetClientSearchIndex();
});

function getClientSearchIndex(catalogRef: Catalog = catalog): SearchDocument[] {
  const gen = getCatalogGeneration();
  // The tech-skill knowledge base swaps on its own counter (the API payload lands
  // when /learn/tech hydrates it), so a catalog generation alone cannot see it.
  const techGen = getTechSkillsGeneration();
  if (
    cachedIndex &&
    cachedCatalog === catalogRef &&
    cachedGeneration === gen &&
    cachedTechSkillsGeneration === techGen
  ) {
    return cachedIndex;
  }
  cachedCatalog = catalogRef;
  cachedGeneration = gen;
  cachedTechSkillsGeneration = techGen;
  cachedIndex = buildStaticIndex(catalogRef);
  return cachedIndex;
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
  opts: ClientSearchOptions & { catalog?: Catalog } = {},
): SearchHit[] {
  const catalogRef = opts.catalog ?? catalog;
  const terms = parseSearchTerms(query);
  const compactQuery = compactSearchText(query);
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const recent = new Set(opts.recentIds ?? []);
  const usesCatalog =
    !opts.kinds?.length || opts.kinds.some((kind) => CATALOG_SEARCH_KINDS.has(kind));
  const base = usesCatalog ? getClientSearchIndex(catalogRef) : EMPTY_SEARCH_INDEX;
  // Iterate the two sources rather than concatenating them: `base` is the whole
  // ~450-600 document index and this runs on every keystroke.
  const pools: readonly (readonly SearchDocument[])[] = opts.extra?.length
    ? [base, opts.extra]
    : [base];

  const scored: { doc: SearchDocument; score: number }[] = [];
  for (const pool of pools) {
    for (const doc of pool) {
      if (!kindAllowed(doc.kind, opts.kinds)) continue;
      if (!documentMatchesFacets(doc, opts.facets)) continue;

      let score: number;
      if (terms.length === 0) {
        score = 1;
      } else {
        score = scoreDocument(doc, terms);
        if (score <= 0) continue;
      }
      if (compactQuery && compactDocumentTitle(doc) === compactQuery) score += EXACT_TITLE_BOOST;
      if (recent.has(doc.id) || recent.has(`${doc.kind}:${doc.id}`)) score += RECENT_BOOST;

      scored.push({ doc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || titleCollator.compare(a.doc.title, b.doc.title));
  return scored.slice(0, limit).map(({ doc, score }) => ({ ...doc, score }));
}
