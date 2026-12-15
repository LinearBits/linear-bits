import { describe, expect, it } from 'vitest';
import { planItemFallbackTitle } from './planItemLabel';

describe('planItemFallbackTitle', () => {
  it('drops the catalog prefix and reads as a title', () => {
    expect(planItemFallbackTitle('prep-arrays-two-sum')).toBe('Two sum');
    expect(planItemFallbackTitle('imp-46-search-in-rotated-sorted-array')).toBe(
      'Search in rotated sorted array',
    );
    expect(planItemFallbackTitle('prep-strings-group-anagrams')).toBe('Group anagrams');
  });

  it('keeps roman-numeral suffixes upper-case', () => {
    expect(planItemFallbackTitle('imp-29-combination-sum-ii')).toBe('Combination sum II');
  });

  it('never returns an empty label', () => {
    expect(planItemFallbackTitle('two-sum')).toBe('Two sum');
    expect(planItemFallbackTitle('x')).toBe('X');
    expect(planItemFallbackTitle('')).toBe('');
  });
});
