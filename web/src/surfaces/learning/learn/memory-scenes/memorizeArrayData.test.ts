import { describe, expect, it } from 'vitest';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILY_IDS,
  ARRAY_MEMORY_PROBLEMS,
  ARRAY_MEMORY_PROBLEMS_BY_ID,
  ARRAY_MEMORY_PROBLEM_IDS,
  getArrayMemoryProblem,
  getArrayMemoryProblemsByFamily,
  isArrayMemoryProblemId,
} from '@/content/memorizeArrayData';

const EXPECTED_FAMILY_COUNTS = [3, 6, 3, 4, 2, 3, 2, 6];

describe('Memorize Array content registry', () => {
  it('contains the exact 29 unique current catalog problems', () => {
    expect(ARRAY_MEMORY_PROBLEM_IDS).toHaveLength(29);
    expect(new Set(ARRAY_MEMORY_PROBLEM_IDS)).toHaveLength(29);
    expect(ARRAY_MEMORY_PROBLEMS.map((problem) => problem.id)).toEqual(ARRAY_MEMORY_PROBLEM_IDS);

    for (const id of ARRAY_MEMORY_PROBLEM_IDS) {
      const item = authoringCatalog.getItem(id);
      expect(item, `${id} should resolve in the catalog`).toBeDefined();
      expect(item?.kind).toBe('problem');
    }
  });

  it('covers all eight ordered families with the intended counts', () => {
    expect(ARRAY_MEMORY_FAMILIES).toHaveLength(8);
    expect(ARRAY_MEMORY_FAMILIES.map((family) => family.id)).toEqual(ARRAY_MEMORY_FAMILY_IDS);
    expect(
      ARRAY_MEMORY_FAMILY_IDS.map((familyId) => getArrayMemoryProblemsByFamily(familyId).length),
    ).toEqual(EXPECTED_FAMILY_COUNTS);
  });

  it('provides complete authored recall and technical detail for every problem', () => {
    for (const problem of ARRAY_MEMORY_PROBLEMS) {
      expect(problem.title.trim(), `${problem.id}: title`).not.toBe('');
      expect(problem.recognitionCue.trim(), `${problem.id}: recognitionCue`).not.toBe('');
      expect(problem.invariant.trim(), `${problem.id}: invariant`).not.toBe('');
      expect(problem.mnemonic.trim(), `${problem.id}: mnemonic`).not.toBe('');
      expect(problem.storyBeat.trim(), `${problem.id}: storyBeat`).not.toBe('');
      expect(problem.storyEncoding.trim(), `${problem.id}: storyEncoding`).not.toBe('');
      expect(problem.transition.trim(), `${problem.id}: transition`).not.toBe('');
      expect(problem.timeComplexity.trim(), `${problem.id}: timeComplexity`).not.toBe('');
      expect(problem.spaceComplexity.trim(), `${problem.id}: spaceComplexity`).not.toBe('');
      expect(problem.pitfall.trim(), `${problem.id}: pitfall`).not.toBe('');
      expect(problem.steps.length, `${problem.id}: steps`).toBeGreaterThanOrEqual(3);
      expect(problem.edgeCases.length, `${problem.id}: edgeCases`).toBeGreaterThanOrEqual(2);
      expect(problem.steps.every((step) => step.trim().length > 0)).toBe(true);
      expect(problem.edgeCases.every((edgeCase) => edgeCase.trim().length > 0)).toBe(true);
    }
  });

  it('ships the complete Product Forge landmark rather than generic recall text', () => {
    const landmark = getArrayMemoryProblem('prep-arrays-self-exclude-product')?.landmark;

    expect(landmark?.selfTestPrompt).toContain('No division + self-exclusion');
    expect(landmark?.encodingItems).toHaveLength(8);
    expect(landmark?.mechanismCast.map(({ name }) => name)).toEqual(
      expect.arrayContaining(['Twin Furnace Goats', 'Copper Cursor i', 'Ash Cursor j']),
    );
    expect(landmark?.mechanismSketch).toContain('EAST BELT');
    expect(landmark?.pitfallMonster.name).toBe('The Division Basilisk');
    expect(landmark?.edgeCaseDoors.map(({ name }) => name)).toEqual([
      'One Zero Door',
      'Twin Zero Door',
      'Negative Spark Door',
    ]);
    expect(landmark?.contrastProp).toContain('split apron');
    expect(landmark?.quiz).toHaveLength(5);
  });

  it('keeps contrast references valid, reciprocal, unique, and outside the source problem', () => {
    for (const problem of ARRAY_MEMORY_PROBLEMS) {
      expect(new Set(problem.contrastIds)).toHaveLength(problem.contrastIds.length);
      for (const contrastId of problem.contrastIds) {
        expect(isArrayMemoryProblemId(contrastId)).toBe(true);
        expect(contrastId).not.toBe(problem.id);
        expect(ARRAY_MEMORY_PROBLEMS_BY_ID[contrastId].contrastIds).toContain(problem.id);
      }
    }
  });

  it('exports one deterministic, unique story position per problem', () => {
    expect(ARRAY_MEMORY_PROBLEM_IDS).toHaveLength(ARRAY_MEMORY_PROBLEMS.length);
    expect(new Set(ARRAY_MEMORY_PROBLEM_IDS)).toHaveLength(ARRAY_MEMORY_PROBLEMS.length);
    expect(new Set(ARRAY_MEMORY_PROBLEMS.map((problem) => problem.storyBeat))).toHaveLength(
      ARRAY_MEMORY_PROBLEMS.length,
    );
  });

  it('provides safe lookup helpers', () => {
    expect(getArrayMemoryProblem('two-sum-sorted')?.title).toBe('Sorted Two Sum');
    expect(getArrayMemoryProblem('not-a-memory-problem')).toBeUndefined();
    expect(isArrayMemoryProblemId('heap-sort')).toBe(true);
    expect(isArrayMemoryProblemId('unknown')).toBe(false);
  });
});
