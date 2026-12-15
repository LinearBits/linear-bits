import { describe, expect, it } from 'vitest';
import { getItemsForCategory } from '@/content/browse';
import { ALG_IDS } from '@/content/taxonomy.data';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  ALGORITHM_MEMORY_FAMILIES,
  algorithmMemoryDistrictFor,
  algorithmMemoryDistrictMatchFor,
  algorithmMemoryFamilyFor,
} from './memoryHubRegistry';
import { MEMORY_HUB_ALGORITHM_IDS, type AlgorithmMemoryFamilyId } from './memoryHubTypes';

describe('algorithm memory hub registry', () => {
  it('registers exactly the ten remaining Algorithms-track families', () => {
    const remainingAlgorithmIds = ALG_IDS.filter((id) => id !== 'dynamic-programming');

    expect(MEMORY_HUB_ALGORITHM_IDS).toEqual(remainingAlgorithmIds);
    expect(ALGORITHM_MEMORY_FAMILIES.map(({ id }) => id)).toEqual(MEMORY_HUB_ALGORITHM_IDS);
    expect(new Set(ALGORITHM_MEMORY_FAMILIES.map(({ title }) => title)).size).toBe(10);
    expect(new Set(ALGORITHM_MEMORY_FAMILIES.map(({ theme }) => theme.name)).size).toBe(10);
    expect(new Set(ALGORITHM_MEMORY_FAMILIES.map(({ ritual }) => ritual.rhythm)).size).toBe(10);
    expect(algorithmMemoryFamilyFor('dynamic-programming')).toBeUndefined();
  });

  it('gives every family a complete, classifiable memory world', () => {
    for (const family of ALGORITHM_MEMORY_FAMILIES) {
      expect(family.summary.length).toBeGreaterThan(20);
      expect(family.theme.premise.length).toBeGreaterThan(20);
      expect(family.ritual.steps).toHaveLength(4);
      expect(family.districts.length).toBeGreaterThanOrEqual(4);
      expect(new Set(family.districts.map(({ id }) => id)).size).toBe(family.districts.length);
      expect(
        family.districts.filter((district) => 'fallback' in district && district.fallback === true),
      ).toHaveLength(1);

      for (const district of family.districts) {
        expect(district.classifier.titleIncludes.length).toBeGreaterThan(0);
        expect(district.classifier.tags.length).toBeGreaterThan(0);
        expect(district.mnemonic.length).toBeGreaterThan(0);
      }
    }
  });

  it.each([
    ['backtracking', 'All Permutations', 'permutation-carousel'],
    ['graphs', 'Network Delay Time', 'weighted-railway'],
    ['binary-search', 'Find Peak Element', 'rotated-ridge'],
    ['greedy', 'Gas Station', 'reach-relay'],
    ['sliding-window', 'Minimum Window Substring', 'frequency-aquarium'],
    ['sorting', 'Heap Sort', 'distribution-silo'],
    ['intervals', 'Merge Intervals', 'overlap-tailor'],
    ['prefix-sum', 'Subarray Sum Equals K', 'target-ledger'],
    ['math', 'Pow(x, n)', 'exponent-observatory'],
    ['streams-io', 'File Line Iterator', 'buffer-lock'],
  ] satisfies ReadonlyArray<readonly [AlgorithmMemoryFamilyId, string, string]>)(
    'classifies %s cards by title',
    (familyId, title, expectedDistrict) => {
      const family = algorithmMemoryFamilyFor(familyId);
      if (!family) throw new Error(`Missing family ${familyId}`);
      expect(algorithmMemoryDistrictFor({ title, tags: [] }, family).id).toBe(expectedDistrict);
    },
  );

  it.each([
    ['backtracking', 'subsets', 'combination-cabinet'],
    ['graphs', 'topological-sort', 'dependency-tower'],
    ['binary-search', 'answer-space', 'answer-foundry'],
    ['greedy', 'scheduling', 'deadline-dock'],
    ['sliding-window', 'monotonic-queue', 'monotonic-elevator'],
    ['sorting', 'deduplication', 'order-lens'],
    ['intervals', 'sweep-line', 'sweep-lighthouse'],
    ['prefix-sum', 'range-query', 'range-vault'],
    ['math', 'number-theory', 'divisor-temple'],
    ['streams-io', 'reservoir-sampling', 'sampler-buoy'],
  ] satisfies ReadonlyArray<readonly [AlgorithmMemoryFamilyId, string, string]>)(
    'classifies %s cards by tag',
    (familyId, tag, expectedDistrict) => {
      const family = algorithmMemoryFamilyFor(familyId);
      if (!family) throw new Error(`Missing family ${familyId}`);
      expect(
        algorithmMemoryDistrictFor({ title: 'Unclassified title', tags: [tag] }, family).id,
      ).toBe(expectedDistrict);
    },
  );

  it('uses each family’s explicit fallback for unknown catalog titles', () => {
    for (const family of ALGORITHM_MEMORY_FAMILIES) {
      const fallback = family.districts.find(
        (district) => 'fallback' in district && district.fallback === true,
      );
      expect(
        algorithmMemoryDistrictFor({ title: 'A brand new problem', tags: [] }, family).id,
      ).toBe(fallback?.id);
    }
  });

  it('positively matches every authoring catalog card instead of silently falling back', () => {
    let matched = 0;
    for (const family of ALGORITHM_MEMORY_FAMILIES) {
      for (const item of getItemsForCategory(family.id, authoringCatalog)) {
        expect(algorithmMemoryDistrictMatchFor(item, family).matched, item.title).toBe(true);
        matched += 1;
      }
    }
    // Three retired twins fold into their primaries' listings (migration 375);
    // Find Repeated Substrings of Size K joins Sliding Window (migration 374).
    expect(matched).toBe(154);
  });

  it.each([
    ['graphs', 'Critical Connections in a Network', 'connectivity-bridge'],
    ['graphs', 'Detect Cycle', 'dependency-tower'],
    ['graphs', 'Detonate the Maximum Bombs', 'traversal-harbor'],
    ['graphs', 'Find Degree of Vertex', 'connectivity-bridge'],
    ['graphs', 'Graph Traversal', 'traversal-harbor'],
    ['graphs', 'Has Path from Source to Destination', 'traversal-harbor'],
    ['graphs', 'Maximal Network Rank', 'connectivity-bridge'],
    ['graphs', 'Maximum Score of a Node Sequence', 'connectivity-bridge'],
    ['graphs', 'Merging Communities', 'connectivity-bridge'],
    ['graphs', 'Number of Good Paths', 'connectivity-bridge'],
    ['graphs', 'Print All Paths from Source to Destination', 'traversal-harbor'],
    ['graphs', 'Remove Invalid Parentheses', 'traversal-harbor'],
    ['graphs', 'Robot Room Cleaner', 'traversal-harbor'],
    ['graphs', 'Shortest Distance from All Buildings', 'traversal-harbor'],
    ['graphs', 'Similar String Groups', 'connectivity-bridge'],
    ['graphs', 'Subset Component', 'connectivity-bridge'],
    ['graphs', 'Swim in Rising Water', 'weighted-railway'],
    ['graphs', 'The Earliest Moment When Everyone Become Friends', 'connectivity-bridge'],
    ['graphs', 'Word Ladder', 'traversal-harbor'],
    ['binary-search', 'Kth Largest Element in an Array', 'numeric-observatory'],
    ['binary-search', 'Squares of a Sorted Array', 'numeric-observatory'],
    ['streams-io', 'Add Spaces Around Parentheses in a String', 'buffer-lock'],
    ['streams-io', 'Check palindrome in stream', 'buffer-lock'],
    ['streams-io', 'Clean directories recursively', 'buffer-lock'],
    ['streams-io', 'Count words in file', 'buffer-lock'],
    ['streams-io', 'Find files size larger than 5M', 'buffer-lock'],
    ['streams-io', 'Find Kth largest in stream', 'merge-confluence'],
    ['streams-io', 'Find median in stream', 'merge-confluence'],
    ['streams-io', 'Reverse content of file in place', 'buffer-lock'],
    ['prefix-sum', 'Path Sum to K', 'target-ledger'],
    ['prefix-sum', 'Random Pick With Weight', 'range-vault'],
  ] satisfies ReadonlyArray<readonly [AlgorithmMemoryFamilyId, string, string]>)(
    'maps the formerly unmatched %s card %s to %s',
    (familyId, title, expectedDistrict) => {
      const family = algorithmMemoryFamilyFor(familyId);
      if (!family) throw new Error(`Missing family ${familyId}`);
      const match = algorithmMemoryDistrictMatchFor({ title, tags: [] }, family);
      expect(match).toEqual({
        district: expect.objectContaining({ id: expectedDistrict }),
        matched: true,
      });
    },
  );
});
