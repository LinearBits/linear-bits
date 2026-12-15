import { describe, expect, it } from 'vitest';
import { explainLine } from './typeAlongExplain';

describe('typeAlongExplain.explainLine', () => {
  it('returns null for a blank line', () => {
    expect(explainLine('   ')).toBeNull();
  });

  it('breaks a C-style for loop into start / while / each-pass anatomy', () => {
    const e = explainLine('for i := 0; i < n-2; i++ {')!;
    expect(e.kind).toBe('for');
    expect(e.anatomy).toEqual([
      { label: 'start', token: 'i := 0' },
      { label: 'while', token: 'i < n-2' },
      { label: 'each pass', token: 'i++' },
    ]);
  });

  it('explains a range / for-each loop', () => {
    const e = explainLine('for i, v := range arr {')!;
    expect(e.kind).toBe('foreach');
    expect(e.summary).toContain('arr');
    expect(e.pointers.some((p) => p.token === 'arr')).toBe(true);
  });

  it('explains a bare-condition (while) loop', () => {
    const e = explainLine('for l < r {')!;
    expect(e.kind).toBe('while');
    expect(e.anatomy?.[0]).toEqual({ label: 'while', token: 'l < r' });
  });

  it('explains an if condition', () => {
    const e = explainLine('if i > 0 && nums[i] == nums[i-1] {')!;
    expect(e.kind).toBe('if');
    expect(e.anatomy?.[0]?.label).toBe('when');
    expect(e.pointers.some((p) => p.token === 'nums[i]')).toBe(true);
  });

  it('explains a pointer declaration and points at the address-of', () => {
    const e = explainLine('var p *int = &x')!;
    expect(e.kind).toBe('declare');
    expect(e.summary.toLowerCase()).toContain('pointer');
    expect(e.pointers.some((p) => p.token === '&x')).toBe(true);
  });

  it('explains a typed declaration', () => {
    const e = explainLine('var x int = 42')!;
    expect(e.kind).toBe('declare');
    expect(e.summary).toContain('42');
  });

  it('explains a short declaration with a len() pointer', () => {
    const e = explainLine('n := len(nums)')!;
    expect(e.kind).toBe('declare');
    expect(e.pointers.some((p) => p.token === 'len(nums)')).toBe(true);
  });

  it('explains append, return, package, and functions', () => {
    expect(explainLine('res = append(res, x)')!.kind).toBe('append');
    expect(explainLine('return res')!.kind).toBe('return');
    expect(explainLine('package main')!.kind).toBe('package');
    const fn = explainLine('func threeSum(nums []int) [][]int {')!;
    expect(fn.kind).toBe('func');
    expect(fn.summary).toContain('threeSum');
  });

  it('explains indexed and compound assignments', () => {
    const a = explainLine('out[i] = out[i-1] * nums[i-1]')!;
    expect(a.kind).toBe('assign');
    expect(a.summary).toContain('out[i]');
    expect(explainLine('suffix *= nums[i]')!.summary.toLowerCase()).toContain('multipl');
    // an equality comparison must NOT be read as an assignment
    expect(explainLine('x == y')!.kind).not.toBe('assign');
  });

  it('does not read an arrow function as an assignment', () => {
    expect(explainLine('x => x + 1')!.kind).not.toBe('assign');
  });

  it('does not mistake arithmetic * or bitwise & for pointer / address-of', () => {
    expect(explainLine('total = price*qty')!.pointers.some((p) => /pointer/.test(p.note))).toBe(
      false,
    );
    expect(explainLine('mask = a&b')!.pointers.some((p) => /address/.test(p.note))).toBe(false);
    expect(explainLine('flag = a&&b')!.pointers.some((p) => /address/.test(p.note))).toBe(false);
  });

  it('still points at a genuine pointer declaration', () => {
    const e = explainLine('var p *int = &x')!;
    expect(e.pointers.some((p) => p.token === '*int')).toBe(true);
    expect(e.pointers.some((p) => p.token === '&x')).toBe(true);
  });

  it('recognizes an infinite loop', () => {
    const e = explainLine('for {')!;
    expect(e.kind).toBe('for');
    expect(e.summary.toLowerCase()).toContain('forever');
    expect(explainLine('while (true) {')!.summary.toLowerCase()).toContain('forever');
  });

  it('flags comments', () => {
    expect(explainLine('// two pointers')!.kind).toBe('comment');
    expect(explainLine(' * @param nums the input')!.kind).toBe('comment');
    expect(explainLine('*/')!.kind).toBe('comment');
    expect(explainLine('# walk the window')!.kind).toBe('comment');
  });

  it('does not read pointer writes or #include as comments', () => {
    expect(explainLine('*res = append(*res, p)')!.kind).not.toBe('comment');
    expect(explainLine('#include <vector>')!.kind).toBe('import');
  });

  it('explains a Java enhanced for as a for-each', () => {
    const e = explainLine('for (int x : nums) {')!;
    expect(e.kind).toBe('foreach');
    expect(e.summary).toContain('`nums`');
    expect(e.summary).toContain('`x`');
  });
});
