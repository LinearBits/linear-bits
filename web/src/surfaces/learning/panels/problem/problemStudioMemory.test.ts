import { describe, expect, it } from 'vitest';
import { getItemsForCategory } from '@/content/browse';
import { DATA_STRUCTURE_MEMORY_HUB_SPECS } from '@/content/dataStructureMemoryHubSpecs';
import { briefFor } from '@/content/problemBriefs';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';
import { authoringCatalog, learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  buildDataStructureMemoryHub,
  type DataStructureMemoryHubCard,
} from '@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub';
import { DATA_STRUCTURE_MEMORY_HELD_CARD_IDS } from '@/surfaces/learning/learn/memory-scenes/dataStructureMemoryCardManifest';
import { ARRAY_MEMORY_PROBLEM_IDS, ARRAY_MEMORY_PROBLEMS } from '@/content/memorizeArrayData';
import {
  DP_MEMORY_STUDIO_ITEM_IDS,
  DP_MEMORY_UNMAPPED_PROBLEM_IDS,
  DP_REFERENCE_MEMORY_PROBLEMS,
} from '@/lib/memory/memorizeDpData';
import { ALGORITHM_MEMORY_FAMILIES } from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import { buildProblemMemoryWidgets } from './aside-widgets/ProblemMemoryWidgets';
import {
  enrichProblemBriefWithMemory,
  loadProblemStudioMemory,
  type ProblemStudioMemory,
} from './problemStudioMemory';

type HubRecord = {
  source: 'array' | 'dp' | 'data-structure' | 'algorithm';
  studioItemId: string;
};

const CATALOG_ITEMS = authoringCatalog.courses.flatMap((course) =>
  course.topics.flatMap((topic) => topic.items),
);

function studioItem(id: string) {
  const matches = CATALOG_ITEMS.filter((item) => item.id === id || item.pluginId === id);
  expect(matches, id).toHaveLength(1);
  return matches[0]!;
}

function dataStructureRecords(): HubRecord[] {
  return DATA_STRUCTURE_MEMORY_HUB_SPECS.flatMap((spec) =>
    buildDataStructureMemoryHub(spec, authoringCatalog, problemMemoryCardFor).cards.map(
      (card: DataStructureMemoryHubCard) => ({
        source: 'data-structure' as const,
        studioItemId: card.id,
      }),
    ),
  );
}

function algorithmRecords(): HubRecord[] {
  return ALGORITHM_MEMORY_FAMILIES.flatMap((family) =>
    getItemsForCategory(family.id, authoringCatalog).map((item) => ({
      source: 'algorithm' as const,
      studioItemId: item.id,
    })),
  );
}

const RECORDS: HubRecord[] = [
  ...ARRAY_MEMORY_PROBLEMS.map((problem) => ({
    source: 'array' as const,
    studioItemId: problem.id,
  })),
  ...Object.values(DP_MEMORY_STUDIO_ITEM_IDS).map((studioItemId) => ({
    source: 'dp' as const,
    studioItemId,
  })),
  ...DP_REFERENCE_MEMORY_PROBLEMS.map((problem) => ({
    source: 'dp' as const,
    studioItemId: problem.id,
  })),
  ...dataStructureRecords(),
  ...algorithmRecords(),
];

function expectCompleteMemory(memory: ProblemStudioMemory, id: string) {
  expect(memory.recognitionCue.trim().length, `${id}: cue`).toBeGreaterThan(10);
  expect(memory.invariant.trim().length, `${id}: invariant`).toBeGreaterThan(10);
  expect(memory.moves, `${id}: moves`).toHaveLength(3);
  expect(
    memory.moves.every((move) => move.trim().length > 8),
    `${id}: move text`,
  ).toBe(true);
  expect(memory.anchor.trim().length, `${id}: anchor`).toBeGreaterThan(8);
  expect(memory.story.trim().length, `${id}: story`).toBeGreaterThan(10);
  expect(memory.edgeChecks.length, `${id}: checks`).toBeGreaterThanOrEqual(1);
  expect(memory.pitfall.trim().length, `${id}: pitfall`).toBeGreaterThan(10);
}

describe('Problem Studio Memory Hub coverage', () => {
  it('covers authored catalog memories and keeps unillustrated SQL and DP gaps explicit', async () => {
    expect(ARRAY_MEMORY_PROBLEM_IDS).toHaveLength(29);
    expect(Object.keys(DP_MEMORY_STUDIO_ITEM_IDS)).toHaveLength(11);
    expect(DP_REFERENCE_MEMORY_PROBLEMS).toHaveLength(19);
    expect(DP_MEMORY_UNMAPPED_PROBLEM_IDS).toEqual([
      'house-robber',
      'partition-equal-subset-sum',
      'count-palindromic-substrings',
      'burst-balloons',
      'stock-with-cooldown',
    ]);
    expect(RECORDS.filter(({ source }) => source === 'algorithm')).toHaveLength(154);
    expect(RECORDS.filter(({ source }) => source === 'data-structure')).toHaveLength(219);
    expect(RECORDS).toHaveLength(432);

    const uniqueItems = new Map(
      RECORDS.map((record) => {
        const item = studioItem(record.studioItemId);
        return [item.id, item];
      }),
    );
    // Published problems: a retired twin opens its primary's memory.
    const catalogProblemIds = learnerCatalog.items
      .filter((item) => item.kind === 'problem')
      .map(({ id }) => id);
    const unillustratedSqlIds = catalogProblemIds.filter((id) =>
      DATA_STRUCTURE_MEMORY_HELD_CARD_IDS.includes(id),
    );
    expect(unillustratedSqlIds).toEqual([]);
    expect(catalogProblemIds.filter((id) => !uniqueItems.has(id))).toEqual(unillustratedSqlIds);
    // Two retired math twins left the Math family listing with their merge (migration 375).
    expect(uniqueItems.size).toBe(389);

    for (const item of uniqueItems.values()) {
      const memory = await loadProblemStudioMemory(item);
      expect(memory, item.id).toBeDefined();
      expectCompleteMemory(memory!, item.id);

      const brief = enrichProblemBriefWithMemory(briefFor(item), memory);
      expect(brief.statements[0], item.id).toBe(memory!.recognitionCue);
      expect(brief.recipe, item.id).toBe(memory!.moves.join('; '));
      expect(brief.pitfall, item.id).toBe(memory!.pitfall);
      const kinds = brief.points.map((point) => point.kind);
      expect(kinds, item.id).toEqual(
        expect.arrayContaining(['description', 'notes', 'recipe', 'pitfall', 'applications']),
      );
      expect(kinds.at(-2), item.id).toBe('pitfall');
      expect(kinds.at(-1), item.id).toBe('applications');
      expect(brief.points.at(-1)?.text, item.id).toMatch(/^[^.!?]+[.!?]$/);
      expect(buildProblemMemoryWidgets(item, memory), item.id).toHaveLength(1);
    }

    for (const id of DATA_STRUCTURE_MEMORY_HELD_CARD_IDS) {
      const item = studioItem(id);
      const memory = await loadProblemStudioMemory(item);
      expect(memory, id).toBeUndefined();
      expect(enrichProblemBriefWithMemory(briefFor(item), memory), id).toEqual(briefFor(item));
    }
  }, 60_000);

  it('puts a one-line Applications point under Watch Out', async () => {
    const sortingIds = [
      'three-sum-core',
      'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
      'prep-sorting-max-chunks-to-make-sorted-ii',
      'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
      'prep-sorting-sort-integers-by-the-power-value',
      'prep-sorting-the-number-of-weak-characters-in-the-game',
      'prep-sorting-top-k-frequent-elements',
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-sort',
    ];

    for (const id of sortingIds) {
      const item = studioItem(id);
      const memory = await loadProblemStudioMemory(item);
      expect(memory?.applications, id).toMatch(/^[^.!?]+[.!?]$/);
      const kinds = enrichProblemBriefWithMemory(briefFor(item), memory).points.map(
        (point) => point.kind,
      );
      expect(kinds.at(-2), id).toBe('pitfall');
      expect(kinds.at(-1), id).toBe('applications');
      expect(enrichProblemBriefWithMemory(briefFor(item), memory).points.at(-1)?.text, id).toBe(
        memory?.applications,
      );
    }

    const twoSum = studioItem('prep-arrays-two-sum');
    const twoSumMemory = await loadProblemStudioMemory(twoSum);
    const twoSumKinds = enrichProblemBriefWithMemory(briefFor(twoSum), twoSumMemory).points.map(
      (point) => point.kind,
    );
    expect(twoSumKinds.at(-2)).toBe('pitfall');
    expect(twoSumKinds.at(-1)).toBe('applications');
  });

  it('keeps authored bounds chips when memory rewrites the brief', async () => {
    const item = studioItem('prep-arrays-find-intersection-of-two-sorted');
    const memory = await loadProblemStudioMemory(item);
    expect(memory).toBeDefined();
    const brief = enrichProblemBriefWithMemory(briefFor(item), memory);
    expect(brief.constraints).toEqual([
      '1 ≤ n, m ≤ 10⁴',
      'both arrays sorted ↑',
      '−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹',
    ]);
    expect(brief.points.map((point) => point.kind)).toEqual([
      'description',
      'constraints',
      'notes',
      'recipe',
      'pitfall',
      'applications',
    ]);
    expect(brief.points[1]?.items).toEqual(brief.constraints);
  });

  it('uses authored sources before generated overlapping families', async () => {
    expect((await loadProblemStudioMemory(studioItem('longest-substring')))?.visual.kind).toBe(
      'array',
    );
    expect(
      (await loadProblemStudioMemory(studioItem('prep-strings-word-break')))?.visual.kind,
    ).toBe('dp');
    expect(
      (await loadProblemStudioMemory(studioItem('imp-4-floyd-city-of-blinding-lights')))?.visual
        .kind,
    ).toBe('data-structure');
    expect((await loadProblemStudioMemory(studioItem('binary-search')))?.visual.kind).toBe(
      'algorithm',
    );
  });

  it('resolves a scene once and serves the next open from the query layer', async () => {
    const item = studioItem(RECORDS[0]!.studioItemId);
    const first = await loadProblemStudioMemory(item);

    expect(first).toBeDefined();
    expect(await loadProblemStudioMemory(item)).toBe(first);
  });
});
