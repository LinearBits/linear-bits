import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/_generated/discoveredContinuity', () => ({
  DISCOVERED_COURSE_CONTINUITY: [
    {
      id: 'move-calculus',
      kind: 'move-course-progress',
      sourceCourseId: 'calculus',
      courseId: 'math',
      items: [{ from: 'limits-intro', to: 'math-limits-intro' }],
      topics: [{ from: 'limits', to: 'math-limits' }],
    },
    {
      id: 'rename-derivative-lessons',
      kind: 'rename-items',
      courseId: 'math',
      items: [
        { from: 'derivative-rules', to: 'derivative-rules-basics' },
        { from: 'derivatives-check', to: 'derivatives-checkpoint' },
      ],
      drafts: [{ from: 'derivative-rules:draft', to: 'derivative-rules-basics:draft' }],
    },
  ],
}));

describe('pack continuity', () => {
  it('lets progress under a renamed lesson or checkpoint follow the rename', async () => {
    const { packItemAliases, packCourseMoves, canonicalCourseId } =
      await import('./courseContinuity');
    const { canonicalItemId } = await import('./itemAliases');

    expect(packItemAliases).toMatchObject({
      'limits-intro': 'math-limits-intro',
      'derivative-rules': 'derivative-rules-basics',
      'derivatives-check': 'derivatives-checkpoint',
      'derivative-rules:draft': 'derivative-rules-basics:draft',
    });
    expect(canonicalItemId('derivatives-check')).toBe('derivatives-checkpoint');
    // A rename moves items, never a course.
    expect(packCourseMoves.map(({ id }) => id)).toEqual(['move-calculus']);
    expect(canonicalCourseId('calculus')).toBe('math');
    expect(canonicalCourseId('math')).toBe('math');
  });
});
