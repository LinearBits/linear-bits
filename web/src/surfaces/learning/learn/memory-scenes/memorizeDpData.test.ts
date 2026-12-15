import { describe, expect, it } from 'vitest';
import {
  DP_MEMORY_FAMILIES,
  DP_MEMORY_PROBLEM_IDS,
  DP_MEMORY_PROBLEMS,
  DP_MEMORY_STUDIO_ITEM_IDS,
  DP_MEMORY_UNMAPPED_PROBLEM_IDS,
  DP_REFERENCE_MEMORY_PROBLEM_IDS,
  DP_REFERENCE_MEMORY_PROBLEMS,
} from '@/lib/memory/memorizeDpData';

describe('DP memory deck content', () => {
  it('covers the canonical DP pattern quest set with a complete recall recipe', () => {
    expect(DP_MEMORY_PROBLEMS).toHaveLength(16);
    expect(new Set(DP_MEMORY_PROBLEMS.map(({ id }) => id)).size).toBe(16);

    for (const problem of DP_MEMORY_PROBLEMS) {
      expect(problem.state).not.toHaveLength(0);
      expect(problem.transition).not.toHaveLength(0);
      expect(problem.baseCases.length).toBeGreaterThan(0);
      expect(problem.fillOrder).not.toHaveLength(0);
      expect(problem.memoryHook).not.toHaveLength(0);
      expect(problem.edgeChecks.length).toBeGreaterThan(0);
    }
  });

  it('groups the deck into purposeful visual memory districts', () => {
    expect(DP_MEMORY_FAMILIES).toHaveLength(7);
    expect(new Set(DP_MEMORY_PROBLEMS.map(({ family }) => family))).toEqual(
      new Set(DP_MEMORY_FAMILIES.map(({ id }) => id)),
    );
  });

  it('keeps Studio aliases explicit and exposes uncataloged cards', () => {
    expect(Object.keys(DP_MEMORY_STUDIO_ITEM_IDS)).toHaveLength(11);
    expect(DP_MEMORY_STUDIO_ITEM_IDS['decode-ways']).toBe('imp-78-decode-ways');
    expect(DP_MEMORY_STUDIO_ITEM_IDS['word-break']).toBe('prep-strings-word-break');
    expect(DP_MEMORY_UNMAPPED_PROBLEM_IDS).toEqual([
      'house-robber',
      'partition-equal-subset-sum',
      'count-palindromic-substrings',
      'burst-balloons',
      'stock-with-cooldown',
    ]);
  });

  it('carries the reference tier beside the deck without dealing it into the deck', () => {
    expect(DP_REFERENCE_MEMORY_PROBLEMS).toHaveLength(19);
    expect(new Set(DP_REFERENCE_MEMORY_PROBLEM_IDS).size).toBe(19);
    expect(
      DP_REFERENCE_MEMORY_PROBLEM_IDS.filter((id) => DP_MEMORY_PROBLEM_IDS.includes(id)),
    ).toEqual([]);

    for (const problem of DP_REFERENCE_MEMORY_PROBLEMS) {
      expect(problem.title, problem.id).not.toHaveLength(0);
      expect(problem.recognitionCue, problem.id).not.toHaveLength(0);
      expect(problem.pitfall, problem.id).not.toHaveLength(0);
      expect(problem.state, problem.id).not.toHaveLength(0);
      expect(problem.transition, problem.id).not.toHaveLength(0);
      expect(problem.baseCases.length, problem.id).toBeGreaterThan(0);
      expect(problem.fillOrder, problem.id).not.toHaveLength(0);
      expect(problem.memoryHook, problem.id).not.toHaveLength(0);
      expect(problem.edgeChecks.length, problem.id).toBeGreaterThan(0);
      expect(problem.complexity, problem.id).toMatch(/^O\(.+\) time · .*space/);
    }
  });

  it('keeps one visual kind per family across both tiers', () => {
    const visualByFamily = new Map<string, string>();
    for (const problem of [...DP_MEMORY_PROBLEMS, ...DP_REFERENCE_MEMORY_PROBLEMS]) {
      const seen = visualByFamily.get(problem.family);
      if (seen) expect(problem.visualKind, problem.id).toBe(seen);
      else visualByFamily.set(problem.family, problem.visualKind);
    }
    expect(visualByFamily.size).toBe(DP_MEMORY_FAMILIES.length);
  });
});
