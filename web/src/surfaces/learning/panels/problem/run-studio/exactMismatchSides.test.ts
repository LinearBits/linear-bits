import { describe, expect, it } from 'vitest';
import { firstMismatch } from './outputDiff';
import { exactMismatchSides } from '@/lib/run/runnerOutputMatch';

describe('exactMismatchSides', () => {
  it('diffs compact JSON on both sides so the mismatch lands on the wrong element', () => {
    const sides = exactMismatchSides('[0,2]', { expected: [0, 1] });
    expect(sides).toEqual({ actual: '[0,2]', expected: '[0,1]' });
    expect(firstMismatch(sides.actual, sides.expected)?.location).toBe('line 1, column 4');
  });

  it('drops debug prints the judge ignores', () => {
    expect(exactMismatchSides('i=3\n{"a": [1, 2]}\n', { expected: { a: [1, 3] } })).toEqual({
      actual: '{"a":[1,2]}',
      expected: '{"a":[1,3]}',
    });
  });

  it('compares sorted shapes for sort-inner cases and raw text when output is not JSON', () => {
    expect(exactMismatchSides('[[2,1]]', { expected: [[1, 3]], normalize: 'sort-inner' })).toEqual({
      actual: '[[1,2]]',
      expected: '[[1,3]]',
    });
    expect(exactMismatchSides('hello', { expected: 'help' })).toEqual({
      actual: 'hello',
      expected: 'help',
    });
  });
});
