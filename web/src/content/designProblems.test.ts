import { describe, expect, it } from 'vitest';
import { PREP_COURSES } from '@/plugins/_generated/courses';
import { DESIGN_PROBLEMS } from './designProblems';

describe('design problem atlas', () => {
  it('covers the complete 30-problem design catalog once', () => {
    const course = PREP_COURSES.find((candidate) => candidate.id === 'prep-design');
    const catalogIds =
      course?.topics.flatMap((topic) => topic.items.map((item) => item.pluginId).filter(Boolean)) ??
      [];
    expect(DESIGN_PROBLEMS).toHaveLength(30);
    expect(new Set(DESIGN_PROBLEMS.map((problem) => problem.id)).size).toBe(30);
    expect(new Set(DESIGN_PROBLEMS.map((problem) => problem.title)).size).toBe(30);
    expect(DESIGN_PROBLEMS.map((problem) => problem.id)).toEqual(catalogIds);
  });

  it('gives every problem two complete motion lanes and an illustration', () => {
    for (const problem of DESIGN_PROBLEMS) {
      expect(problem.labels).toHaveLength(6);
      expect(problem.labels.every((label) => label.trim().length > 0)).toBe(true);
      expect(problem.illustration).toBeTruthy();
      expect(problem.layout).toBeTruthy();
    }
  });
});
