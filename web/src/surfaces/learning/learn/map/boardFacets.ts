import { DIFFICULTIES } from '@/content/difficultyTint';
import type { Difficulty } from '@/content/types';
import type { MapCardData, MapCardFlowNode, MapNodeStatus } from '@/domain/learn/mapTypes';
import { STATUS_META } from './statusMeta';

export type BoardStatusFacet = 'all' | 'next' | MapNodeStatus;
export type BoardSort = 'access' | 'board' | 'difficulty' | 'title';

/** Which facet a chip/handler belongs to — the id an individual "clear" acts on. */
export type BoardFacetKey = 'status' | 'difficulty' | 'saved' | 'tag' | 'query';

/**
 * Boards open on the access ladder: a learner scanning a chapter should meet
 * what they can open before what they cannot. `'board'` restores the authored
 * teaching sequence for anyone who wants it.
 */
export const DEFAULT_BOARD_SORT: BoardSort = 'access';

export interface BoardFacets {
  status: BoardStatusFacet;
  difficulty: Difficulty | null;
  sort: BoardSort;
  /** Only bookmarked problems. */
  saved: boolean;
  /** One learner-defined tag (the persisted slot the old tag control used). */
  tag: string | null;
}

/** Sort is a view preference, not a filter — clearing filters leaves it alone. */
export const EMPTY_FACETS: BoardFacets = {
  status: 'all',
  difficulty: null,
  sort: DEFAULT_BOARD_SORT,
  saved: false,
  tag: null,
};

/**
 * The learner's marks, resolved by the caller from the bookmark and problem-tag
 * stores. Passed alongside facets so the matchers stay pure functions.
 */
export interface BoardMarks {
  savedIds: ReadonlySet<string>;
  tagsById: Readonly<Record<string, readonly string[]>>;
}

const EMPTY_BOARD_MARKS: BoardMarks = { savedIds: new Set<string>(), tagsById: {} };

/** Status labels come from STATUS_META so the filter, chips and legend agree. */
export const BOARD_STATUS_FACETS: readonly { id: BoardStatusFacet; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'next', label: 'Next' },
  { id: 'in-progress', label: STATUS_META['in-progress'].label },
  { id: 'review-due', label: STATUS_META['review-due'].label },
  { id: 'available', label: STATUS_META.available.label },
  { id: 'mastered', label: STATUS_META.mastered.label },
  { id: 'locked', label: STATUS_META.locked.label },
];

const BOARD_STATUS_LABELS = new Map<BoardStatusFacet, string>(
  BOARD_STATUS_FACETS.map((f) => [f.id, f.label]),
);

export const BOARD_SORTS: readonly { id: BoardSort; label: string }[] = [
  { id: 'access', label: 'Free first' },
  { id: 'board', label: 'Course order' },
  { id: 'difficulty', label: 'Difficulty' },
  { id: 'title', label: 'Title (A–Z)' },
];

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

function matchesStatus(card: MapCardData, status: BoardStatusFacet): boolean {
  if (status === 'all') return true;
  return status === 'next' ? card.beacon === true : card.status === status;
}

function matchesDifficulty(card: MapCardData, difficulty: Difficulty | null): boolean {
  return !difficulty || card.difficulty === difficulty;
}

// Graph builders mint a fresh data object per rebuild, so keying on identity
// builds each card's haystack once instead of on every keystroke.
const haystacks = new WeakMap<MapCardData, string>();

function cardHaystack(card: MapCardData): string {
  let haystack = haystacks.get(card);
  if (haystack === undefined) {
    let str = card.title;
    if (card.subtitle) str += ` ${card.subtitle}`;
    if (card.meta) str += ` ${card.meta}`;
    if (card.kind) str += ` ${card.kind}`;
    if (card.difficulty) str += ` ${card.difficulty}`;
    if (card.tags && card.tags.length > 0) {
      str += ` ${card.tags.join(' ')}`;
    }
    haystack = str.toLowerCase();
    haystacks.set(card, haystack);
  }
  return haystack;
}

function matchesQuery(card: MapCardData, query: string): boolean {
  if (!query) return true;
  return cardHaystack(card).includes(query);
}

function matchesSaved(card: MapCardData, saved: boolean, marks: BoardMarks): boolean {
  return !saved || marks.savedIds.has(card.refId);
}

function matchesTag(card: MapCardData, tag: string | null, marks: BoardMarks): boolean {
  if (!tag) return true;
  const list = marks.tagsById[card.refId];
  return list !== undefined && list.includes(tag);
}

/** All facets AND together — `query` must already be trimmed and lowercased. */
export function matchesBoard(
  card: MapCardData,
  facets: BoardFacets,
  query: string,
  marks: BoardMarks = EMPTY_BOARD_MARKS,
): boolean {
  return (
    matchesStatus(card, facets.status) &&
    matchesDifficulty(card, facets.difficulty) &&
    matchesSaved(card, facets.saved, marks) &&
    matchesTag(card, facets.tag, marks) &&
    matchesQuery(card, query)
  );
}

/** Is anything narrowing the board right now? Sort never counts. */
export function boardFacetsActive(facets: BoardFacets, query: string): boolean {
  return (
    facets.status !== 'all' ||
    facets.difficulty !== null ||
    facets.saved ||
    facets.tag !== null ||
    query.length > 0
  );
}

export interface BoardFacetCounts {
  status: Record<BoardStatusFacet, number>;
  difficulty: Record<Difficulty, number>;
  saved: number;
  tag: Record<string, number>;
}

/**
 * Per-chip counts are computed with every OTHER facet applied, so a count is a
 * promise: click it and you get exactly that many cards.
 */
export function countBoardFacets(
  cards: readonly MapCardFlowNode[],
  facets: BoardFacets,
  query: string,
  marks: BoardMarks = EMPTY_BOARD_MARKS,
): BoardFacetCounts {
  const status: Record<BoardStatusFacet, number> = {
    all: 0,
    next: 0,
    locked: 0,
    available: 0,
    'in-progress': 0,
    'review-due': 0,
    mastered: 0,
  };
  const difficulty: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  let saved = 0;
  const tag: Record<string, number> = {};

  for (const node of cards) {
    const card = node.data;
    if (!matchesQuery(card, query)) continue;
    const passStatus = matchesStatus(card, facets.status);
    const passDifficulty = matchesDifficulty(card, facets.difficulty);
    const passSaved = matchesSaved(card, facets.saved, marks);
    const passTag = matchesTag(card, facets.tag, marks);

    if (passDifficulty && passSaved && passTag) {
      status.all += 1;
      status[card.status] += 1;
      if (card.beacon) status.next += 1;
    }
    if (passStatus && passSaved && passTag && card.difficulty) difficulty[card.difficulty] += 1;
    if (passStatus && passDifficulty && passTag && marks.savedIds.has(card.refId)) saved += 1;
    if (passStatus && passDifficulty && passSaved) {
      const list = marks.tagsById[card.refId];
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const t = list[i]!;
          tag[t] = (tag[t] ?? 0) + 1;
        }
      }
    }
  }

  return { status, difficulty, saved, tag };
}

/** Does any card carry a difficulty? Atlas cards (courses) do not. */
export function boardHasDifficulty(cards: readonly MapCardFlowNode[]): boolean {
  return cards.some((node) => Boolean(node.data.difficulty));
}

const DIFFICULTY_RANK: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };

/**
 * Free → sign-in → pro position for one card, supplied by the caller because
 * it needs the catalog and the published free set, and this module stays pure.
 * Cards the resolver cannot place all tie, leaving the surrounding order intact.
 */
export type BoardAccessRank = (refId: string) => number;

const FLAT_ACCESS: BoardAccessRank = () => 0;

/**
 * Order cards inside a section.
 *
 * Access leads every mode except `'board'`, which is the escape hatch for
 * learners who want the authored teaching sequence back. Under `'access'` the
 * tiers themselves are the only rule, so cards keep course order within a tier.
 */
export function sortBoardCards(
  cards: readonly MapCardFlowNode[],
  sort: BoardSort,
  accessRank: BoardAccessRank = FLAT_ACCESS,
): MapCardFlowNode[] {
  if (sort === 'board' || cards.length <= 1) return [...cards];
  const rankMap = accessRank !== FLAT_ACCESS ? new Map<string, number>() : null;
  const getRank = rankMap
    ? (refId: string) => {
        let r = rankMap.get(refId);
        if (r === undefined) {
          r = accessRank(refId);
          rankMap.set(refId, r);
        }
        return r;
      }
    : null;

  return [...cards].sort((a, b) => {
    if (getRank) {
      const access = getRank(a.data.refId) - getRank(b.data.refId);
      if (access !== 0) return access;
    }
    if (sort === 'access') return 0;
    if (sort === 'difficulty') {
      // Unrated cards sink rather than colliding with Easy.
      const ra = a.data.difficulty ? DIFFICULTY_RANK[a.data.difficulty] : DIFFICULTIES.length;
      const rb = b.data.difficulty ? DIFFICULTY_RANK[b.data.difficulty] : DIFFICULTIES.length;
      if (ra !== rb) return ra - rb;
    }
    return collator.compare(a.data.title, b.data.title);
  });
}

export interface BoardFacetChip {
  key: BoardFacetKey;
  label: string;
}

/** One removable chip per active facet, in the order they appear in the toolbar. */
export function activeBoardChips(facets: BoardFacets, query: string): BoardFacetChip[] {
  const chips: BoardFacetChip[] = [];
  if (facets.status !== 'all') {
    const label = BOARD_STATUS_LABELS.get(facets.status) ?? facets.status;
    chips.push({ key: 'status', label: `Status: ${label}` });
  }
  if (facets.difficulty)
    chips.push({ key: 'difficulty', label: `Difficulty: ${facets.difficulty}` });
  if (facets.saved) chips.push({ key: 'saved', label: 'Saved only' });
  if (facets.tag) chips.push({ key: 'tag', label: `Tag: ${facets.tag}` });
  if (query) chips.push({ key: 'query', label: `Search: ${query}` });
  return chips;
}

function facetLabel(key: BoardFacetKey, facets: BoardFacets): string {
  if (key === 'status') {
    return BOARD_STATUS_LABELS.get(facets.status) ?? facets.status;
  }
  if (key === 'difficulty') return facets.difficulty ?? '';
  if (key === 'saved') return 'Saved only';
  if (key === 'tag') return facets.tag ?? '';
  return 'search';
}

/**
 * Empty-state copy that names the culprit: relax one facet at a time and see
 * which one alone is starving the board, so the learner knows what to undo.
 * Unlike `matchesBoard`, `query` is the trimmed text as typed — it is quoted
 * back at the learner, so it must keep their casing.
 */
export function describeBoardExclusion(
  cards: readonly MapCardFlowNode[],
  facets: BoardFacets,
  query: string,
  marks: BoardMarks = EMPTY_BOARD_MARKS,
): string {
  if (cards.length === 0) return 'This board has no cards yet.';
  const active = activeBoardChips(facets, query).map((chip) => chip.key);
  if (active.length === 0) return 'Nothing matches this filter.';
  const needle = query.toLocaleLowerCase();

  for (const key of active) {
    const relaxed: BoardFacets = {
      ...facets,
      ...(key === 'status' ? { status: 'all' as const } : {}),
      ...(key === 'difficulty' ? { difficulty: null } : {}),
      ...(key === 'saved' ? { saved: false } : {}),
      ...(key === 'tag' ? { tag: null } : {}),
    };
    const relaxedQuery = key === 'query' ? '' : needle;
    const survivors = cards.filter((node) =>
      matchesBoard(node.data, relaxed, relaxedQuery, marks),
    ).length;
    if (survivors > 0) {
      const label = key === 'query' ? `“${query}”` : `“${facetLabel(key, facets)}”`;
      const noun = key === 'query' ? 'search' : `${key} filter`;
      return `Nothing matches. The ${noun} ${label} is excluding every remaining card.`;
    }
  }
  return 'Nothing matches this combination of filters.';
}
