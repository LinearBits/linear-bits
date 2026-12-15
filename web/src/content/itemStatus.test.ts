import { describe, expect, it } from 'vitest';
import { resolveItemStatus } from './itemStatus';

describe('resolveItemStatus', () => {
  it('returns todo when never attempted', () => {
    expect(resolveItemStatus({ attempts: 0, mastered: false })).toBe('todo');
  });

  it('returns in-progress when attempted but not mastered', () => {
    expect(resolveItemStatus({ attempts: 1, mastered: false })).toBe('in-progress');
    expect(resolveItemStatus({ attempts: 5, mastered: false })).toBe('in-progress');
  });

  it('returns done when mastered', () => {
    expect(resolveItemStatus({ attempts: 0, mastered: true })).toBe('done');
    expect(resolveItemStatus({ attempts: 3, mastered: true })).toBe('done');
  });
});
