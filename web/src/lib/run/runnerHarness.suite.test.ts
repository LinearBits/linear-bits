import { describe, expect, it } from 'vitest';
import { suiteCaseMarker } from './harness/suiteMarkers';
import { buildRunnableProgram, buildRunnableSuiteProgram } from './runnerHarness';

const GO_CODE = 'func search(nums []int, target int) int { return target }';
const INPUTS = [
  { nums: [1, 3, 9], target: 9 },
  { nums: [2, 4], target: 4 },
];

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('buildRunnableSuiteProgram', () => {
  it('emits ONE Go program with one main and one case function per input', () => {
    const result = buildRunnableSuiteProgram(GO_CODE, 'go', INPUTS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { source } = result.program;
    expect(occurrences(source, 'func main() {')).toBe(1);
    expect(occurrences(source, 'func search(')).toBe(1);
    expect(source).toContain('func __runnerSuiteCase0() {');
    expect(source).toContain('func __runnerSuiteCase1() {');
    expect(source).toContain('__runnerSuiteRun(__runnerSuiteCase0)');
    expect(source).toContain('__runner_os.MkdirTemp');
    expect(source).toContain('panic("runner suite isolation mkdir failed: " + err.Error())');
    expect(source).not.toContain('{ run(); return }');
    expect(source).toContain('__runner_reflect.Ptr');
    expect(source).not.toContain('__runner_reflect.Pointer');
    expect(source).toContain('search([]int{1, 3, 9}, 9)');
    expect(source).toContain('search([]int{2, 4}, 4)');
    for (const index of [0, 1]) {
      expect(source).toContain(JSON.stringify(suiteCaseMarker(index, 'BEGIN')));
      expect(source).toContain(JSON.stringify(suiteCaseMarker(index, 'END')));
    }
    expect(result.program.stdin).toBe('');
  });

  it('keeps cycle and plain linked-list cases in one Go suite', () => {
    const code = [
      'type ListNode struct {',
      '\tVal  int',
      '\tNext *ListNode',
      '}',
      '',
      'func hasCycle(head *ListNode) bool { return head != nil }',
    ].join('\n');
    const result = buildRunnableSuiteProgram(
      code,
      'go',
      [
        { values: [3, 2, 0, 4], loopAt: 1 },
        { values: [1, 2, 3], loopAt: -1 },
      ],
      'linked-list-cycle',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { source } = result.program;
    expect(occurrences(source, 'func __runnerBuildList(')).toBe(1);
    expect(source).toContain('__runnerBuildList([]int{3, 2, 0, 4}, 1)');
    expect(source).toContain('__runnerBuildList([]int{1, 2, 3}, -1)');
  });

  it('stores the harness shared by Python case sources once', () => {
    const code = 'def search(nums, target):\n    return target\n';
    const many = Array.from({ length: 6 }, (_, index) => ({ nums: [index, 9], target: index }));
    const single = buildRunnableProgram(code, 'python', many[0]);
    const suite = buildRunnableSuiteProgram(code, 'python', many);
    expect(single.ok && suite.ok).toBe(true);
    if (!single.ok || !suite.ok) return;
    expect(suite.program.source).toContain('__runner_suite["head"] + __runner_middle');
    // Six copies of the harness would be six times one program.
    expect(suite.program.source.length).toBeLessThan(single.program.source.length * 2);
  });

  it('falls back for Go solutions that define their own main (stdin-driven)', () => {
    const result = buildRunnableSuiteProgram('package demo\nfunc main() {}', 'go', INPUTS);
    expect(result.ok).toBe(false);
  });

  it('emits a Python suite that execs each case source and survives exceptions', () => {
    const result = buildRunnableSuiteProgram(
      'def search(nums, target):\n    return target\n',
      'python',
      INPUTS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { source } = result.program;
    expect(source).toContain('__runner_suite_sources');
    expect(source).toContain('except BaseException:');
    // Inside the case's own stdout markers, or the traceback is attributed to no
    // case at all and the row reads "Wrong answer · Actual: No output".
    expect(source).toContain('__runner_traceback.print_exc(file=__runner_sys.stdout)');
    expect(source).toContain('import sys as __runner_sys');
    expect(source).toContain('__runner_tempfile.mkdtemp');
    expect(source).toContain('__runner_shutil.rmtree');
    // Embedded per-case sources carry the node/bytes serializer with them.
    expect(source).toContain('__runner_serialize');
    // Both cases' argument literals ride inside the embedded per-case sources.
    expect(source).toContain('[1,3,9]');
    expect(source).toContain('[2,4]');
    expect(result.program.stdin).toBe('');
  });

  it('falls back for Python solutions with their own __main__ entrypoint', () => {
    const result = buildRunnableSuiteProgram(
      'def search(nums, target):\n    return target\n\nif __name__ == "__main__":\n    pass\n',
      'python',
      INPUTS,
    );
    expect(result.ok).toBe(false);
  });

  it('emits a JavaScript suite that awaits cases in order and logs errors without stopping', () => {
    const result = buildRunnableSuiteProgram(
      'function search(nums, target) { return target; }',
      'javascript',
      INPUTS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { source } = result.program;
    expect(occurrences(source, 'function search(')).toBe(1);
    expect(source).toContain('const __runnerSuiteArgs = JSON.parse(');
    expect(source).toContain('[[1,3,9],9],[[2,4],4]');
    expect(source).toContain('await search(...__runnerArgs)');
    expect(source).toContain('catch (__runnerError)');
    expect(source).toContain(
      'console.log((__runnerError && __runnerError.stack) || String(__runnerError))',
    );
    expect(source).not.toContain('console.error(__runnerError)');
  });

  it('casts TypeScript suite arguments per parameter like the single-case harness', () => {
    const result = buildRunnableSuiteProgram(
      'function search(nums: number[], target: number): number { return target; }',
      'typescript',
      INPUTS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain(
      'search(__runnerArgs[0] as any, __runnerArgs[1] as any)',
    );
  });

  it('falls back when script suite cases resolve to different entry functions', () => {
    const code = [
      'function search(nums, target) { return target; }',
      'function reverse(s) { return s; }',
    ].join('\n');
    const result = buildRunnableSuiteProgram(code, 'javascript', [
      { nums: [1], target: 1 },
      { s: 'abc' },
    ]);
    expect(result.ok).toBe(false);
  });

  it('emits ONE Java class Main with per-case methods guarded by Throwable catches', () => {
    const result = buildRunnableSuiteProgram(
      [
        'import java.util.Arrays;',
        'class Solution { int search(int[] nums, int target) { return target; } }',
      ].join('\n'),
      'java',
      INPUTS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { source } = result.program;
    expect(occurrences(source, 'public class Main {')).toBe(1);
    expect(occurrences(source, 'public static void main(String[] args)')).toBe(1);
    expect(source).toContain('static void __runnerSuiteCase0() throws Exception {');
    expect(source).toContain('static void __runnerSuiteCase1() throws Exception {');
    expect(source).toContain('catch (Throwable __runnerThrown)');
    expect(source).toContain('__runnerThrown.printStackTrace(System.out)');
    expect(source).toContain('new int[]{1, 3, 9}');
    expect(source).toContain('new int[]{2, 4}');
    expect(source).toContain(JSON.stringify(suiteCaseMarker(1, 'END')));
    expect(source.indexOf('import java.util.Arrays;')).toBeLessThan(
      source.indexOf('public class Main'),
    );
    expect(source.indexOf('public class Main')).toBeLessThan(source.indexOf('class Solution'));
  });

  it('propagates per-case build errors instead of emitting a suite', () => {
    const result = buildRunnableSuiteProgram('const x = 1;', 'javascript', INPUTS);
    expect(result.ok).toBe(false);
  });

  it('rejects empty suites and unsupported languages', () => {
    expect(buildRunnableSuiteProgram(GO_CODE, 'go', []).ok).toBe(false);
    expect(buildRunnableSuiteProgram(GO_CODE, 'rust', INPUTS).ok).toBe(false);
  });

  it('constructs the outer Python class when a nested class defines __init__', () => {
    const result = buildRunnableSuiteProgram(
      [
        'class MinStack:',
        '    class _Node:',
        '        def __init__(self, val, min_, nxt):',
        '            self.val = val',
        '    def __init__(self):',
        '        self.top = None',
        '    def push(self, val):',
        '        self.top = val',
        '    def min(self):',
        '        return 0',
      ].join('\n'),
      'python',
      [{ ops: [['push', 1], ['min']] }],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const at = result.program.source.indexOf('__runner_init_args = ');
    expect(at).toBeGreaterThan(-1);
    const initCall = result.program.source.slice(at, at + 220);
    expect(initCall).toContain(', [])');
    expect(initCall).not.toContain('min_');
    expect(result.program.source).toContain('MinStack(*__runner_init_args)');
  });
});
