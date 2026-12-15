import { describe, expect, it } from 'vitest';
import { parseComplexity } from './parseComplexity';

describe('parseComplexity', () => {
  it('parses simple Time/Space O(...) forms', () => {
    expect(parseComplexity('// Time: O(V+E) | Space: O(V)')).toEqual({
      time: 'O(V+E)',
      space: 'O(V)',
    });
  });

  it('keeps nested parens in O(n log(n)) instead of truncating at the first )', () => {
    expect(parseComplexity('Time: O(n log(n)) | Space: O(1)')).toEqual({
      time: 'O(n log(n))',
      space: 'O(1)',
    });
  });

  it('stops the Space capture at a pipe so a piped clause does not over-capture', () => {
    expect(parseComplexity('Space: constant | note: in place')).toEqual({
      space: 'constant',
    });
  });

  it('returns an empty object when neither field is present', () => {
    expect(parseComplexity('no complexity annotation here')).toEqual({});
  });
});
