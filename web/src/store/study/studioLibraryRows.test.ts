import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { buildCatalog } from '@/content/catalog';
import { companyAskedRank } from '@/content/companyFrequency';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import type { Item } from '@/content/types';

const runtime = createTestRuntime();

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);
import { libraryCompanyIds } from './libraryPreview';
import {
  EMPTY_GALLERY_FACETS,
  matchesGalleryItem,
  type GalleryFacetMarks,
} from './studioGalleryFacets';
import {
  effectiveLibraryKind,
  filterLibraryItems,
  libraryCountLabel,
  libraryFacetCounts,
  libraryPageWindow,
  libraryProgressSummary,
  listLibraryItems,
  paginateLibraryItems,
  recommendedLibraryOrder,
  sortLibraryItems,
} from './studioLibraryRows';
import { pickLibraryItem } from './pickLibraryItem';

const emptyMarks: GalleryFacetMarks = {
  attemptedIds: new Set(),
  solvedIds: new Set(),
  savedIds: new Set(),
};

function installLibraryTaxonomy() {
  setLiveTaxonomy(
    {
      tracks: [
        {
          id: 'data-structures',
          title: 'Data Structures',
          summary: 'Structures',
          icon: 'Layers',
          categoryIds: ['arrays', 'strings'],
        },
        {
          id: 'golang-tiny',
          title: 'Go (Micro)',
          summary: 'Go lessons',
          icon: 'Braces',
          categoryIds: ['go-values-types'],
        },
      ],
      categories: [
        {
          id: 'arrays',
          title: 'Arrays',
          sources: [{ courseId: 'arrays', topicIds: ['searching'] }],
        },
        {
          id: 'strings',
          title: 'Strings',
          sources: [{ courseId: 'strings', topicIds: ['palindromes'] }],
        },
        {
          id: 'go-values-types',
          title: 'Values & Types',
          itemMode: 'curriculum',
          sources: [{ courseId: 'golang-tiny', topicIds: ['go-values-types'] }],
        },
      ],
    },
    runtime,
  );
}

function makeLibraryCatalog() {
  return buildCatalog([
    {
      id: 'arrays',
      title: 'Arrays',
      topics: [
        {
          id: 'searching',
          title: 'Searching',
          items: [
            {
              id: 'two-sum-sorted',
              kind: 'problem',
              pluginId: 'two-sum-sorted',
              title: 'Two sum II',
              difficulty: 'Medium',
              tags: ['array'],
            },
            {
              id: 'container-with-water',
              kind: 'problem',
              pluginId: 'container-with-water',
              title: 'Container with water',
              difficulty: 'Hard',
              tags: ['array'],
            },
          ],
        },
      ],
    },
    {
      id: 'strings',
      title: 'Strings',
      topics: [
        {
          id: 'palindromes',
          title: 'Palindromes',
          items: [
            {
              id: 'two-sum-sorted',
              kind: 'problem',
              pluginId: 'two-sum-sorted',
              title: 'Two sum II',
              difficulty: 'Medium',
              tags: ['array'],
            },
            {
              id: 'valid-palindrome',
              kind: 'problem',
              pluginId: 'valid-palindrome',
              title: 'Valid palindrome',
              difficulty: 'Easy',
              tags: ['string'],
              summary: 'Skip non-letters',
            },
          ],
        },
      ],
    },
    {
      id: 'golang-tiny',
      title: 'Micro Coding',
      topics: [
        {
          id: 'go-values-types',
          title: 'Values & Types',
          items: [{ id: 'go-zero-values', kind: 'reading', title: 'Zero values' }],
        },
      ],
    },
  ]);
}

afterEach(() => {
  setLiveTaxonomy(null, runtime);
});

describe('listLibraryItems', () => {
  it('flattens browse items and collapses canonical twins', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const ids = items.map((item) => item.id);
    expect(ids).toContain('two-sum-sorted');
    expect(ids).toContain('valid-palindrome');
    expect(ids).toContain('go-zero-values');
    expect(ids.filter((id) => id.includes('two-sum')).length).toBe(1);
  });
});

describe('filterLibraryItems', () => {
  it('ANDs search, course, difficulty, and status', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const { items: filtered } = filterLibraryItems(items, {
      catalog,
      runtime,
      query: 'sum',
      trackId: 'data-structures',
      facets: { ...EMPTY_GALLERY_FACETS, difficulty: 'Medium' },
      marks: emptyMarks,
    });
    expect(filtered.map((item) => item.id)).toEqual(['two-sum-sorted']);
  });

  it('falls back to every kind when a course has no problems', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const { items: filtered, effectiveKind } = filterLibraryItems(items, {
      catalog,
      runtime,
      trackId: 'golang-tiny',
      facets: EMPTY_GALLERY_FACETS,
      marks: emptyMarks,
    });
    expect(effectiveKind).toBe('all');
    expect(filtered.map((item) => item.id)).toEqual(['go-zero-values']);
  });

  it('offers the Type switch from the course scope, not the search', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const result = filterLibraryItems(items, {
      catalog,
      runtime,
      query: 'palindrome',
      facets: EMPTY_GALLERY_FACETS,
      marks: emptyMarks,
    });
    expect(result.scoped.every((item) => item.kind === 'problem')).toBe(true);
    const counts = libraryFacetCounts(
      result.scoped,
      emptyMarks,
      result.effectiveKind,
      EMPTY_GALLERY_FACETS,
      result.inScope,
    );
    // The search found problems only; the switch still offers the lessons in scope.
    expect(counts.kind.reading).toBe(0);
    expect(counts.kindInScope.reading).toBeGreaterThan(0);
  });

  it('keeps rows whose learner tags match the search', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const { items: filtered } = filterLibraryItems(items, {
      catalog,
      runtime,
      query: 'revisit',
      taggedIds: new Set(['valid-palindrome']),
      facets: EMPTY_GALLERY_FACETS,
      marks: emptyMarks,
    });
    expect(filtered.map((item) => item.id)).toEqual(['valid-palindrome']);
    const untagged = filterLibraryItems(items, {
      catalog,
      runtime,
      query: 'revisit',
      facets: EMPTY_GALLERY_FACETS,
      marks: emptyMarks,
    });
    expect(untagged.items).toEqual([]);
  });

  it('keeps Todo rows out of Solved', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime);
    const { items: filtered } = filterLibraryItems(items, {
      catalog,
      runtime,
      facets: { ...EMPTY_GALLERY_FACETS, status: 'solved' },
      marks: { ...emptyMarks, solvedIds: new Set(['valid-palindrome']) },
    });
    expect(filtered.map((item) => item.id)).toEqual(['valid-palindrome']);
  });
});

describe('effectiveLibraryKind', () => {
  it('stays on Problem when any problem is in scope', () => {
    expect(
      effectiveLibraryKind([{ kind: 'reading' } as never, { kind: 'problem' } as never], 'problem'),
    ).toBe('problem');
  });
});

describe('sortLibraryItems', () => {
  it('orders title and difficulty on request', () => {
    installLibraryTaxonomy();
    const catalog = makeLibraryCatalog();
    const items = listLibraryItems(catalog, runtime).filter((item) => item.kind === 'problem');
    expect(sortLibraryItems(items, catalog, 'title').map((item) => item.title)).toEqual([
      'Container with water',
      'Two sum II',
      'Valid palindrome',
    ]);
    expect(sortLibraryItems(items, catalog, 'difficulty', 'desc')[0]?.difficulty).toBe('Hard');
  });
});

function makeFamilyCatalog() {
  const problem = (id: string, title: string) => ({
    id,
    kind: 'problem' as const,
    pluginId: id,
    title,
    difficulty: 'Medium' as const,
    accessTier: 'free' as const,
    tags: ['array'],
  });
  return buildCatalog([
    {
      id: 'arrays',
      title: 'Arrays',
      topics: [
        {
          id: 'arrays-basics',
          title: 'Basics',
          items: [
            problem('prep-arrays-reverse-array', 'Reverse array'),
            problem('lonely-problem', 'Lonely'),
            problem('prep-arrays-two-sum', 'Two sum'),
            problem('prep-arrays-move-all-zeros-to-end', 'Move zeros'),
          ],
        },
      ],
    },
    {
      id: 'sorting',
      title: 'Sorting',
      topics: [
        {
          id: 'sorting-basics',
          title: 'Basics',
          items: [problem('prep-sorting-3sum', '3Sum'), problem('two-sum-sorted', 'Two sum II')],
        },
      ],
    },
  ]);
}

describe('recommendedLibraryOrder', () => {
  const ids = (items: readonly Item[]) => items.map((item) => item.id);

  it('lists pins first, then the rest of their families, then everything else', () => {
    const catalog = makeFamilyCatalog();
    const order = ids(
      recommendedLibraryOrder(catalog.items, catalog, ['prep-arrays-two-sum', 'missing-id']),
    );
    expect(order.slice(0, 3)).toEqual([
      'prep-arrays-two-sum',
      'two-sum-sorted',
      'prep-sorting-3sum',
    ]);
    expect(order).toHaveLength(catalog.items.length);
    expect(new Set(order).size).toBe(order.length);
  });

  it('keeps pins in operator order ahead of family order', () => {
    const catalog = makeFamilyCatalog();
    const order = ids(
      recommendedLibraryOrder(catalog.items, catalog, ['prep-sorting-3sum', 'prep-arrays-two-sum']),
    );
    expect(order.slice(0, 3)).toEqual([
      'prep-sorting-3sum',
      'prep-arrays-two-sum',
      'two-sum-sorted',
    ]);
  });

  it('pulls each family together across chapters without pins', () => {
    const catalog = makeFamilyCatalog();
    const order = ids(recommendedLibraryOrder(catalog.items, catalog));
    const at = (id: string) => order.indexOf(id);
    expect(at('two-sum-sorted')).toBe(at('prep-arrays-two-sum') + 1);
    expect(at('prep-sorting-3sum')).toBe(at('prep-arrays-two-sum') + 2);
    expect(at('prep-arrays-move-all-zeros-to-end')).toBe(at('prep-arrays-reverse-array') + 1);
  });

  it('keeps all Free problems on top before any Pro family members or Pro pins', () => {
    const problem = (id: string, title: string, accessTier: 'free' | 'pro' = 'free') => ({
      id,
      kind: 'problem' as const,
      pluginId: id,
      title,
      difficulty: 'Medium' as const,
      tags: ['array'],
      accessTier,
    });
    const catalog = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          {
            id: 'prefix',
            title: 'Prefix',
            items: [
              // Pro member in prefix-sum family (index 0)
              problem('prep-arrays-self-exclude-product', 'Product except self', 'pro'),
              // Free member in prefix-sum family (index 1)
              problem('prep-prefix-sum-subarray-sum-equals-k', 'Subarray sum equals k'),
              // Pro member in prefix-sum family (index 2)
              problem('prep-prefix-sum-continuous-subarray-sum', 'Continuous subarray sum', 'pro'),
              // Later Free problem in another chapter/family
              problem('binary-search', 'Binary search'),
              // Pro member in binary-search family
              problem('binary-search-recursive', 'Binary search recursive', 'pro'),
            ],
          },
        ],
      },
    ]);
    const order = ids(recommendedLibraryOrder(catalog.items, catalog, ['binary-search-recursive']));
    expect(order).toEqual([
      'prep-prefix-sum-subarray-sum-equals-k',
      'binary-search',
      'binary-search-recursive',
      'prep-arrays-self-exclude-product',
      'prep-prefix-sum-continuous-subarray-sum',
    ]);
  });

  it('is the default sort, reversible, and leaves path order to its own key', () => {
    const catalog = makeFamilyCatalog();
    const context = { pinnedIds: ['prep-arrays-two-sum'] };
    const recommended = ids(sortLibraryItems(catalog.items, catalog, 'default', 'asc', context));
    expect(recommended[0]).toBe('prep-arrays-two-sum');
    expect(ids(sortLibraryItems(catalog.items, catalog, 'default', 'desc', context))).toEqual(
      [...recommended].reverse(),
    );
    expect(ids(sortLibraryItems(catalog.items, catalog, 'path'))).toEqual(ids(catalog.items));
  });
});

describe('paginateLibraryItems', () => {
  it('clamps the page and slices a window', () => {
    const rows = Array.from({ length: 51 }, (_, index) => index);
    expect(paginateLibraryItems(rows, 0).items).toHaveLength(50);
    expect(paginateLibraryItems(rows, 1).start).toBe(50);
    expect(paginateLibraryItems(rows, 1).items).toEqual([50]);
    expect(paginateLibraryItems(rows, 9).page).toBe(1);
    expect(paginateLibraryItems([], 3)).toMatchObject({ page: 0, pageCount: 1, items: [] });
  });
});

describe('libraryFacetCounts', () => {
  it('tallies status, difficulty, and kind from the scoped list', () => {
    installLibraryTaxonomy();
    const items = listLibraryItems(makeLibraryCatalog(), runtime);
    const counts = libraryFacetCounts(items, {
      ...emptyMarks,
      solvedIds: new Set(['valid-palindrome']),
      savedIds: new Set(['two-sum-sorted']),
    });
    expect(counts.total).toBe(items.length);
    expect(counts.status.solved).toBe(1);
    expect(counts.saved).toBe(1);
    expect(counts.kind.problem).toBeGreaterThan(0);
    expect(counts.difficulty.Easy).toBeGreaterThan(0);
  });
});

describe('libraryFacetCounts with a kind filter', () => {
  it('splits status into To do, Attempted and Solved with no overlap', () => {
    const problem = (id: string) =>
      ({ id, kind: 'problem', title: id, tags: [] }) as unknown as Item;
    const items = [problem('todo'), problem('attempted'), problem('solved')];
    const counts = libraryFacetCounts(
      items,
      {
        ...emptyMarks,
        attemptedIds: new Set(['attempted']),
        solvedIds: new Set(['solved']),
      },
      'problem',
    );
    expect(counts.status).toEqual({ todo: 1, attempted: 1, solved: 1 });
  });

  it('counts status and saved only for the kind the table shows, kind chips for all', () => {
    installLibraryTaxonomy();
    const items = listLibraryItems(makeLibraryCatalog(), runtime);
    const problems = items.filter((item) => item.kind === 'problem');
    const other = items.find((item) => item.kind !== 'problem');
    expect(other).toBeDefined();
    const marks = { ...emptyMarks, savedIds: new Set([other!.id, problems[0]!.id]) };
    const all = libraryFacetCounts(items, marks);
    const onlyProblems = libraryFacetCounts(items, marks, 'problem');
    expect(onlyProblems.kind).toEqual(all.kind);
    expect(onlyProblems.total).toBe(problems.length);
    expect(onlyProblems.status.todo).toBe(problems.length);
    expect(onlyProblems.saved).toBe(1);
    expect(all.saved).toBe(2);
  });
});

describe('libraryFacetCounts with other chips active', () => {
  it('counts each chip with every OTHER active chip applied, as clicking it filters', () => {
    const problem = (id: string, difficulty: Item['difficulty']) =>
      ({ id, kind: 'problem', title: id, difficulty, tags: [] }) as unknown as Item;
    const problems = [
      problem('a', 'Easy'),
      problem('b', 'Easy'),
      problem('c', 'Easy'),
      problem('d', 'Medium'),
    ];
    const marks = { ...emptyMarks, solvedIds: new Set(['a', 'd']) };
    const facets = { ...EMPTY_GALLERY_FACETS, status: 'solved' as const };

    const counts = libraryFacetCounts(problems, marks, 'problem', facets);
    const clicked = problems.filter((item) =>
      matchesGalleryItem(item, { ...facets, difficulty: 'Easy' }, marks),
    );
    // With Solved on, the Easy chip used to promise 3 and clicking it showed 1.
    expect(counts.difficulty.Easy).toBe(clicked.length);
    expect(counts.difficulty.Easy).toBe(1);
    // The status group ignores the status chip itself, so switching stays honest.
    expect(counts.status).toEqual({ todo: 2, attempted: 0, solved: 2 });
  });
});

describe('library page chrome helpers', () => {
  it('labels the visible range and a numbered window', () => {
    expect(libraryCountLabel(0, 50, 381)).toBe('1–50 of 381');
    expect(libraryCountLabel(0, 0, 0)).toBe('0 of 0');
    expect(libraryPageWindow(0, 8)).toEqual([0, 1, 2]);
    expect(libraryPageWindow(4, 8)).toEqual([2, 3, 4, 5, 6]);
  });
});

function problemRows() {
  installLibraryTaxonomy();
  const catalog = makeLibraryCatalog();
  return { catalog, items: listLibraryItems(catalog, runtime) };
}

function progress(completed: number, total = 5) {
  return { completed, total, stars: completed * 2, maxStars: total * 3 };
}

describe('sortLibraryItems with host context', () => {
  it('orders by status rank, then title, and flips with the direction', () => {
    const { catalog, items } = problemRows();
    const rank: Record<string, number> = { 'valid-palindrome': 2, 'two-sum-sorted': 1 };
    const context = { statusRank: (item: Item) => rank[item.id] ?? 0 };
    const titles = (dir: 'asc' | 'desc') =>
      sortLibraryItems(items, catalog, 'status', dir, context).map((item) => item.id);
    expect(titles('asc')).toEqual([
      'container-with-water',
      'go-zero-values',
      'two-sum-sorted',
      'valid-palindrome',
    ]);
    expect(titles('desc').slice(0, 2)).toEqual(['valid-palindrome', 'two-sum-sorted']);
  });

  it('sinks rows without a value below the rest in both directions', () => {
    const { catalog, items } = problemRows();
    const shares: Record<string, number | null> = {
      'two-sum-sorted': 0.4,
      'container-with-water': 1,
      'valid-palindrome': 0,
    };
    const context = { gameShare: (item: Item) => shares[item.id] ?? null };
    const asc = sortLibraryItems(items, catalog, 'game', 'asc', context).map((item) => item.id);
    const desc = sortLibraryItems(items, catalog, 'game', 'desc', context).map((item) => item.id);
    expect(asc).toEqual([
      'valid-palindrome',
      'two-sum-sorted',
      'container-with-water',
      'go-zero-values',
    ]);
    expect(desc).toEqual([
      'container-with-water',
      'two-sum-sorted',
      'valid-palindrome',
      'go-zero-values',
    ]);
    // A lesson has no difficulty: last either way.
    expect(sortLibraryItems(items, catalog, 'difficulty', 'desc').at(-1)?.id).toBe(
      'go-zero-values',
    );
    expect(sortLibraryItems(items, catalog, 'difficulty', 'asc').at(-1)?.id).toBe('go-zero-values');
  });

  it('orders by topic title', () => {
    const { catalog, items } = problemRows();
    const topics: Record<string, string> = {
      'two-sum-sorted': 'Arrays',
      'container-with-water': 'Arrays',
      'valid-palindrome': 'Strings',
      'go-zero-values': 'Values & Types',
    };
    const sorted = sortLibraryItems(items, catalog, 'topic', 'desc', {
      topicTitle: (item) => topics[item.id] ?? null,
    });
    expect(sorted.map((item) => item.id)).toEqual([
      'go-zero-values',
      'valid-palindrome',
      'container-with-water',
      'two-sum-sorted',
    ]);
  });
});

describe('game and company facet counts', () => {
  it('tallies game stages and companies with evidence', () => {
    const { items } = problemRows();
    const counts = libraryFacetCounts(items, {
      ...emptyMarks,
      gameStages: new Map([
        ['two-sum-sorted', 'playing'],
        ['container-with-water', 'unplayed'],
        ['valid-palindrome', 'unplayed'],
      ]),
    });
    expect(counts.game).toEqual({ unplayed: 2, playing: 1, cleared: 0 });
    const google = counts.companies.find((company) => company.id === 'google');
    expect(google).toEqual({
      id: 'google',
      name: 'Google',
      count: items.filter((item) => libraryCompanyIds(item).includes('google')).length,
    });
    expect(google?.count).toBeGreaterThan(0);
    expect(counts.companies.some((company) => company.count === 0)).toBe(false);
    const sortedCounts = counts.companies.map((company) => company.count);
    expect(sortedCounts).toEqual([...sortedCounts].sort((left, right) => right - left));
  });
});

describe('libraryProgressSummary', () => {
  it('rolls up solved rows by difficulty and game levels cleared', () => {
    const { items } = problemRows();
    const problems = items.filter((item) => item.kind === 'problem');
    const summary = libraryProgressSummary(
      problems,
      {
        ...emptyMarks,
        solvedIds: new Set(['valid-palindrome']),
        attemptedIds: new Set(['two-sum-sorted']),
      },
      (item) =>
        item.id === 'two-sum-sorted'
          ? progress(5)
          : item.id === 'valid-palindrome'
            ? progress(2)
            : null,
    );
    expect(summary).toEqual({
      total: 3,
      solved: 1,
      attempted: 1,
      difficulty: {
        Easy: { total: 1, solved: 1 },
        Medium: { total: 1, solved: 0 },
        Hard: { total: 1, solved: 0 },
      },
      games: { total: 2, cleared: 1, levelsCleared: 7, levelsTotal: 10 },
    });
  });
});

describe('pickLibraryItem', () => {
  const roll = (value: number) => () => value;

  it('prefers an unsolved problem the viewer can practice', () => {
    const { items } = problemRows();
    const solved = new Set(['two-sum-sorted']);
    const blocked = new Set(['container-with-water']);
    const marks = {
      isSolved: (item: Item) => solved.has(item.id),
      isBlocked: (item: Item) => blocked.has(item.id),
    };
    for (const value of [0, 0.5, 0.999]) {
      expect(pickLibraryItem(items, marks, roll(value))?.id).toBe('valid-palindrome');
    }
  });

  it('steps down to unsolved lessons, then anything open, then anything', () => {
    const { items } = problemRows();
    const problems = new Set(['two-sum-sorted', 'container-with-water', 'valid-palindrome']);
    // Every problem solved: the unsolved lesson is next.
    expect(pickLibraryItem(items, { isSolved: (item) => problems.has(item.id) }, roll(0))?.id).toBe(
      'go-zero-values',
    );
    // Everything solved, one row blocked: an open row, never the blocked one.
    const picks = [0, 0.4, 0.7, 0.999].map(
      (value) =>
        pickLibraryItem(
          items,
          { isSolved: () => true, isBlocked: (item) => item.id === 'two-sum-sorted' },
          roll(value),
        )?.id,
    );
    expect(picks).not.toContain('two-sum-sorted');
    // Everything solved and blocked: still a pick.
    expect(
      pickLibraryItem(items, { isSolved: () => true, isBlocked: () => true }, roll(0.999))?.id,
    ).toBe(items.at(-1)?.id);
  });

  it('returns null for an empty list', () => {
    expect(pickLibraryItem([], { isSolved: () => false })).toBeNull();
  });
});

describe('most asked order', () => {
  it('uses the exact Pro scores when they are loaded and sinks unreported rows', () => {
    const catalog = buildCatalog([]);
    const item = (id: string) => ({ id, title: id, kind: 'problem' }) as Item;
    const items = [item('unreported'), item('two-sum-sorted')];
    const order = (context = {}) =>
      sortLibraryItems(items, catalog, 'asked', 'asc', context).map((row) => row.id);
    expect(order()).toEqual(['two-sum-sorted', 'unreported']);

    const score = (value: number) => ({
      available: true,
      maxCompanies: 14,
      aliases: {},
      items: {
        'two-sum-sorted': {
          companyCount: 1,
          score: value,
          tier: 'low' as const,
          reportCount: 0,
          recency: 'classic' as const,
          reports: [],
        },
      },
    });
    expect(companyAskedRank('two-sum-sorted', undefined)).toBe(601);
    expect(companyAskedRank('two-sum-sorted', score(80))).toBe(8001);
    expect(companyAskedRank('two-sum-sorted', { ...score(80), available: false })).toBe(601);
  });
});
