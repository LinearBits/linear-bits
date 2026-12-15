import { describe, expect, it } from 'vitest';
import { serverLevelProgress } from './serverLevelProgress';

describe('serverLevelProgress', () => {
  it('places xp inside the quadratic rung', () => {
    expect(serverLevelProgress(150, 2)).toEqual({ into: 50, span: 300 });
  });

  it('never leaks NaN when a profile field is missing', () => {
    expect(serverLevelProgress(Number.NaN, 2)).toEqual({ into: 0, span: 300 });
    expect(serverLevelProgress(50, Number.NaN)).toEqual({ into: 50, span: 100 });
  });
});
