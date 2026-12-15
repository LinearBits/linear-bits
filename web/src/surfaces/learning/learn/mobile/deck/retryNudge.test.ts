import { describe, it, expect } from 'vitest';
import { retryNudge } from './retryNudge';

describe('retryNudge', () => {
  it('coaches from what is on screen on the first retry', () => {
    // A restart deals a fresh card, so the previous explanation is gone by the
    // time this banner shows — pointing at it sent the learner nowhere.
    expect(retryNudge(1)).toMatch(/prompt/i);
    expect(retryNudge(1)).not.toMatch(/explanation|last try/i);
  });

  it('suggests elimination on the second retry', () => {
    expect(retryNudge(2)).toMatch(/eliminate/i);
  });

  it('names the attempt without pointing at a card the retry replaced', () => {
    expect(retryNudge(3)).toContain('Attempt 4');
    expect(retryNudge(3)).toMatch(/pattern/i);
    expect(retryNudge(3)).not.toMatch(/visual card/i);
    expect(retryNudge(7)).toContain('Attempt 8');
  });

  it('escalates — consecutive retries never repeat the same line', () => {
    expect(retryNudge(1)).not.toBe(retryNudge(2));
    expect(retryNudge(2)).not.toBe(retryNudge(3));
    expect(retryNudge(3)).not.toBe(retryNudge(4));
  });
});
