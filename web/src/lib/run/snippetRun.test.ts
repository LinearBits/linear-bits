import { describe, expect, it } from 'vitest';
import { prepareSnippetRun, snippetUsesHarness } from './snippetRun';

describe('snippetUsesHarness', () => {
  it('detects Go and Java helpers without an entrypoint', () => {
    expect(snippetUsesHarness('func twoSum() {}', 'go')).toBe(true);
    expect(snippetUsesHarness('package main\nfunc main() {}', 'go')).toBe(false);
    expect(snippetUsesHarness('class S { int f() { return 1; } }', 'java')).toBe(true);
    expect(
      snippetUsesHarness('class Main { public static void main(String[] a) {} }', 'java'),
    ).toBe(false);
    expect(snippetUsesHarness('print(1)', 'python')).toBe(false);
  });
});

describe('prepareSnippetRun', () => {
  it('runs complete Go programs verbatim', () => {
    const source = 'package main\n\nfunc main() { println(1) }\n';
    const prepared = prepareSnippetRun(source, 'go', 'hello');
    expect(prepared).toEqual({ ok: true, code: source, stdin: 'hello', harnessed: false });
  });

  it('wraps Go helpers without func main using the shared harness', () => {
    const prepared = prepareSnippetRun(
      'func twoSum(numbers []int, target int) []int { return nil }',
      'go',
      '{"numbers":[2,7,11,15],"target":9}',
    );
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.harnessed).toBe(true);
    expect(prepared.entrypoint).toBe('twoSum');
    expect(prepared.code).toContain('package main');
    expect(prepared.code).toContain('func main()');
    expect(prepared.code).toContain('twoSum([]int{2, 7, 11, 15}, 9)');
  });

  it('rejects invalid JSON when a harness is required', () => {
    const prepared = prepareSnippetRun('func search(nums []int) int { return 0 }', 'go', '{');
    expect(prepared.ok).toBe(false);
    if (prepared.ok) return;
    expect(prepared.error).toMatch(/JSON/i);
  });

  it('wraps Java helpers without static void main', () => {
    const prepared = prepareSnippetRun(
      'class Solution {\n  public int[] twoSum(int[] numbers, int target) { return new int[]{1, 2}; }\n}',
      'java',
      '{"numbers":[2,7,11,15],"target":9}',
    );
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.harnessed).toBe(true);
    expect(prepared.code).toContain('public static void main');
    expect(prepared.code).toMatch(/twoSum\(/);
  });

  it('moves a complete Java Main before helper classes without adding a harness', () => {
    const prepared = prepareSnippetRun(
      [
        'import java.util.List;',
        'class Helper {}',
        'public class Main {',
        '  public static void main(String[] args) { System.out.println(7); }',
        '}',
      ].join('\n'),
      'java',
      '',
    );
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.harnessed).toBe(false);
    expect(prepared.code.indexOf('import java.util.List;')).toBeLessThan(
      prepared.code.indexOf('public class Main'),
    );
    expect(prepared.code.indexOf('public class Main')).toBeLessThan(
      prepared.code.indexOf('class Helper'),
    );
  });

  it('surfaces harness discovery failures instead of running a broken program', () => {
    const prepared = prepareSnippetRun('package main\nconst x = 1\n', 'go', '{}');
    expect(prepared.ok).toBe(false);
    if (prepared.ok) return;
    expect(prepared.error).toMatch(/No runnable Go function/i);
  });

  it('rejects empty function arguments for multi-param Java helpers', () => {
    const prepared = prepareSnippetRun(
      'class Solution {\n  public int maxSubarraySumK(int[] numbers, int k) { return numbers.length; }\n}',
      'java',
      '',
    );
    expect(prepared.ok).toBe(false);
    if (prepared.ok) return;
    expect(prepared.error).toMatch(/function arguments as JSON/i);
  });

  it('rejects empty function arguments for multi-param Go helpers', () => {
    const prepared = prepareSnippetRun(
      'func twoSum(numbers []int, target int) []int { return nil }',
      'go',
      '',
    );
    expect(prepared.ok).toBe(false);
    if (prepared.ok) return;
    expect(prepared.error).toMatch(/function arguments as JSON/i);
  });

  it('allows empty input for zero-arg harnessed helpers', () => {
    const go = prepareSnippetRun('func answer() int { return 7 }', 'go', '');
    expect(go.ok).toBe(true);
    const java = prepareSnippetRun(
      'class Solution { public int answer() { return 7; } }',
      'java',
      '',
    );
    expect(java.ok).toBe(true);
  });
});
