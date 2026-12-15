import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { staticCatalog } from '@/content/staticCatalog';
import {
  PROBLEM_ILLUSTRATION_COURSE_IDS,
  buildProblemIllustration,
  isStaticProblemIllustrationEligible,
} from './problemIllustration';

function item(overrides: Partial<Item> = {}): Item {
  const base: Item = {
    id: 'sample-problem',
    kind: 'problem',
    title: 'Sample problem',
    difficulty: 'Easy',
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'arrays',
    topicId: 'arrays-basics',
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds: ['arrays'],
    learningObjectives: ['Solve it.'],
    contentVersion: 'v1',
  };
  return { ...base, ...overrides };
}

describe('isStaticProblemIllustrationEligible', () => {
  it('includes Easy and Medium course problems', () => {
    expect(isStaticProblemIllustrationEligible(item())).toBe(true);
    expect(isStaticProblemIllustrationEligible(item({ difficulty: 'Medium' }))).toBe(true);
  });

  it('excludes design, Hard, and non-problem items', () => {
    expect(isStaticProblemIllustrationEligible(item({ courseId: 'design' }))).toBe(false);
    expect(isStaticProblemIllustrationEligible(item({ difficulty: 'Hard' }))).toBe(false);
    expect(isStaticProblemIllustrationEligible(item({ kind: 'reading' }))).toBe(false);
  });
});

describe('buildProblemIllustration', () => {
  it('has a curated template for every eligible problem in the course catalog', () => {
    const coveredCourses = new Set<string>(PROBLEM_ILLUSTRATION_COURSE_IDS);
    const eligible = staticCatalog.items.filter(isStaticProblemIllustrationEligible);
    expect(eligible.length).toBeGreaterThan(0);
    for (const problem of eligible) {
      expect(coveredCourses.has(problem.courseId), problem.id).toBe(true);
      expect(buildProblemIllustration(problem), problem.id).not.toBeNull();
    }
  });

  it('covers every non-design course with a complete static scene', () => {
    for (const courseId of PROBLEM_ILLUSTRATION_COURSE_IDS) {
      const scene = buildProblemIllustration(item({ courseId }));
      expect(scene, courseId).not.toBeNull();
      expect(scene?.steps, courseId).toHaveLength(3);
      expect(scene?.input.label, courseId).toBeTruthy();
      expect(scene?.output.label, courseId).toBeTruthy();
    }
  });

  it('uses a more specific pattern when problem metadata provides one', () => {
    const scene = buildProblemIllustration(
      item({
        courseId: 'arrays',
        tags: ['sliding-window'],
        title: 'Maximum average subarray',
        summary: 'Keeps a fixed-width running sum over the array.',
      }),
    );
    expect(scene?.pattern).toBe('Sliding Window');
    expect(scene?.steps[0].label).toBe('Move right');
    expect(scene?.caption).toBe('Keeps a fixed-width running sum over the array.');
  });

  it('returns no scene for design problems', () => {
    expect(buildProblemIllustration(item({ courseId: 'design' }))).toBeNull();
  });

  it('uses a curated two-pointer gallery for Two Sum II (sorted)', () => {
    const scene = buildProblemIllustration(
      item({
        id: 'two-sum-sorted',
        title: 'Two sum II (sorted)',
        difficulty: 'Medium',
        tags: ['array', 'two-pointers'],
        courseId: 'arrays',
        topicId: 'searching',
        summary:
          'Two pointers from both ends of a sorted array; the running sum decides which pointer to move inward.',
      }),
    );
    expect(scene?.pattern).toBe('Two Pointers');
    expect(scene?.accent).toBe('cyan');
    expect(scene?.caption).toMatch(/LIVE SUM/i);
    expect(scene?.input.label).toBe('Sorted board');
    expect(scene?.steps[0].label).toBe('Place LEFT & RIGHT');
    expect(scene?.steps[1].label).toBe('Read LIVE SUM');
    expect(scene?.steps[2].label).toBe('Shrink one side');
    expect(scene?.output.label).toBe('Pair found');
  });

  it('does not treat "sorted" titles as the sorting course template', () => {
    const scene = buildProblemIllustration(
      item({
        id: 'two-sum-sorted',
        title: 'Two sum II (sorted)',
        tags: ['array', 'two-pointers'],
        courseId: 'arrays',
      }),
    );
    expect(scene?.input.label).not.toBe('Unordered values');
    expect(scene?.steps[0].eyebrow).not.toMatch(/COMPARE/i);
  });
});
