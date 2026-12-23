import { afterEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { buildCatalog, LEGACY_ITEM_ALIASES } from './catalog';
import { NO_FREE_SET, setCatalogFreeSet } from './catalogLock';
import { getLiveCategories, setLiveTaxonomy } from './taxonomyLive';
import {
  authoringCatalog as catalog,
  learnerCatalog,
} from '@/plugins/authoringCatalog.testSupport';
import { RETIRED_TWIN_ALIASES } from '@/lib/content/itemAliases';
import { getLiveCatalog, resetLiveCatalogForTests, setLiveCatalog } from './catalogStore';
import {
  getBrowseItemsForCategory,
  getItemsForCategory,
  getAllCategories,
  browseBreadcrumbForItem,
  catalogTrailForItem,
  catalogSegmentsForItem,
  categoryIdForItem,
  searchBrowse,
} from './browse';

describe('content/browse', () => {
  it('getItemsForCategory dedupes and drills only plugin-backed problems', () => {
    const items = getItemsForCategory('arrays', catalog);
    expect(items.length).toBeGreaterThan(0);
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(items.every((i) => i.pluginId)).toBe(true);
  });

  describe('access ordering', () => {
    /** Four problems in one topic, deliberately not in title order. */
    const tieredCatalog = () =>
      buildCatalog([
        {
          id: 'backtracking',
          title: 'Backtracking',
          topics: [
            {
              id: 'enumeration',
              title: 'Enumeration',
              items: [
                { id: 'zeta', kind: 'problem', title: 'Zeta', pluginId: 'zeta' },
                { id: 'alpha', kind: 'problem', title: 'Alpha', pluginId: 'alpha' },
                { id: 'mike', kind: 'problem', title: 'Mike', pluginId: 'mike' },
                { id: 'bravo', kind: 'problem', title: 'Bravo', pluginId: 'bravo' },
              ],
            },
          ],
        },
      ]);

    // All published problems are public, irrespective of their old free-set rank.
    const tiered = {
      enabled: true,
      itemIds: ['zeta', 'alpha', 'mike'],
      guestTasteCount: 2,
      keepStarterProblems: false,
    };

    const runtime = createTestRuntime();
    afterEach(() => setCatalogFreeSet(NO_FREE_SET, runtime));

    it('sorts public problems alphabetically', () => {
      setCatalogFreeSet(tiered, runtime);
      const built = tieredCatalog();
      expect(
        getBrowseItemsForCategory('backtracking', built, runtime).map((item) => item.title),
      ).toEqual(['Alpha', 'Bravo', 'Mike', 'Zeta']);
      expect(getItemsForCategory('backtracking', built, runtime).map((item) => item.id)).toEqual([
        'alpha',
        'bravo',
        'mike',
        'zeta',
      ]);
    });

    it('keeps public ordering when an operator republishes the old free-set policy', () => {
      const built = tieredCatalog();
      setCatalogFreeSet(tiered, runtime);
      expect(getItemsForCategory('backtracking', built, runtime).map((item) => item.id)).toEqual([
        'alpha',
        'bravo',
        'mike',
        'zeta',
      ]);

      setCatalogFreeSet({ ...tiered, itemIds: ['bravo'], guestTasteCount: 1 }, runtime);
      expect(getItemsForCategory('backtracking', built, runtime).map((item) => item.id)).toEqual([
        'alpha',
        'bravo',
        'mike',
        'zeta',
      ]);
    });

    it('rebuilds the category index after the free-set generation changes', () => {
      const warmedCatalog = tieredCatalog();
      const changedCatalog = tieredCatalog();
      expect(categoryIdForItem('alpha', warmedCatalog, runtime)).toBe('backtracking');

      setCatalogFreeSet(tiered, runtime);
      expect(categoryIdForItem('alpha', changedCatalog, runtime)).toBe('backtracking');
    });

    it('leaves a curriculum category in authored order', () => {
      // Lesson sequences teach in the order they are written.
      setCatalogFreeSet(tiered, runtime);
      const lessons = buildCatalog([
        {
          id: 'golang-tiny',
          title: 'Micro Coding',
          topics: [
            {
              id: 'go-values-types',
              title: 'Values & Types',
              items: [
                { id: 'go-values-types-zero-values', kind: 'reading', title: 'Zero values' },
                { id: 'go-values-types-declarations', kind: 'reading', title: 'Declarations' },
              ],
            },
          ],
        },
      ]);
      expect(
        getBrowseItemsForCategory('go-values-types', lessons, runtime).map((item) => item.id),
      ).toEqual(['go-values-types-zero-values', 'go-values-types-declarations']);
    });
  });

  it('topic problem lists include prep/reference drills (not just required core)', () => {
    const items = getItemsForCategory('arrays', catalog);
    const required = items.filter(
      (item) => item.requiredForCompletion && item.curriculumRole !== 'reference',
    );
    expect(items.length).toBeGreaterThan(required.length);
    expect(items.some((item) => item.curriculumRole === 'reference')).toBe(true);
  });

  it('returns empty list for unknown category', () => {
    expect(getItemsForCategory('not-a-category', catalog)).toEqual([]);
  });

  describe('queried through AppRuntime live catalog', () => {
    const runtime = createTestRuntime();
    afterEach(() => resetLiveCatalogForTests(runtime));

    it('refreshes cached results when the runtime catalog swaps', () => {
      resetLiveCatalogForTests(runtime);
      expect(
        getBrowseItemsForCategory('go-values-types', getLiveCatalog(runtime), runtime),
      ).toEqual([]);

      setLiveCatalog(
        buildCatalog([
          {
            id: 'golang-tiny',
            title: 'Micro Coding',
            topics: [
              {
                id: 'go-values-types',
                title: 'Values & Types',
                items: [
                  { id: 'go-values-types-zero-values', kind: 'reading', title: 'Zero values' },
                ],
              },
            ],
          },
        ]),
        'api',
        runtime,
      );

      expect(
        getBrowseItemsForCategory('go-values-types', getLiveCatalog(runtime), runtime).map(
          (item) => item.id,
        ),
      ).toEqual(['go-values-types-zero-values']);
    });
  });

  it('resolves curriculum items only for categories that explicitly opt in', () => {
    const lessonCatalog = buildCatalog([
      {
        id: 'golang-tiny',
        title: 'Micro Coding',
        topics: [
          {
            id: 'go-values-types',
            title: 'Values & Types',
            items: [
              {
                id: 'go-values-types-zero-values',
                kind: 'reading',
                title: 'Zero values',
              },
              {
                id: 'go-values-types-declarations',
                kind: 'reading',
                title: 'Declarations',
              },
            ],
          },
        ],
      },
    ]);

    expect(
      getBrowseItemsForCategory('go-values-types', lessonCatalog).map((item) => item.id),
    ).toEqual(['go-values-types-zero-values', 'go-values-types-declarations']);
    expect(getItemsForCategory('go-values-types', lessonCatalog)).toEqual([]);
    expect(getBrowseItemsForCategory('arrays', catalog).every((item) => item.pluginId)).toBe(true);
  });

  it('drops cached category lists when the live taxonomy re-sources a category', () => {
    const runtime = createTestRuntime();
    const lessonCatalog = buildCatalog([
      {
        id: 'late-course',
        title: 'Late',
        topics: [
          {
            id: 'late-topic',
            title: 'Late',
            items: [{ id: 'late-problem', kind: 'problem', title: 'Late', pluginId: 'late' }],
          },
        ],
      },
    ]);
    try {
      expect(getItemsForCategory('late-cat', lessonCatalog, runtime)).toEqual([]);
      setLiveTaxonomy(
        {
          tracks: [],
          categories: [{ id: 'late-cat', title: 'Late', sources: [{ courseId: 'late-course' }] }],
        },
        runtime,
      );
      expect(
        getItemsForCategory('late-cat', lessonCatalog, runtime).map((item) => item.id),
      ).toEqual(['late-problem']);
      expect(categoryIdForItem('late-problem', lessonCatalog, runtime)).toBe('late-cat');
    } finally {
      setLiveTaxonomy(null, runtime);
    }
  });

  it('collapses a legacy-aliased twin the backend published beside its curated item', () => {
    // Drifted content: `imp-26-subsets` shipped as its own item in the reference
    // topic while `subsets` — the item it aliases — still sits in `enumeration`.
    // Legacy twin first, so passing cannot depend on source order.
    const driftedCatalog = buildCatalog([
      {
        id: 'backtracking',
        title: 'Backtracking',
        topics: [
          {
            id: 'backtracking-reference',
            title: 'Reference problems',
            items: [
              {
                id: 'imp-26-subsets',
                kind: 'problem',
                title: 'Subsets',
                pluginId: 'imp-26-subsets',
              },
            ],
          },
          {
            id: 'enumeration',
            title: 'Enumeration',
            items: [
              { id: 'subsets', kind: 'problem', title: 'Subsets', pluginId: 'imp-26-subsets' },
              { id: 'n-queens', kind: 'problem', title: 'N-Queens', pluginId: 'n-queens' },
            ],
          },
        ],
      },
    ]);

    const ids = getItemsForCategory('backtracking', driftedCatalog).map((item) => item.id);
    // Sorted, because the listing order is the access ladder — what this test
    // pins is that the twin collapsed onto one row, not where that row landed.
    expect([...ids].sort()).toEqual(['n-queens', 'subsets']);
    expect(getBrowseItemsForCategory('backtracking', driftedCatalog).map((i) => i.id)).toEqual(ids);
    // The legacy id still resolves to the category the surviving row lives in.
    expect(categoryIdForItem('imp-26-subsets', driftedCatalog)).toBe('backtracking');
  });

  it('keeps every legacy alias out of its category listing', () => {
    // The learner catalog: the authoring corpus still carries retired twins.
    for (const [legacyId, curatedId] of Object.entries(LEGACY_ITEM_ALIASES)) {
      const categoryId = categoryIdForItem(curatedId, learnerCatalog);
      if (!categoryId) continue;
      const ids = getBrowseItemsForCategory(categoryId, learnerCatalog).map((item) => item.id);
      expect(ids, legacyId).not.toContain(legacyId);
    }
    const listed = new Set(
      getLiveCategories().flatMap((category) =>
        getBrowseItemsForCategory(category.id, learnerCatalog).map((item) => item.id),
      ),
    );
    expect(Object.keys(RETIRED_TWIN_ALIASES).filter((id) => listed.has(id))).toEqual([]);
    expect(searchBrowse('rain water', learnerCatalog).items.map((item) => item.id)).not.toContain(
      'prep-arrays-trap-rain-water',
    );
  });

  it('browseBreadcrumbForItem resolves track and category', () => {
    const sample = getItemsForCategory('arrays', catalog)[0];
    expect(sample).toBeDefined();
    const crumb = browseBreadcrumbForItem(sample!.id, catalog);
    expect(crumb.item?.id).toBe(sample!.id);
    expect(crumb.category?.id).toBe('arrays');
    expect(crumb.track).toBeDefined();
  });

  it('uses the owning course for a published quiz or lesson outside problem browsing', () => {
    const itemId = 'dp-overlapping-subproblems';
    expect(categoryIdForItem(itemId, catalog)).toBeUndefined();
    const crumb = browseBreadcrumbForItem(itemId, catalog);
    expect(crumb.category?.id).toBe('dynamic-programming');
    expect(crumb.track?.id).toBe('algorithms');
  });

  it('catalogTrailForItem builds Track › Category › Topic for a DP lesson', () => {
    // Readings are not plugin-indexed in browse, so trail resolves via course id.
    expect(catalogTrailForItem('dp-overlapping-subproblems', catalog)).toEqual([
      'Algorithms',
      'Dynamic Programming',
      '1-D tables',
    ]);
    const segments = catalogSegmentsForItem('dp-overlapping-subproblems', catalog);
    expect(segments.map((segment) => segment.kind)).toEqual(['track', 'category', 'topic']);
    expect(segments[0]).toMatchObject({ label: 'Algorithms', kind: 'track' });
    expect(segments[0]?.trackId).toBeTruthy();
    expect(segments[1]).toMatchObject({
      label: 'Dynamic Programming',
      kind: 'category',
    });
  });

  it('access sort never drops a category row', () => {
    // Courses and topics hide themselves when this list is empty. Ranking must
    // reorder, not filter — a throw or a lost row is a missing chapter.
    const idsFor = () =>
      Object.fromEntries(
        getAllCategories().map((category) => [
          category.id,
          getBrowseItemsForCategory(category.id, catalog)
            .map((item) => item.id)
            .sort(),
        ]),
      );

    setCatalogFreeSet(NO_FREE_SET);
    const withoutPolicy = idsFor();
    setCatalogFreeSet({
      enabled: true,
      itemIds: ['two-sum-sorted', 'valid-palindrome-core'],
      guestTasteCount: 1,
    });
    const withPolicy = idsFor();

    const populated = Object.values(withoutPolicy).filter((ids) => ids.length > 0);
    expect(populated.length).toBeGreaterThan(10);
    expect(withPolicy).toEqual(withoutPolicy);
    setCatalogFreeSet(NO_FREE_SET);
  });

  it('categoryIdForItem is stable for indexed items', () => {
    const sample = getItemsForCategory('strings', catalog)[0];
    expect(sample).toBeDefined();
    expect(categoryIdForItem(sample!.id, catalog)).toBe('strings');
  });

  it('searchBrowse itemLimit keeps the ranked top items and the full category order', () => {
    for (const query of ['sort', 'tree', 'two', 'graph path', 'a', 'zzzz-no-match']) {
      const full = searchBrowse(query, catalog);
      for (const itemLimit of [0, 1, 6, 10, full.items.length + 5]) {
        const limited = searchBrowse(query, catalog, { itemLimit });
        expect(limited.items, `${query}:${itemLimit}`).toEqual(full.items.slice(0, itemLimit));
        expect(limited.categories, `${query}:${itemLimit}`).toEqual(full.categories);
      }
    }
  });
});
