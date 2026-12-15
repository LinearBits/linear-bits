import { describe, expect, it } from 'vitest';
import { bestCallable, callableScore, inputArgs, slugAffinity } from './callables';
import type { Callable } from './types';

const DIAMETER_SLUG = 'prep-trees-nary-tree-diameter';

function treeCallable(name: string, params: string[] = ['root']): Callable {
  return {
    name,
    params,
    paramTypes: params.map(() => '*Node'),
    returnType: 'int',
  };
}

describe('slugAffinity', () => {
  it('counts slug tokens shared with a camelCase name', () => {
    expect(slugAffinity('getDiameter', DIAMETER_SLUG)).toBe(1);
    expect(slugAffinity('getHeight', DIAMETER_SLUG)).toBe(0);
    expect(slugAffinity('nary_tree_diameter', DIAMETER_SLUG)).toBe(3);
  });

  it('returns 0 without a slug', () => {
    expect(slugAffinity('getDiameter', undefined)).toBe(0);
  });
});

describe('inputArgs arity', () => {
  // Emitters zip the result against the parameter list to build a call, so a
  // result shorter than `names` emits a call with too few arguments.
  it('pads a scalar input out to the parameter count', () => {
    expect(inputArgs(7, ['n'])).toEqual([7]);
    expect(inputArgs(7, ['n', 'target'])).toEqual([7, undefined]);
    expect(inputArgs('abc', ['s', 'k', 'limit'])).toEqual(['abc', undefined, undefined]);
  });

  it('pads a short array input and truncates a long one', () => {
    expect(inputArgs([1, 2], ['a', 'b', 'c'])).toEqual([1, 2, undefined]);
    expect(inputArgs([1, 2, 3, 4], ['a', 'b'])).toEqual([1, 2]);
  });

  it('still passes a whole array to a single parameter', () => {
    expect(inputArgs([1, 2, 3], ['nums'])).toEqual([[1, 2, 3]]);
  });

  it('returns one entry per named parameter for record inputs', () => {
    expect(inputArgs({ nums: [1, 2], target: 3 }, ['nums', 'target'])).toEqual([[1, 2], 3]);
    expect(inputArgs({ nums: [1, 2] }, ['nums', 'target', 'k'])).toHaveLength(3);
  });

  it('returns nothing for a callable with no parameters', () => {
    expect(inputArgs({ a: 1 }, [])).toEqual([]);
  });
});

describe('bestCallable slug tie-breaking', () => {
  const input = { root: [1, [3, 2, 4], [5, 6]] };
  const getHeight = treeCallable('getHeight');
  const getDiameter = treeCallable('getDiameter');

  it('resolves the getHeight/getDiameter tie to getDiameter for the diameter slug', () => {
    expect(callableScore(getHeight, input)).toBe(callableScore(getDiameter, input));
    expect(bestCallable([getHeight, getDiameter], input, DIAMETER_SLUG)?.name).toBe('getDiameter');
    expect(bestCallable([getDiameter, getHeight], input, DIAMETER_SLUG)?.name).toBe('getDiameter');
  });

  it('never lets slug affinity override a strictly higher score', () => {
    const maxDiameter = treeCallable('maxDiameter', ['root', 'memo']);
    expect(callableScore(getHeight, input)).toBeGreaterThan(callableScore(maxDiameter, input));
    expect(slugAffinity('maxDiameter', DIAMETER_SLUG)).toBeGreaterThan(
      slugAffinity('getHeight', DIAMETER_SLUG),
    );
    expect(bestCallable([maxDiameter, getHeight], input, DIAMETER_SLUG)?.name).toBe('getHeight');
  });

  it('falls back to first-defined order on ties when no slug is given', () => {
    expect(bestCallable([getHeight, getDiameter], input)?.name).toBe('getHeight');
    expect(bestCallable([getDiameter, getHeight], input)?.name).toBe('getDiameter');
  });
});
