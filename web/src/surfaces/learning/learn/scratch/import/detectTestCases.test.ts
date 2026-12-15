import { describe, it, expect } from 'vitest';
import { detectTestCases, parseInputToArgs, safeEvaluateLiteral } from './detectTestCases';

describe('detectTestCases', () => {
  it('parses literal values correctly', () => {
    expect(safeEvaluateLiteral('[1, 2, 3]')).toEqual([1, 2, 3]);
    expect(safeEvaluateLiteral('true')).toBe(true);
    expect(safeEvaluateLiteral('True')).toBe(true);
    expect(safeEvaluateLiteral('None')).toBe(null);
    expect(safeEvaluateLiteral('9')).toBe(9);
    expect(safeEvaluateLiteral('"hello"')).toBe('hello');
    expect(safeEvaluateLiteral("['hello', 'world']")).toEqual(['hello', 'world']);
  });

  it('keeps Python keywords inside strings as written', () => {
    expect(safeEvaluateLiteral('"None of the above"')).toBe('None of the above');
    expect(safeEvaluateLiteral(`["True", False, 'None', None]`)).toEqual([
      'True',
      false,
      'None',
      null,
    ]);
    expect(parseInputToArgs('s = "True or False", flag = True')).toEqual(['True or False', true]);
  });

  it('detects assertEqual cases whose expected value is a list', () => {
    const code = `
function twoSum(nums: number[], target: number): number[] {
  return [];
}
assertEqual(twoSum([2, 7, 11, 15], 9), [1, 2], 'Standard');
assertEqual(twoSum([3, 2, 4], 6), [1,2]);
assertEqual(isValid("(]"), false, "Mismatched (pair)");
`;
    const cases = detectTestCases(code, null, 'twoSum', ['nums', 'target']);
    expect(cases.map((c) => [c.name, c.args, c.expected])).toEqual([
      ['Standard', [[2, 7, 11, 15], 9], [1, 2]],
      ['Assertion 2', [[3, 2, 4], 6], [1, 2]],
      ['Mismatched (pair)', ['(]'], false],
    ]);
    expect(cases.every((c) => c.source === 'inline_assertion')).toBe(true);
  });

  it('does not execute pasted expressions', () => {
    const expression = '[globalThis.__scratchImportExecuted = true]';
    expect(safeEvaluateLiteral(expression)).toBe(expression);
    expect(
      (globalThis as typeof globalThis & { __scratchImportExecuted?: boolean })
        .__scratchImportExecuted,
    ).toBeUndefined();
  });

  it('parses named arguments into array', () => {
    const raw = 'nums = [2, 7, 11, 15], target = 9';
    const args = parseInputToArgs(raw);
    expect(args).toEqual([[2, 7, 11, 15], 9]);
  });

  it('detects test cases from Example comments', () => {
    const code = `
/**
 * Example 1:
 * Input: nums = [2,7,11,15], target = 9
 * Output: [0,1]
 *
 * Example 2:
 * Input: nums = [3,2,4], target = 6
 * Output: [1,2]
 */
function twoSum(nums: number[], target: number): number[] {
  return [];
}
`;
    const cases = detectTestCases(code, 'two-sum', 'twoSum', ['nums', 'target']);
    expect(cases.length).toBe(2);
    expect(cases[0]?.args).toEqual([[2, 7, 11, 15], 9]);
    expect(cases[0]?.expected).toEqual([0, 1]);
    expect(cases[1]?.args).toEqual([[3, 2, 4], 6]);
    expect(cases[1]?.expected).toEqual([1, 2]);
  });

  it('detects test cases from Python assertions', () => {
    const code = `
def two_sum(numbers: list[int], target: int) -> list[int]:
    return []

assert two_sum([2, 7, 11, 15], 9) == [1, 2]
assert two_sum([2, 3, 4], 6) == [1, 3]
`;
    const cases = detectTestCases(code, 'two-sum-sorted', 'two_sum', ['numbers', 'target']);
    expect(cases.length).toBe(2);
    expect(cases[0]?.args).toEqual([[2, 7, 11, 15], 9]);
    expect(cases[0]?.expected).toEqual([1, 2]);
    expect(cases[1]?.args).toEqual([[2, 3, 4], 6]);
    expect(cases[1]?.expected).toEqual([1, 3]);
  });

  it('does not run a bare Python assert into the next line', () => {
    const code = `
assert is_ok("()")
assert two_sum([2, 7], 9) == [0, 1], "pair"
`;
    const cases = detectTestCases(code, null, 'two_sum', ['nums', 'target']);
    expect(cases.map((c) => [c.rawInput, c.args, c.expected])).toEqual([
      ['[2, 7], 9', [[2, 7], 9], [0, 1]],
    ]);
  });

  it('keeps positional literals that contain = or end in an escaped backslash', () => {
    expect(parseInputToArgs('"a=b", 3')).toEqual(['a=b', 3]);
    expect(parseInputToArgs('"C:\\\\", 3')).toEqual(['C:\\', 3]);
    expect(parseInputToArgs('key = "x=y"')).toEqual(['x=y']);
  });

  it('falls back to canonical stubs when code has no inline test cases', () => {
    const code = `
function twoSum(numbers: number[], target: number): number[] {
  return [];
}
`;
    const cases = detectTestCases(code, 'two-sum-sorted', 'twoSum', ['numbers', 'target']);
    expect(cases.length).toBeGreaterThanOrEqual(1);
    expect(cases.some((c) => c.source === 'catalog')).toBe(true);
  });

  it('does not include bundled paid brief cases', () => {
    const cases = detectTestCases('', 'find-year-with-most-population', 'findYear', [
      'populations',
    ]);
    expect(cases.every((testCase) => testCase.source !== 'catalog')).toBe(true);
  });
});
