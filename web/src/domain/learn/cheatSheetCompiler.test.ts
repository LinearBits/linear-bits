import { describe, expect, it } from 'vitest';
import { compileInterviewCheatSheet } from './cheatSheetCompiler';

describe('cheatSheetCompiler', () => {
  it('groups notes by pattern and elevates tricky-edge/gotcha items first', () => {
    const md = compileInterviewCheatSheet({
      targetCompany: 'Google',
      readinessScore: 74,
      weakPatterns: ['Graphs', 'Dynamic Programming'],
      generatedAtIso: '2027-01-02T00:00:00.000Z',
      entries: [
        {
          id: 'two-sum',
          title: 'Two Sum',
          pattern: 'Hash Map',
          difficulty: 'Easy',
          confidence: 'solid',
          note: 'Check complement before inserting current index.',
        },
        {
          id: 'merge-intervals',
          title: 'Merge Intervals',
          pattern: 'Intervals',
          difficulty: 'Medium',
          confidence: 'tricky-edge',
          gotcha: 'Always take max(prevEnd, currEnd) for nested intervals.',
          bookmarked: true,
        },
      ],
    });
    expect(md).toContain('# Interview-Day Cheat Sheet — Google');
    expect(md).toContain('## High-Alert Gotchas & Revisit Queue');
    expect(md).toContain('[TRICKY EDGE]');
    expect(md).toContain('### Intervals');
    expect(md).toContain('### Hash Map');
  });
});
