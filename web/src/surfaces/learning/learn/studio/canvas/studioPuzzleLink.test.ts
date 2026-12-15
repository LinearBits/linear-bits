import { describe, expect, it } from 'vitest';
import { spinePuzzleLink } from './studioPuzzleLink';

const base = {
  hiddenIds: new Set<string>(),
  collapsedId: null as string | null,
  maximizedId: null as string | null,
};

describe('spinePuzzleLink', () => {
  it('does not link Brief↔hero on full-page spine stages', () => {
    for (const activeStage of ['overview', 'run'] as const) {
      expect(spinePuzzleLink({ ...base, activeStage }).linked).toBe(false);
    }
  });

  it('does not link off-spine stages', () => {
    expect(spinePuzzleLink({ ...base, activeStage: 'recall' }).linked).toBe(false);
    expect(spinePuzzleLink({ ...base, activeStage: 'reflect' }).linked).toBe(false);
  });
});
