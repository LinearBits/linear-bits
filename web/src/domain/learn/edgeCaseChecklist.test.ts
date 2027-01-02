import { describe, expect, it } from 'vitest';
import { inferPatternDefenseKit } from './edgeCaseChecklist';

describe('edgeCaseChecklist', () => {
  it('infers specialized kits for major interview patterns', () => {
    expect(
      inferPatternDefenseKit(['Sliding Window', 'minimum-window-substring']).patternLabel,
    ).toBe('Sliding Window');
    expect(inferPatternDefenseKit(['binary-search', 'Search in Rotated Array']).patternLabel).toBe(
      'Binary Search',
    );
    expect(
      inferPatternDefenseKit(['Graphs', 'Course Schedule', 'topological sort']).patternLabel,
    ).toBe('Graphs & Grids');
    expect(inferPatternDefenseKit(['Dynamic Programming', 'Coin Change']).patternLabel).toBe(
      'Dynamic Programming',
    );
    expect(inferPatternDefenseKit(['Linked List', 'Reverse Nodes']).patternLabel).toBe(
      'Linked List',
    );
  });

  it('falls back gracefully to core algorithm checklist', () => {
    const kit = inferPatternDefenseKit(['Two Sum']);
    expect(kit.patternLabel).toBe('Core Algorithm');
    expect(kit.clarifyingQuestions.length).toBeGreaterThanOrEqual(5);
    expect(kit.edgeCases.length).toBeGreaterThanOrEqual(5);
  });
});
