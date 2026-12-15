import { describe, expect, it } from 'vitest';
import type { MapCardData, MapCardFlowNode } from '@/domain/learn/mapTypes';
import {
  EMPTY_FACETS,
  activeBoardChips,
  boardFacetsActive,
  boardHasDifficulty,
  countBoardFacets,
  describeBoardExclusion,
  matchesBoard,
  sortBoardCards,
  type BoardFacets,
  type BoardMarks,
} from './boardFacets';

function card(id: string, overrides: Partial<MapCardData> = {}): MapCardFlowNode {
  return {
    id: `map:item:${id}`,
    type: 'mapCard',
    position: { x: 0, y: 0 },
    data: {
      variant: 'item',
      refId: id,
      title: id,
      status: 'available',
      progress: 0,
      ...overrides,
    },
  };
}

const cards: MapCardFlowNode[] = [
  card('two-sum', { title: 'Two Sum', difficulty: 'Easy', tags: ['array', 'hash-map'] }),
  card('three-sum', {
    title: 'Three Sum',
    difficulty: 'Medium',
    tags: ['array', 'two-pointers'],
    status: 'mastered',
  }),
  card('median', { title: 'Median of Two Arrays', difficulty: 'Hard', tags: ['binary-search'] }),
  card('reverse', { title: 'Reverse String', difficulty: 'Easy', tags: ['two-pointers'] }),
  card('lesson', { title: 'Slices lesson' }),
];

function facets(overrides: Partial<BoardFacets> = {}): BoardFacets {
  return { ...EMPTY_FACETS, ...overrides };
}

function matching(state: BoardFacets, query = '', marks?: BoardMarks): string[] {
  return cards
    .filter((node) => matchesBoard(node.data, state, query, marks))
    .map((node) => node.data.refId);
}

/** The learner saved two-sum + median and tagged two of the cards. */
const marks: BoardMarks = {
  savedIds: new Set(['two-sum', 'median']),
  tagsById: { 'two-sum': ['tricky', 'revisit'], reverse: ['revisit'] },
};

describe('boardFacets', () => {
  it('searches a rebuilt card by its new text, not a cached haystack', () => {
    const before = card('rename', { title: 'Old title', tags: ['heap'] });
    expect(matchesBoard(before.data, EMPTY_FACETS, 'old')).toBe(true);
    expect(matchesBoard(before.data, EMPTY_FACETS, 'heap')).toBe(true);

    const after = card('rename', { title: 'New title' });
    expect(matchesBoard(after.data, EMPTY_FACETS, 'old')).toBe(false);
    expect(matchesBoard(after.data, EMPTY_FACETS, 'new')).toBe(true);
  });

  it('ANDs difficulty, status and query together', () => {
    expect(matching(facets({ difficulty: 'Easy' }))).toEqual(['two-sum', 'reverse']);
    expect(matching(facets({ status: 'mastered' }))).toEqual(['three-sum']);
    expect(matching(facets({ status: 'mastered', difficulty: 'Easy' }))).toEqual([]);
    expect(matching(facets({ difficulty: 'Easy' }), 'reverse')).toEqual(['reverse']);
  });

  it('lets the query reach card tags', () => {
    expect(matching(facets(), 'binary-search')).toEqual(['median']);
  });

  it('filters by saved marks and learner tags, ANDed with the rest', () => {
    expect(matching(facets({ saved: true }), '', marks)).toEqual(['two-sum', 'median']);
    expect(matching(facets({ tag: 'revisit' }), '', marks)).toEqual(['two-sum', 'reverse']);
    expect(matching(facets({ saved: true, tag: 'revisit' }), '', marks)).toEqual(['two-sum']);
    expect(matching(facets({ tag: 'revisit', difficulty: 'Easy' }), '', marks)).toEqual([
      'two-sum',
      'reverse',
    ]);
    // Without marks provided, the saved/tag facets match nothing rather than everything.
    expect(matching(facets({ saved: true }))).toEqual([]);
    expect(boardFacetsActive(facets({ saved: true }), '')).toBe(true);
    expect(boardFacetsActive(facets({ tag: 'revisit' }), '')).toBe(true);
  });

  it('counts saved and tags with the OTHER facets applied', () => {
    const all = countBoardFacets(cards, facets(), '', marks);
    expect(all.saved).toBe(2);
    expect(all.tag).toEqual({ tricky: 1, revisit: 2 });

    // Easy picked: saved narrows to the Easy saves; tag counts follow suit,
    // and both still ignore their own facet.
    const easy = countBoardFacets(cards, facets({ difficulty: 'Easy' }), '', marks);
    expect(easy.saved).toBe(1);
    expect(easy.tag).toEqual({ tricky: 1, revisit: 2 });

    // With a tag picked, status/difficulty counts describe the tagged pool.
    const tagged = countBoardFacets(cards, facets({ tag: 'tricky' }), '', marks);
    expect(tagged.status.all).toBe(1);
    expect(tagged.difficulty).toEqual({ Easy: 1, Medium: 0, Hard: 0 });
    expect(tagged.tag).toEqual({ tricky: 1, revisit: 2 });
  });

  it('treats sort as a view preference, not a filter', () => {
    expect(boardFacetsActive(facets({ sort: 'title' }), '')).toBe(false);
    expect(boardFacetsActive(facets({ difficulty: 'Hard' }), '')).toBe(true);
    expect(boardFacetsActive(facets(), 'two')).toBe(true);
  });

  it('counts each facet with the OTHER facets applied', () => {
    const all = countBoardFacets(cards, facets(), '');
    expect(all.difficulty).toEqual({ Easy: 2, Medium: 1, Hard: 1 });
    expect(all.status.all).toBe(5);
    expect(all.status.mastered).toBe(1);

    // With Easy picked, status counts describe what a status click would yield,
    // while the difficulty counts ignore the difficulty facet itself.
    const easy = countBoardFacets(cards, facets({ difficulty: 'Easy' }), '');
    expect(easy.status.all).toBe(2);
    expect(easy.difficulty).toEqual({ Easy: 2, Medium: 1, Hard: 1 });
  });

  it('detects difficulty-bearing boards', () => {
    expect(boardHasDifficulty(cards)).toBe(true);
    expect(boardHasDifficulty([card('course-a', { variant: 'course' })])).toBe(false);
  });

  it('sorts by difficulty (unrated last) and by title, and keeps board order otherwise', () => {
    expect(sortBoardCards(cards, 'board').map((n) => n.data.refId)).toEqual([
      'two-sum',
      'three-sum',
      'median',
      'reverse',
      'lesson',
    ]);
    expect(sortBoardCards(cards, 'difficulty').map((n) => n.data.refId)).toEqual([
      'reverse',
      'two-sum',
      'three-sum',
      'median',
      'lesson',
    ]);
    expect(sortBoardCards(cards, 'title').map((n) => n.data.title)).toEqual([
      'Median of Two Arrays',
      'Reverse String',
      'Slices lesson',
      'Three Sum',
      'Two Sum',
    ]);
  });

  describe('the access ladder', () => {
    /** median is Pro, three-sum needs an account, the rest are free. */
    const rankOf = (refId: string) => (refId === 'median' ? 2 : refId === 'three-sum' ? 1 : 0);

    it('groups free, then sign-in, then pro, keeping course order inside a tier', () => {
      expect(sortBoardCards(cards, 'access', rankOf).map((n) => n.data.refId)).toEqual([
        'two-sum',
        'reverse',
        'lesson',
        'three-sum',
        'median',
      ]);
    });

    it('leads difficulty and title with access', () => {
      // Median is Hard AND last alphabetically-irrelevant: it sinks because it
      // is Pro, not because of its rating.
      expect(sortBoardCards(cards, 'difficulty', rankOf).map((n) => n.data.refId)).toEqual([
        'reverse',
        'two-sum',
        'lesson',
        'three-sum',
        'median',
      ]);
      expect(sortBoardCards(cards, 'title', rankOf).map((n) => n.data.refId)).toEqual([
        'reverse',
        'lesson',
        'two-sum',
        'three-sum',
        'median',
      ]);
    });

    it('leaves course order alone', () => {
      // The escape hatch for learners who want the authored teaching sequence.
      expect(sortBoardCards(cards, 'board', rankOf).map((n) => n.data.refId)).toEqual([
        'two-sum',
        'three-sum',
        'median',
        'reverse',
        'lesson',
      ]);
    });
  });

  it('builds one removable chip per active facet', () => {
    expect(activeBoardChips(facets({ sort: 'title' }), '')).toEqual([]);
    expect(activeBoardChips(facets({ status: 'mastered', difficulty: 'Hard' }), 'sum')).toEqual([
      { key: 'status', label: 'Status: Mastered' },
      { key: 'difficulty', label: 'Difficulty: Hard' },
      { key: 'query', label: 'Search: sum' },
    ]);
    expect(activeBoardChips(facets({ saved: true, tag: 'revisit' }), '')).toEqual([
      { key: 'saved', label: 'Saved only' },
      { key: 'tag', label: 'Tag: revisit' },
    ]);
  });

  it('labels the status filter with the map-wide status vocabulary', () => {
    expect(activeBoardChips(facets({ status: 'available' }), '')).toEqual([
      { key: 'status', label: 'Status: Available' },
    ]);
    expect(activeBoardChips(facets({ status: 'in-progress' }), '')).toEqual([
      { key: 'status', label: 'Status: In progress' },
    ]);
  });

  it('names the single facet that is starving the board', () => {
    // Relaxing the difficulty still yields nothing (no card is review-due),
    // so the status is named even though difficulty is also active.
    const state = facets({ difficulty: 'Easy', status: 'review-due' });
    expect(matching(state)).toEqual([]);
    expect(describeBoardExclusion(cards, state, '')).toContain('status filter “Review due”');

    // The message quotes the learner's own text, so it keeps their casing even
    // though matching is case-insensitive.
    expect(describeBoardExclusion(cards, facets(), 'Nothing-Here')).toContain(
      'search “Nothing-Here”',
    );
    // No single facet explains it — both are empty on their own.
    expect(describeBoardExclusion(cards, facets({ status: 'review-due' }), 'zzz')).toBe(
      'Nothing matches this combination of filters.',
    );
    expect(describeBoardExclusion([], facets(), '')).toBe('This board has no cards yet.');

    // Saved + a tag that only exists on unsaved cards: relaxing saved alone
    // brings cards back, so saved is named.
    const starved = facets({ saved: true, tag: 'revisit' });
    expect(matching(starved, '', { ...marks, savedIds: new Set(['median']) })).toEqual([]);
    expect(
      describeBoardExclusion(cards, starved, '', { ...marks, savedIds: new Set(['median']) }),
    ).toContain('saved filter');
  });
});
