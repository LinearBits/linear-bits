import { describe, expect, it } from 'vitest';
import { countInnerBlankLines, stripInnerBlankLines } from './stripInnerBlankLines';
import { formatCompleteSource } from './styleFormat';

describe('stripInnerBlankLines – Go', () => {
  it('removes blanks between statements inside a function', () => {
    const src = [
      'func minAddToMakeValid(s string) int {',
      '\tstack := make([]byte, 0, len(s))',
      '\tadditions := 0',
      '',
      '\tfor i := 0; i < len(s); i++ {',
      '\t\tadditions++',
      '\t}',
      '',
      '\treturn additions + len(stack)',
      '}',
    ].join('\n');

    const out = stripInnerBlankLines(src, 'go');
    expect(out).toBe(
      [
        'func minAddToMakeValid(s string) int {',
        '\tstack := make([]byte, 0, len(s))',
        '\tadditions := 0',
        '\tfor i := 0; i < len(s); i++ {',
        '\t\tadditions++',
        '\t}',
        '\treturn additions + len(stack)',
        '}',
      ].join('\n'),
    );
  });

  it('keeps blanks between top-level funcs', () => {
    const src = 'func a() int {\n\treturn 1\n}\n\nfunc b() int {\n\treturn 2\n}';
    expect(stripInnerBlankLines(src, 'go')).toBe(src);
  });

  it('keeps the blank between a brace-less type decl and its methods', () => {
    // Regression: a closing brace used not to decrement the body depth, so the
    // first `}` in a file pinned every later top-level blank as body-internal.
    const src = [
      'type loc struct {',
      '\tname string',
      '}',
      '',
      'type selectedHeap []loc',
      '',
      'func (h selectedHeap) Len() int { return len(h) }',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'go')).toBe(src);
  });

  it('strips blank after early-return block before next statement', () => {
    const src = [
      'func f(x int) int {',
      '\tif x < 0 {',
      '\t\treturn 0',
      '\t}',
      '',
      '\treturn x',
      '}',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'go')).toBe(
      ['func f(x int) int {', '\tif x < 0 {', '\t\treturn 0', '\t}', '\treturn x', '}'].join('\n'),
    );
  });
});

describe('stripInnerBlankLines – Java', () => {
  it('keeps blanks between methods, strips inside methods', () => {
    const src = [
      'class Solution {',
      '    int a() {',
      '        int x = 1;',
      '',
      '        return x;',
      '    }',
      '',
      '    int b() {',
      '        return 2;',
      '    }',
      '}',
    ].join('\n');

    expect(stripInnerBlankLines(src, 'java')).toBe(
      [
        'class Solution {',
        '    int a() {',
        '        int x = 1;',
        '        return x;',
        '    }',
        '',
        '    int b() {',
        '        return 2;',
        '    }',
        '}',
      ].join('\n'),
    );
  });

  it('keeps blank after a one-line method before the next method', () => {
    const src = [
      'class LRUCache {',
      '    int get(int key) { return values.getOrDefault(key, -1); }',
      '',
      '    void put(int key, int value) {',
      '        values.put(key, value);',
      '    }',
      '}',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'java')).toBe(src);
  });

  it('still strips a body blank before a typed local declaration', () => {
    // Guards the `;` relaxation in endsDeclaration: a local declaration is not a
    // member head, so the blank before it is body padding and must go.
    const src = [
      'class Solution {',
      '    void run(int[] nums) {',
      '        int n = nums.length;',
      '',
      '        List<Integer> out = new ArrayList<>();',
      '    }',
      '}',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'java')).toBe(
      [
        'class Solution {',
        '    void run(int[] nums) {',
        '        int n = nums.length;',
        '        List<Integer> out = new ArrayList<>();',
        '    }',
        '}',
      ].join('\n'),
    );
  });

  it('keeps blank between a field block and the first method', () => {
    const src = [
      'class SORTracker {',
      '    private int queries;',
      '',
      '    private static boolean better(Location a, Location b) {',
      '        return a.score() > b.score();',
      '    }',
      '}',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'java')).toBe(src);
  });
});

describe('stripInnerBlankLines – Python', () => {
  it('removes blanks inside def bodies', () => {
    const src = ['def f(n):', '    if n == 0:', '        return 0', '', '    return n'].join('\n');
    expect(stripInnerBlankLines(src, 'python')).toBe(
      ['def f(n):', '    if n == 0:', '        return 0', '    return n'].join('\n'),
    );
  });

  it('keeps blanks between class methods', () => {
    const src = [
      'class Foo:',
      '    def a(self):',
      '        return 1',
      '',
      '    def b(self):',
      '        return 2',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'python')).toBe(src);
  });

  it('keeps the blank before a decorated method', () => {
    const src = [
      'class Foo:',
      '    def __init__(self):',
      '        self.queries = 0',
      '',
      '    @staticmethod',
      '    def better(a, b):',
      '        return a > b',
    ].join('\n');
    expect(stripInnerBlankLines(src, 'python')).toBe(src);
  });
});

describe('countInnerBlankLines', () => {
  it('counts removed body blanks', () => {
    const src = 'func f() int {\n\ta := 1\n\n\treturn a\n}';
    expect(countInnerBlankLines(src, 'go')).toBe(1);
  });
});

describe('formatCompleteSource densifies bodies', () => {
  it('strips inner blanks after formatting Go', () => {
    const src = 'func f() int {\na:=1\n\nreturn a\n}';
    const out = formatCompleteSource(src, 'go');
    expect(out).not.toMatch(/\n\n/);
    expect(out).toContain('a := 1\n\treturn a');
  });
});
