import { describe, expect, it } from 'vitest';
import { LEGACY_ITEM_ALIASES, problemContentIdForItem } from './catalog';
import {
  buildCatalogWithMath,
  catalogItemAliasEntries,
  legacyDraftMoves,
} from '@/plugins/authoringCatalog.testSupport';
import { categoryIdForItem } from './browse';
import { canonicalItemId, legacyItemIdsFor } from '@/lib/content/itemAliases';

const learnerCatalog = buildCatalogWithMath();

describe('legacyItemIdsFor', () => {
  it('inverts every alias onto its curated id', () => {
    for (const [legacyId, curatedId] of Object.entries(LEGACY_ITEM_ALIASES)) {
      expect(legacyItemIdsFor(curatedId)).toContain(legacyId);
    }
    expect(legacyItemIdsFor('not-a-curated-twin')).toEqual([]);
  });
});

describe('LEGACY_ITEM_ALIASES', () => {
  it.each(catalogItemAliasEntries)(
    'resolves legacy id %s to curated item %s',
    (legacyId, curatedId) => {
      const item = learnerCatalog.getItem(legacyId);
      expect(item).toBeDefined();
      expect(item?.id).toBe(curatedId);
    },
  );

  it.each(legacyDraftMoves)('resolves saved draft key $from to $to', ({ from, to }) => {
    expect(canonicalItemId(from)).toBe(to);
    expect(learnerCatalog.getItem(from)).toBeUndefined();
  });

  it('problemContentIdForItem recovers imported problem ids when pluginId is missing', () => {
    expect(problemContentIdForItem({ id: 'dijkstra' })).toBe(
      'imp-6-find-shortest-path-with-dijkstra-s',
    );
    expect(
      problemContentIdForItem({
        id: 'dijkstra',
        pluginId: 'imp-6-find-shortest-path-with-dijkstra-s',
      }),
    ).toBe('imp-6-find-shortest-path-with-dijkstra-s');
    expect(problemContentIdForItem({ id: 'two-sum', pluginId: 'two-sum' })).toBe('two-sum');
  });

  it('uses the same canonical plugin identity with or without API plugin fields', () => {
    for (const [, itemId] of catalogItemAliasEntries) {
      const item = learnerCatalog.getItem(itemId)!;
      if (item.kind !== 'problem') continue;
      expect(item.pluginId, itemId).toBeTruthy();
      expect(problemContentIdForItem({ id: itemId }), itemId).toBe(item.pluginId);
      expect(problemContentIdForItem({ id: itemId, pluginId: item.pluginId! }), itemId).toBe(
        item.pluginId,
      );
    }
  });

  it('legacy ids are no longer present as real items', () => {
    for (const legacyId of Object.keys(LEGACY_ITEM_ALIASES)) {
      expect(learnerCatalog.items.some((i) => i.id === legacyId)).toBe(false);
    }
  });
});

describe('legacy alias resolution is consistent across catalog APIs', () => {
  it('breadcrumb resolves legacy ids to the curated course/topic/item', () => {
    for (const [legacyId, curatedId] of catalogItemAliasEntries) {
      const legacy = learnerCatalog.breadcrumb(legacyId);
      const curated = learnerCatalog.breadcrumb(curatedId);
      expect(legacy.item?.id).toBe(curated.item?.id);
      expect(legacy.topic?.id).toBe(curated.topic?.id);
      expect(legacy.course?.id).toBe(curated.course?.id);
    }
  });

  it('adjacent resolves legacy ids to the same pager position as the curated id', () => {
    for (const [legacyId, curatedId] of catalogItemAliasEntries) {
      const curated = learnerCatalog.adjacent(curatedId);
      // adjacent() is only meaningful for drillable problems (has a position).
      if (curated.index === undefined) continue;
      const legacy = learnerCatalog.adjacent(legacyId);
      expect(legacy.index).toBe(curated.index);
      expect(legacy.total).toBe(curated.total);
      expect(legacy.prev?.id).toBe(curated.prev?.id);
      expect(legacy.next?.id).toBe(curated.next?.id);
    }
  });

  it('categoryIdForItem resolves legacy ids to the curated item category', () => {
    for (const [legacyId, curatedId] of catalogItemAliasEntries) {
      expect(categoryIdForItem(legacyId, learnerCatalog)).toBe(
        categoryIdForItem(curatedId, learnerCatalog),
      );
    }
  });
});
