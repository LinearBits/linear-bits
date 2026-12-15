import { describe, expect, it } from 'vitest';
import { replayApproachId } from './problemAnimations';

describe('replayApproachId', () => {
  it("reads an alternate solution's approach out of its replay id", () => {
    expect(replayApproachId('prep-arrays-two-sum', 'prep-arrays-two-sum--brute-force-pairs')).toBe(
      'brute-force-pairs',
    );
  });

  it('leaves the reference and hand-authored variants alone', () => {
    expect(replayApproachId('prep-arrays-two-sum', 'prep-arrays-two-sum')).toBeUndefined();
    expect(replayApproachId('binary-search', 'binary-search-recursive')).toBeUndefined();
    expect(replayApproachId('prep-arrays-two-sum', 'prep-arrays-two-sum--')).toBeUndefined();
    expect(replayApproachId('prep-arrays-two', 'prep-arrays-two-sum--x')).toBeUndefined();
  });
});
