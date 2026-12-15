import { describe, expect, it } from 'vitest';
import { diffLines } from './lineDiff';

describe('diffLines', () => {
  it('treats re-indented lines as unchanged', () => {
    const result = diffLines('def f():\n    return 1', 'def f():\n  return 1');
    expect(result.identical).toBe(true);
    expect(result.rows.map((row) => row.mark)).toEqual(['same', 'same']);
  });

  it('ignores a missing or extra space by default', () => {
    const draft = [
      'for i:=0;i<n-2;i++{',
      'if i>0&& nums[i] ==nums[i-1]{',
      'res = append(res, []int{nums[i],nums[l],nums[r]})',
    ].join('\n');
    const reference = [
      'for i := 0; i < n-2; i++ {',
      'if i > 0 && nums[i] == nums[i-1] {',
      'res = append(res, []int{nums[i], nums[l], nums[r]})',
    ].join('\n');
    const result = diffLines(draft, reference);
    expect(result.identical).toBe(true);
    expect(result.addedLines).toBe(0);
    expect(result.removedLines).toBe(0);
    expect(result.draftChanged.size).toBe(0);
    expect(result.rows.map((row) => row.mark)).toEqual(['same', 'same', 'same']);
  });

  it('still flags a token change when spaces are ignored', () => {
    const result = diffLines('if sum==0{', 'if sum == 1 {');
    expect(result.identical).toBe(false);
    expect(result.rows.map((row) => row.mark)).toEqual(['added', 'removed']);
  });

  it('keeps a real change and drops the neighboring space-only change', () => {
    const result = diffLines('for i:=0;i<n{\nif sum==0{', 'for i := 0; i < n {\nif sum == 1 {');
    expect(result.rows.map((row) => `${row.mark}:${row.text}`)).toEqual([
      'same:for i:=0;i<n{',
      'added:if sum==0{',
      'removed:if sum == 1 {',
    ]);
    expect([...result.draftChanged]).toEqual([2]);
  });

  it('ignores a missing or extra newline by default', () => {
    const wrapped = diffLines('for i:=0;\ni<n{', 'for i := 0; i < n {');
    expect(wrapped.identical).toBe(true);
    expect(wrapped.draftChanged.size).toBe(0);
    const blank = diffLines('a\n\nb', 'ab');
    expect(blank.identical).toBe(true);
  });

  it('keeps a token change when the surrounding lines are wrapped differently', () => {
    const result = diffLines('sum==0\nreturn res', 'sum == 1\nreturn res');
    expect(result.identical).toBe(false);
    expect(result.rows.map((row) => `${row.mark}:${row.text}`)).toEqual([
      'removed:sum == 1',
      'added:sum==0',
      'same:return res',
    ]);
    expect([...result.draftChanged]).toEqual([1]);
  });

  it('keeps newline differences when ignore newlines is off', () => {
    const result = diffLines('ab', 'a\nb', { ignoreNewlines: false });
    expect(result.identical).toBe(false);
    expect(result.addedLines).toBe(1);
    expect(result.removedLines).toBe(2);
  });

  it('ignores a trailing blank line with the spaces', () => {
    const result = diffLines('for i:=0;i<n{', 'for i := 0; i < n {\n');
    expect(result.identical).toBe(true);
    expect(result.removedLines).toBe(0);
  });

  it('keeps a missing space inside a string', () => {
    const changed = diffLines('fmt.Println("a b")', 'fmt.Println("ab")');
    expect(changed.identical).toBe(false);
    const spacedCall = diffLines('fmt.Println("a b")', 'fmt.Println( "a b" )');
    expect(spacedCall.identical).toBe(true);
  });

  it('keeps space differences when ignore spaces is off', () => {
    const result = diffLines('for i:=0;i<n{', 'for i := 0; i < n {', { ignoreSpaces: false });
    expect(result.identical).toBe(false);
    expect(result.addedLines).toBe(1);
    expect(result.removedLines).toBe(1);
    expect([...result.draftChanged]).toEqual([1]);
  });

  it('marks added draft lines and removed reference lines in order', () => {
    const result = diffLines('a\nx\nb\nd', 'a\nb\nc\nd');
    expect(result.rows.map((row) => `${row.mark}:${row.text}:${row.line}`)).toEqual([
      'same:a:1',
      'added:x:2',
      'same:b:3',
      'removed:c:3',
      'same:d:4',
    ]);
    expect(result.addedLines).toBe(1);
    expect(result.removedLines).toBe(1);
    expect([...result.draftChanged]).toEqual([2]);
    expect(result.identical).toBe(false);
  });

  it('handles an empty side without a phantom blank line', () => {
    const result = diffLines('', 'a\nb');
    expect(result.addedLines).toBe(0);
    expect(result.removedLines).toBe(2);
    const exact = diffLines('', 'a\nb', { ignoreSpaces: false, ignoreNewlines: false });
    expect(exact.addedLines).toBe(1);
    expect(exact.removedLines).toBe(2);
  });

  it('skips the LCS beyond the line cap', () => {
    const long = Array.from({ length: 601 }, (_, i) => `l${i}`).join('\n');
    const result = diffLines(long, 'x');
    expect(result.rows).toHaveLength(601);
    expect(result.rows.every((row) => row.mark === 'same')).toBe(true);
    expect(result.identical).toBe(false);
  });

  it('efficiently diffs files with common prefix and suffix', () => {
    const draft = 'import a\nimport b\nconst x = 1\nexport default x';
    const reference = 'import a\nimport b\nconst x = 2\nconst y = 3\nexport default x';
    const result = diffLines(draft, reference);
    expect(result.rows.map((row) => `${row.mark}:${row.text}`)).toEqual([
      'same:import a',
      'same:import b',
      'removed:const x = 2',
      'removed:const y = 3',
      'added:const x = 1',
      'same:export default x',
    ]);
    expect(result.addedLines).toBe(1);
    expect(result.removedLines).toBe(2);
    expect([...result.draftChanged]).toEqual([3]);
    expect(result.identical).toBe(false);
  });
});
