import { describe, expect, it } from 'vitest';
import {
  DATA_STRUCTURE_MEMORY_HUB_ACCENTS,
  DATA_STRUCTURE_MEMORY_HUB_IDS,
  DATA_STRUCTURE_MEMORY_HUB_SPECS,
  dataStructureMemoryHubSpec,
  isDataStructureMemoryHubId,
} from '@/content/dataStructureMemoryHubSpecs';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  buildDataStructureMemoryCard,
  buildDataStructureMemoryHub,
} from './buildDataStructureMemoryHub';
import {
  DATA_STRUCTURE_MEMORY_CARD_MANIFEST,
  DATA_STRUCTURE_MEMORY_HELD_CARD_IDS,
} from './dataStructureMemoryCardManifest';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';

function catalogProblemIds(courseId: string): string[] {
  return (
    authoringCatalog.courses
      .find((course) => course.id === courseId)
      ?.topics.flatMap((topic) => topic.items)
      .filter((item) => item.kind === 'problem')
      .map((item) => item.id) ?? []
  );
}

function cardFor(hubId: (typeof DATA_STRUCTURE_MEMORY_HUB_IDS)[number], cardId: string) {
  return buildDataStructureMemoryHub(
    dataStructureMemoryHubSpec(hubId),
    authoringCatalog,
    problemMemoryCardFor,
  ).cards.find(({ id }) => id === cardId);
}

describe('data structure memory hub catalog', () => {
  it('publishes every standalone route and resolves ids safely', () => {
    expect(DATA_STRUCTURE_MEMORY_HUB_IDS).toHaveLength(11);
    expect(isDataStructureMemoryHubId('memory-hub-strings')).toBe(true);
    expect(isDataStructureMemoryHubId('memory-hub-design')).toBe(true);
    expect(isDataStructureMemoryHubId('memory-hub-arrays')).toBe(false);
    expect(dataStructureMemoryHubSpec('memory-hub-graphs').cardCount).toBe(33);
    expect(dataStructureMemoryHubSpec('memory-hub-design').cardCount).toBe(24);
  });

  it('explicitly maps every current catalog card without missing or stale ids', () => {
    const catalogIds = DATA_STRUCTURE_MEMORY_HUB_SPECS.flatMap((spec) =>
      catalogProblemIds(spec.courseId),
    );
    const held = catalogIds.filter((id) => DATA_STRUCTURE_MEMORY_HELD_CARD_IDS.includes(id));
    const expected = catalogIds
      .filter((id) => !DATA_STRUCTURE_MEMORY_HELD_CARD_IDS.includes(id))
      .sort();
    const manifested = Object.keys(DATA_STRUCTURE_MEMORY_CARD_MANIFEST).sort();

    expect(catalogIds).toHaveLength(219);
    expect(held.sort()).toEqual([...DATA_STRUCTURE_MEMORY_HELD_CARD_IDS].sort());
    expect(held).toEqual([]);
    expect(expected).toHaveLength(219);
    expect(new Set(expected).size).toBe(expected.length);
    expect(manifested).toEqual(expected);

    for (const spec of DATA_STRUCTURE_MEMORY_HUB_SPECS) {
      for (const cardId of catalogProblemIds(spec.courseId).filter((id) => !held.includes(id))) {
        const entry = DATA_STRUCTURE_MEMORY_CARD_MANIFEST[cardId];
        expect(entry?.hubId).toBe(spec.id);
        expect(spec.families.some((family) => family.id === entry?.familyId)).toBe(true);
      }
    }
  });

  it.each(DATA_STRUCTURE_MEMORY_HUB_SPECS)(
    'builds the exact $id deck with complete card-specific memory indicators',
    (spec) => {
      const hub = buildDataStructureMemoryHub(spec, authoringCatalog, problemMemoryCardFor);
      expect(hub.cards).toHaveLength(spec.cardCount);
      expect(hub.families).toBe(spec.families);

      for (const card of hub.cards) {
        const manifest = DATA_STRUCTURE_MEMORY_CARD_MANIFEST[card.id];
        expect(manifest?.hubId).toBe(spec.id);
        expect(card.familyId).toBe(manifest?.familyId);
        expect(card.title).not.toMatch(/-\s*$/);
        expect(card.recognitionCue).not.toBe(`${card.title}.`);
        expect(card.recognitionCue).not.toMatch(
          /walk the network node by node|see .+ pattern|use the animation/i,
        );
        expect(card.recognitionCue.length).toBeGreaterThan(24);
        expect(card.invariant.length).toBeGreaterThan(30);
        expect(card.invariant).not.toMatch(/see .+ pattern|use the animation/i);
        expect(card.moves).toHaveLength(3);
        expect(card.moves.every(Boolean)).toBe(true);
        expect(card.moves.join(' ')).not.toMatch(/\*\*|`/);
        expect(card.moves.join(' ')).not.toMatch(
          /\b(?:a|an|and|from|of|or|the|to|with|rand|dest p)[.]$/i,
        );
        expect(spec.families.some((family) => family.id === card.familyId)).toBe(true);
        expect(card.anchor.length).toBeGreaterThan(12);
        expect(card.edgeChecks.length).toBeGreaterThanOrEqual(2);
        expect(card.edgeChecks.length).toBeLessThanOrEqual(3);
        expect(card.edgeChecks.every(Boolean)).toBe(true);
        expect(card.pitfall).not.toMatch(/^Pitfall watch:/i);
        expect(card.pitfall).not.toMatch(/see .+ pattern|use the animation/i);
        expect(card.pitfall.length).toBeGreaterThan(24);
        expect(card.complexity).toMatch(/O\(/);
        expect(card.visualToken).toMatch(/^[a-z0-9-]+:[a-z0-9-]+$/);
        expect(card.visualLabel.length).toBeGreaterThan(12);
      }
      expect(new Set(hub.cards.map((card) => card.recognitionCue)).size).toBe(hub.cards.length);
      expect(new Set(hub.cards.map((card) => card.invariant)).size).toBe(hub.cards.length);
      expect(new Set(hub.cards.map((card) => card.edgeChecks.join('|'))).size).toBe(
        hub.cards.length,
      );
      expect(new Set(hub.cards.map((card) => card.visualToken)).size).toBeGreaterThanOrEqual(
        hub.families.length,
      );
      for (const family of hub.families) {
        expect(DATA_STRUCTURE_MEMORY_HUB_ACCENTS).toContain(family.accent);
      }
    },
  );

  it('uses the reviewed card text verbatim wherever a reviewed card exists', () => {
    let reviewedCount = 0;
    for (const spec of DATA_STRUCTURE_MEMORY_HUB_SPECS) {
      for (const card of buildDataStructureMemoryHub(spec, authoringCatalog, problemMemoryCardFor)
        .cards) {
        const reviewed = problemMemoryCardFor(card.id);
        if (!reviewed) continue;
        reviewedCount += 1;
        const period = (text: string) =>
          /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
        expect(card.reviewed).toBe(true);
        expect(card.recognitionCue).toBe(period(reviewed.recognitionCue));
        expect(card.invariant).toBe(period(reviewed.invariant));
        expect(card.moves).toEqual(reviewed.moves.map(period));
        expect(card.pitfall).toBe(period(reviewed.pitfall));
        expect(card.complexity).toBe(reviewed.complexity);
        expect(card.edgeChecks).toEqual(reviewed.edgeChecks.slice(0, 3).map(period));
        expect(card.anchor).toBe(period(reviewed.anchor));
        if (reviewed.story) expect(card.story).toBe(period(reviewed.story));
      }
    }
    expect(reviewedCount).toBeGreaterThan(0);
  });

  it('keeps each card in the family its mechanism belongs to', () => {
    expect(
      cardFor('memory-hub-strings', 'prep-strings-longest-palindromic-substring')?.familyId,
    ).toBe('string-mirror-hall');
    const design = buildDataStructureMemoryHub(
      dataStructureMemoryHubSpec('memory-hub-design'),
      authoringCatalog,
      problemMemoryCardFor,
    );
    expect(design.cards).toHaveLength(24);
    expect(design.families).toHaveLength(7);
    expect(
      design.cards.find(({ id }) => id === 'prep-design-design-parking-system')?.familyId,
    ).toBe('design-contract-studio');
    expect(design.cards.find(({ id }) => id === 'lru-cache-core')?.familyId).toBe(
      'design-index-engine',
    );
    expect(design.cards.find(({ id }) => id === 'prep-design-tiny-url')?.familyId).toBe(
      'design-service-gateway',
    );
    expect(
      cardFor('memory-hub-hash-maps', 'prep-hash-maps-find-x-to-make-array-sum-to-k')?.familyId,
    ).toBe('hash-ranking-dock');
    expect(cardFor('memory-hub-linked-lists', 'prep-linked-lists-add-two-numbers')?.familyId).toBe(
      'list-pointer-workbench',
    );
    const database = buildDataStructureMemoryHub(
      dataStructureMemoryHubSpec('memory-hub-database'),
      authoringCatalog,
      problemMemoryCardFor,
    );
    expect(database.cards).toHaveLength(11);
    expect(database.cards.every((card) => card.reviewed)).toBe(true);
    const sqlFamily = (id: string) => database.cards.find((card) => card.id === id)?.familyId;
    expect(sqlFamily('prep-database-latest-order-per-customer')).toBe('database-ranking-floor');
    expect(sqlFamily('prep-database-customers-without-orders')).toBe('database-join-desk');
    expect(sqlFamily('prep-database-customer-order-counts')).toBe('database-join-desk');
    expect(sqlFamily('prep-database-duplicate-active-emails')).toBe('database-group-ledger');
    expect(sqlFamily('prep-database-managers-with-two-reports')).toBe('database-self-join-ladder');
    expect(sqlFamily('prep-database-reporting-hierarchy-depth')).toBe('database-self-join-ladder');
    expect(cardFor('memory-hub-trees', 'trie')?.familyId).toBe('tree-traversal-trails');
    expect(cardFor('memory-hub-trees', 'prep-trees-binary-tree-maximum-path-sum')?.familyId).toBe(
      'tree-shape-clinic',
    );
    expect(cardFor('memory-hub-tries', 'prep-tries-longest-repeated-substring')?.familyId).toBe(
      'trie-suffix-observatory',
    );
    // Rehomed by technique (prepReferenceRehoming.ts): the reviewed card moves with the problem.
    for (const id of [
      'prep-design-find-median-from-data-stream',
      'prep-design-meeting-rooms-iii',
      'prep-design-sequentially-ordinal-rank-tracker',
      'prep-design-stock-price-fluctuation',
    ]) {
      expect(cardFor('memory-hub-heaps', id), id).toMatchObject({
        familyId: 'heap-priority-dock',
        reviewed: true,
      });
      expect(
        design.cards.some((card) => card.id === id),
        id,
      ).toBe(false);
    }
    for (const id of [
      'prep-strings-sum-of-prefix-scores-of-strings',
      'prep-design-dictionary-and-spell',
    ]) {
      expect(cardFor('memory-hub-tries', id), id).toMatchObject({
        familyId: 'trie-prefix-gate',
        reviewed: true,
      });
    }
    expect(
      cardFor('memory-hub-matrices', 'prep-matrices-min-distance-of-meeting-point')?.familyId,
    ).toBe('matrix-search-staircase');
    expect(
      cardFor('memory-hub-matrices', 'prep-matrices-longest-line-of-consecutive-one-in-matrix')
        ?.familyId,
    ).toBe('matrix-path-greenhouse');
    expect(cardFor('memory-hub-graphs', 'imp-16-detonate-the-maximum-bombs')?.familyId).toBe(
      'graph-traversal-terminal',
    );
  });

  it('never falls back to stack-only or generic tree guidance on the cards that used to get it', () => {
    const rain = cardFor('memory-hub-stacks-queues', 'prep-stacks-queues-trapping-rain-water');
    expect(rain?.complexity).toBe('O(n) time · O(1) space');
    expect(rain?.pitfall).not.toContain('pop/push');
    expect(cardFor('memory-hub-heaps', 'heap-operations')?.pitfall).not.toContain('null children');
    const path = cardFor('memory-hub-trees', 'prep-trees-binary-tree-maximum-path-sum');
    expect(path?.moves[1]).not.toContain('(the');
  });

  it('still builds a template card for a problem nobody reviewed', () => {
    const spec = dataStructureMemoryHubSpec('memory-hub-strings');
    const catalog = {
      ...authoringCatalog,
      getCourse: (id: string) =>
        id === spec.courseId
          ? {
              id,
              title: 'Strings',
              topics: [
                {
                  id: 'fixture',
                  items: [
                    {
                      id: 'fixture-unreviewed-string-problem',
                      kind: 'problem',
                      title: 'Unreviewed fixture',
                      tags: ['string'],
                      learningObjectives: [],
                    },
                  ],
                },
              ],
            }
          : undefined,
    } as unknown as Parameters<typeof buildDataStructureMemoryHub>[1];
    const hub = buildDataStructureMemoryHub(spec, catalog, problemMemoryCardFor);
    expect(hub.cards).toEqual([]);
    const card = buildDataStructureMemoryCard(
      spec,
      catalog.getCourse(spec.courseId)!.topics[0]!.items[0]!,
      undefined,
    );
    expect(card?.reviewed).toBeUndefined();
    expect(card?.moves).toHaveLength(3);
    expect(card?.story).toMatch(/Place Unreviewed fixture at this stop\.$/);
  });
});
