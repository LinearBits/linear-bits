import { describe, expect, it } from 'vitest';
import {
  DEBUG_STEP_CAP,
  debugTraceSupported,
  extractDebugTrace,
  instrumentDebugSource,
} from './debugTrace';
import { buildRunnableProgram } from './runnerHarness';

const GO_TWO_SUM = [
  'func twoSum(nums []int, target int) []int {',
  '\tseen := make(map[int]int)',
  '\tfor index, value := range nums {',
  '\t\tneed := target - value',
  '\t\tif at, ok := seen[need]; ok {',
  '\t\t\treturn []int{at, index}',
  '\t\t}',
  '\t\tseen[value] = index',
  '\t}',
  '\treturn nil',
  '}',
].join('\n');

const JS_TWO_SUM = [
  'function twoSum(nums, target) {',
  '  const seen = new Map();',
  '  for (let index = 0; index < nums.length; index += 1) {',
  '    const need = target - nums[index];',
  '    if (seen.has(need)) {',
  '      return [seen.get(need), index];',
  '    }',
  '    seen.set(nums[index], index);',
  '  }',
  '  return [];',
  '}',
].join('\n');

describe('debugTraceSupported', () => {
  it('supports go, javascript, typescript, python, and java aliases', () => {
    expect(debugTraceSupported('go')).toBe(true);
    expect(debugTraceSupported('golang')).toBe(true);
    expect(debugTraceSupported('js')).toBe(true);
    expect(debugTraceSupported('ts')).toBe(true);
    expect(debugTraceSupported('py')).toBe(true);
    expect(debugTraceSupported('java')).toBe(true);
    expect(debugTraceSupported('ruby')).toBe(false);
    expect(debugTraceSupported(undefined)).toBe(false);
  });
});

describe('instrumentDebugSource · go', () => {
  it('inserts snapshots after statements with original line numbers', () => {
    const result = instrumentDebugSource(GO_TWO_SUM, 'go', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { code } = result.instrumented;
    expect(code).toContain('__runnerDbg(1, "nums", nums, "target", target)');
    expect(code).toContain('__runnerDbg(2, "nums", nums, "target", target, "seen", seen)');
    // Loop header snapshot runs inside the block and sees the loop variables.
    expect(code).toContain('"index", index, "value", value');
    // need is declared inside the loop and visible afterwards.
    expect(code).toContain('"need", need');
    expect(code).toContain('var __runnerDbgN int');
    expect(code).toContain('func __runnerDbg(');
  });

  it('snapshots before return statements', () => {
    const result = instrumentDebugSource(GO_TWO_SUM, 'go', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const returnIndex = lines.findIndex((line) => line.includes('return nil'));
    expect(lines[returnIndex - 1]).toContain('__runnerDbg(10,');
  });

  it('tracks an unformatted `x:= 5` declaration instead of reading it as a label', () => {
    const code = ['func f(n int) int {', '\tbest:= n', '\treturn best', '}'].join('\n');
    const result = instrumentDebugSource(code, 'go', 'f');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('__runnerDbg(2, "n", n, "best", best)');
  });

  it('snapshots before a trailing panic so the body still terminates', () => {
    const code = [
      'func find(a []int) int {',
      '\tfor i := range a {',
      '\t\treturn i',
      '\t}',
      '\tpanic("unreachable")',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'find');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const panicAt = lines.findIndex((line) => line.includes('panic("unreachable")'));
    expect(lines[panicAt - 1]).toContain('__runnerDbg(5,');
    expect(lines[panicAt + 1]).toBe('}');
  });

  it('drops loop-scoped variables after the loop closes', () => {
    const result = instrumentDebugSource(GO_TWO_SUM, 'go', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const finalSnapshot = lines.find((line) => line.includes('__runnerDbg(10,'));
    expect(finalSnapshot).toBeDefined();
    expect(finalSnapshot).not.toContain('"index"');
    expect(finalSnapshot).toContain('"seen", seen');
  });

  it('refuses func main entrypoints', () => {
    const result = instrumentDebugSource('func main() {\n\tx := 1\n\t_ = x\n}', 'go', 'main');
    expect(result.ok).toBe(false);
  });

  it('refuses functions it cannot find', () => {
    const result = instrumentDebugSource(GO_TWO_SUM, 'go', 'missing');
    expect(result.ok).toBe(false);
  });

  it('suppresses snapshots inside closures and composite literals', () => {
    const code = [
      'func build(n int) []int {',
      '\tout := []int{',
      '\t\t1,',
      '\t\t2,',
      '\t}',
      '\tgrow := func(v int) int {',
      '\t\tinner := v + 1',
      '\t\treturn inner',
      '\t}',
      '\tout = append(out, grow(n))',
      '\treturn out',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'build');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).not.toContain('"inner", inner');
    expect(result.instrumented.code).toContain('"out", out');
  });

  it("does not invent parameters from a func-typed parameter's own arguments", () => {
    const code = [
      'func pick(nums []int, less func(a, b int) bool) int {',
      '\tbest := nums[0]',
      '\treturn best',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'pick');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // A naive comma split captured a phantom `b`, which fails to compile.
    expect(result.instrumented.code).toContain('__runnerDbg(1, "nums", nums, "less", less)');
    expect(result.instrumented.code).not.toContain('"b", b');
  });

  it('ignores braces inside string literals', () => {
    const code = ['func label(n int) string {', '\tprefix := "{"', '\treturn prefix', '}'].join(
      '\n',
    );
    const result = instrumentDebugSource(code, 'go', 'label');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('"prefix", prefix');
  });
});

describe('instrumentDebugSource · javascript', () => {
  it('shows Map and Set contents instead of {}', () => {
    const code = [
      'function twoSum(nums, target) {',
      '  const seen = new Map();',
      '  const used = new Set();',
      '  for (let i = 0; i < nums.length; i++) {',
      '    seen.set(nums[i], i);',
      '    used.add(nums[i]);',
      '  }',
      '  return [seen.size, used.size];',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'javascript', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const logged: string[] = [];
    const runner = new Function(
      'console',
      `${result.instrumented.code}\nreturn twoSum([2, 7], 9);`,
    );
    runner({ log: (line: string) => logged.push(line) });
    const last = extractDebugTrace(logged.join('\n')).steps.at(-1);
    // JSON.stringify turns a Map or Set into {}, so the trace showed both empty.
    expect(last?.vars.seen).toEqual({ '2': 0, '7': 1 });
    expect(last?.vars.used).toEqual([2, 7]);
  });

  it('produces a runnable trace when executed', () => {
    const result = instrumentDebugSource(JS_TWO_SUM, 'javascript', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const logged: string[] = [];
    const runner = new Function(
      'console',
      `${result.instrumented.code}\nreturn twoSum([2, 7, 11, 15], 9);`,
    );
    const value = runner({ log: (line: string) => logged.push(line) }) as number[];
    expect(value).toEqual([0, 1]);
    const trace = extractDebugTrace(logged.join('\n'));
    expect(trace.truncated).toBe(false);
    expect(trace.steps.length).toBeGreaterThan(3);
    expect(trace.steps[0]?.line).toBe(1);
    expect(trace.steps[0]?.vars).toMatchObject({ nums: [2, 7, 11, 15], target: 9 });
    const needStep = trace.steps.find((step) => 'need' in step.vars);
    expect(needStep?.vars.need).toBe(7);
  });

  it('caps runaway loops at the step limit', () => {
    const code = [
      'function spin(n) {',
      '  let total = 0;',
      '  for (let i = 0; i < n; i += 1) {',
      '    total += i;',
      '  }',
      '  return total;',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'javascript', 'spin');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const logged: string[] = [];
    const runner = new Function('console', `${result.instrumented.code}\nreturn spin(5000);`);
    runner({ log: (line: string) => logged.push(line) });
    const trace = extractDebugTrace(logged.join('\n'));
    expect(trace.truncated).toBe(true);
    expect(trace.steps).toHaveLength(DEBUG_STEP_CAP);
  });

  it('bails on template literals instead of producing broken code', () => {
    const code = 'function greet(name) {\n  const msg = `hi ${name}`;\n  return msg;\n}';
    const result = instrumentDebugSource(code, 'javascript', 'greet');
    expect(result.ok).toBe(false);
  });

  it('captures destructured declarations', () => {
    const code = [
      'function swap(nums) {',
      '  const [first, second] = nums;',
      '  return [second, first];',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'javascript', 'swap');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const logged: string[] = [];
    const runner = new Function('console', `${result.instrumented.code}\nreturn swap([1, 2]);`);
    expect(runner({ log: (line: string) => logged.push(line) })).toEqual([2, 1]);
    const trace = extractDebugTrace(logged.join('\n'));
    const step = trace.steps.find((item) => 'first' in item.vars);
    expect(step?.vars).toMatchObject({ first: 1, second: 2 });
  });

  it('traces typed TypeScript parameters, still refusing real destructuring', () => {
    const typed = [
      'function solve(nums: number[], index: Map<string, number>, limit?: number): number {',
      '  const total = nums.length;',
      '  return total;',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(typed, 'typescript', 'solve');
    // `number[]` used to read as a destructured parameter and blocked tracing.
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('__runnerDbg(1, { nums, index, limit });');
    const arrow = instrumentDebugSource(
      'function sortBy(items: number[], cmp = (a: number, b: number) => a - b, k = 2): number {\n  return k;\n}',
      'typescript',
      'sortBy',
    );
    expect(arrow.ok && arrow.instrumented.code).toContain('__runnerDbg(1, { items, cmp, k });');
    const destructured = instrumentDebugSource(
      'function f({ a, b }: Pair): number {\n  return a;\n}',
      'typescript',
      'f',
    );
    expect(destructured.ok).toBe(false);
  });

  it('types the helper for typescript sources', () => {
    const result = instrumentDebugSource(JS_TWO_SUM, 'typescript', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('line: number');
  });
});

describe('instrumentDebugSource · python', () => {
  it('wraps the entry function with a settrace tracer', () => {
    const code = 'def two_sum(nums, target):\n    seen = {}\n    return []\n';
    const result = instrumentDebugSource(code, 'python', 'two_sum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('sys.settrace(__tracer)');
    expect(result.instrumented.code).toContain('two_sum = __runner_debug_wrap(two_sum)');
    expect(result.instrumented.lineOffset).toBe(0);
  });

  it('offsets line numbers when the draft opens with blank lines', () => {
    const code = '\n\ndef solve(n):\n    return n\n';
    const result = instrumentDebugSource(code, 'python', 'solve');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.lineOffset).toBe(2);
  });

  it('refuses class methods', () => {
    const result = instrumentDebugSource('class Solution:\n    pass\n', 'python', 'Solution.solve');
    expect(result.ok).toBe(false);
  });
});

describe('extractDebugTrace', () => {
  it('splits trace lines from program output', () => {
    const stdout = [
      '__DBG__{"l":2,"v":{"x":1}}',
      'hello',
      '__DBG__{"l":3,"v":{"x":2}}',
      '[0,1]',
    ].join('\n');
    const trace = extractDebugTrace(stdout);
    expect(trace.steps).toEqual([
      { line: 2, vars: { x: 1 } },
      { line: 3, vars: { x: 2 } },
    ]);
    expect(trace.cleanStdout).toBe('hello\n[0,1]');
    expect(trace.truncated).toBe(false);
  });

  it('applies the line offset and flags truncation', () => {
    const stdout = ['__DBG__{"l":5,"v":{}}', '__DBGCAP__'].join('\n');
    const trace = extractDebugTrace(stdout, 2);
    expect(trace.steps[0]?.line).toBe(7);
    expect(trace.truncated).toBe(true);
  });

  it('treats malformed sentinel lines as program output', () => {
    const trace = extractDebugTrace('__DBG__{oops');
    expect(trace.steps).toHaveLength(0);
    expect(trace.cleanStdout).toBe('__DBG__{oops');
  });
});

describe('instrumentDebugSource · review-hardened go cases', () => {
  it('keeps unnamed multi-value return types out of the captured params', () => {
    const code = [
      'func minMax(nums []int) (int, int) {',
      '\tlo := nums[0]',
      '\thi := nums[0]',
      '\treturn lo, hi',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'minMax');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).not.toContain('"int", int');
    expect(result.instrumented.code).toContain('__runnerDbg(1, "nums", nums)');
  });

  it('never splices a snapshot into a statement continued after a trailing operator', () => {
    const code = [
      'func add(left int, right int) int {',
      '\tsum := left +',
      '\t\tright',
      '\tsum = sum * 2',
      '\treturn sum',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'add');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const opIndex = lines.findIndex((line) => line.includes('left +'));
    expect(lines[opIndex + 1]).toContain('right');
    // The completed statement afterwards still snapshots with sum in scope.
    expect(result.instrumented.code).toContain('"sum", sum');
  });

  it('bails on multi-line if conditions instead of breaking them', () => {
    const code = [
      'func dedup(nums []int) int {',
      '\tcount := 0',
      '\tfor i := range nums {',
      '\t\tif i == 0 ||',
      '\t\t\tnums[i] != nums[i-1] {',
      '\t\t\tcount++',
      '\t\t}',
      '\t}',
      '\treturn count',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'dedup');
    expect(result.ok).toBe(false);
  });

  it('bails on composite literals inside for headers', () => {
    const code = [
      'func greetAll(prefix string) int {',
      '\ttotal := 0',
      '\tfor _, name := range []string{',
      '\t\t"alice",',
      '\t} {',
      '\t\ttotal += len(name)',
      '\t}',
      '\treturn total',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'greetAll');
    expect(result.ok).toBe(false);
  });

  it('handles same-line labeled loops without silencing the body', () => {
    const code = [
      'func firstPair(nums []int) int {',
      '\tfound := -1',
      'outer:\tfor i := range nums {',
      '\t\tfound = i',
      '\t\tbreak outer',
      '\t}',
      '\treturn found',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'go', 'firstPair');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The loop body still snapshots, with the loop variable registered.
    expect(result.instrumented.code).toContain('"i", i');
  });
});

describe('instrumentDebugSource · review-hardened script cases', () => {
  const runInstrumented = (code: string, call: string): { value: unknown; logged: string[] } => {
    const result = instrumentDebugSource(
      code,
      'javascript',
      code.match(/function (\w+)/)?.[1] ?? '',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('instrumentation failed');
    const logged: string[] = [];
    const runner = new Function('console', `${result.instrumented.code}\nreturn ${call};`);
    const value = runner({ log: (line: string) => logged.push(line) }) as unknown;
    return { value, logged };
  };

  it('blanks regex literals containing braces instead of corrupting scope tracking', () => {
    const code = [
      'function countBraces(text) {',
      '  const re = /[{}]/g;',
      '  let count = 0;',
      '  if (re.test(text)) {',
      '    count = 1;',
      '  }',
      '  return count;',
      '}',
    ].join('\n');
    const { value, logged } = runInstrumented(code, 'countBraces("a{b}c")');
    expect(value).toBe(1);
    const trace = extractDebugTrace(logged.join('\n'));
    expect(trace.steps.at(-1)?.line).toBe(7);
  });

  it('keeps brace-less if bodies conditional', () => {
    const code = ['function clamp(x) {', '  if (x < 0)', '    return 0;', '  return x;', '}'].join(
      '\n',
    );
    expect(runInstrumented(code, 'clamp(-5)').value).toBe(0);
    expect(runInstrumented(code, 'clamp(7)').value).toBe(7);
  });

  it('leaves labels attached to their loops', () => {
    const code = [
      'function firstEven(rows) {',
      '  let found = -1;',
      '  outer:',
      '  for (let i = 0; i < rows.length; i += 1) {',
      '    for (let j = 0; j < rows[i].length; j += 1) {',
      '      if (rows[i][j] % 2 === 0) {',
      '        found = rows[i][j];',
      '        break outer;',
      '      }',
      '    }',
      '  }',
      '  return found;',
      '}',
    ].join('\n');
    expect(runInstrumented(code, 'firstEven([[1, 3], [5, 4]])').value).toBe(4);
  });

  it('never splices into multi-line ternaries or method chains', () => {
    const code = [
      'function pick(flag, items) {',
      '  const chosen = flag',
      '    ? items[0]',
      '    : items[1];',
      '  const doubled = items',
      '    .map((n) => n * 2);',
      '  return [chosen, doubled[0]];',
      '}',
    ].join('\n');
    expect(runInstrumented(code, 'pick(true, [3, 4])').value).toEqual([3, 6]);
  });
});

const JAVA_TWO_SUM = [
  'class Solution {',
  '  public int[] twoSum(int[] nums, int target) {',
  '    java.util.Map<Integer, Integer> seen = new java.util.HashMap<>();',
  '    for (int index = 0; index < nums.length; index++) {',
  '      int need = target - nums[index];',
  '      if (seen.containsKey(need)) {',
  '        return new int[]{seen.get(need), index};',
  '      }',
  '      seen.put(nums[index], index);',
  '    }',
  '    return new int[0];',
  '  }',
  '}',
].join('\n');

describe('instrumentDebugSource · java', () => {
  it('inserts snapshots for params, declarations, loops, conditionals, and returns', () => {
    const result = instrumentDebugSource(JAVA_TWO_SUM, 'java', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { code, lineOffset } = result.instrumented;
    expect(lineOffset).toBe(0);
    expect(code).toContain('__RunnerDbg.snap(2, "nums", nums, "target", target);');
    // HashMap declaration with generic type arguments registers the name.
    expect(code).toContain('"seen", seen');
    // Loop-header variable is visible in the snapshot at the top of the loop body.
    expect(code).toContain('"index", index');
    expect(code).toContain('"need", need');
    expect(code).toContain('class __RunnerDbg');
    expect(code).toContain('__DBGCAP__');
  });

  it('snapshots before each return and drops loop-scoped names afterwards', () => {
    const result = instrumentDebugSource(JAVA_TWO_SUM, 'java', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const earlyReturn = lines.findIndex((line) => line.includes('return new int[]{'));
    expect(lines[earlyReturn - 1]).toContain('__RunnerDbg.snap(7,');
    expect(lines[earlyReturn - 1]).toContain('"need", need');
    const finalReturn = lines.findIndex((line) => line.includes('return new int[0];'));
    expect(lines[finalReturn - 1]).toContain('__RunnerDbg.snap(11,');
    expect(lines[finalReturn - 1]).not.toContain('"index"');
    expect(lines[finalReturn - 1]).not.toContain('"need"');
    expect(lines[finalReturn - 1]).toContain('"seen", seen');
  });

  it('keeps the harness entrypoint stable on the instrumented source', () => {
    const result = instrumentDebugSource(JAVA_TWO_SUM, 'java', 'twoSum');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const program = buildRunnableProgram(result.instrumented.code, 'java', {
      nums: [2, 7, 11, 15],
      target: 9,
    });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    expect(program.program.entrypoint).toBe('twoSum');
    expect(program.program.source).toContain('class __RunnerDbg');
  });

  it('scopes nested-loop variables to their blocks', () => {
    const code = [
      'class Solution {',
      '  int sumGrid(int[][] grid) {',
      '    int total = 0;',
      '    for (int row = 0; row < grid.length; row++) {',
      '      for (int col = 0; col < grid[row].length; col++) {',
      '        total += grid[row][col];',
      '      }',
      '    }',
      '    return total;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'sumGrid');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const instrumented = result.instrumented.code;
    expect(instrumented).toContain('"row", row, "col", col');
    expect(instrumented).toContain('__RunnerDbg.snap(9, "grid", grid, "total", total);');
  });

  it('defers uninitialized locals until their first assignment', () => {
    const code = [
      'class Solution {',
      '  int flag(int x) {',
      '    int best;',
      '    if (x > 0) {',
      '      best = x;',
      '    }',
      '    return x;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'flag');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const instrumented = result.instrumented.code;
    // Snapshot after the bare declaration must not reference `best` (definite assignment).
    expect(instrumented).toContain('__RunnerDbg.snap(3, "x", x);');
    // Once assigned inside the branch, it is captured there…
    expect(instrumented).toContain('__RunnerDbg.snap(5, "x", x, "best", best);');
    // …but the branch-scoped promotion never leaks past the closing brace.
    expect(instrumented).toContain('__RunnerDbg.snap(7, "x", x);');
  });

  it('does not promote a local assigned only inside a brace-less if body', () => {
    const code = [
      'class Solution {',
      '  int pick(int c) {',
      '    int x;',
      '    if (c > 0)',
      '      x = 1;',
      '    foo();',
      '    return c;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'pick');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const instrumented = result.instrumented.code;
    expect(instrumented).toContain('__RunnerDbg.snap(6, "c", c);');
    expect(instrumented).not.toContain('"x", x');
  });

  it('leaves brace-less if bodies conditional', () => {
    const code = [
      'class Solution {',
      '  int clamp(int x) {',
      '    if (x < 0)',
      '      return 0;',
      '    return x;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'clamp');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const guarded = lines.findIndex((line) => line.includes('return 0;'));
    // Nothing may sit between the brace-less header and its body statement.
    expect(lines[guarded - 1]).toContain('if (x < 0)');
    const fallthrough = lines.findIndex((line) => line.includes('return x;'));
    expect(lines[fallthrough - 1]).toContain('__RunnerDbg.snap(5, "x", x);');
  });

  it('never splices into multi-line chains, ternaries, or returns', () => {
    const code = [
      'class Solution {',
      '  int pick(int flag, int[] items) {',
      '    int chosen = flag > 0',
      '        ? items[0]',
      '        : items[1];',
      '    String label = String.valueOf(chosen)',
      '        .trim();',
      '    int sum = chosen;',
      '    return sum',
      '        + items.length;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'pick');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const lines = result.instrumented.code.split('\n');
    const ternaryArm = lines.findIndex((line) => line.includes('? items[0]'));
    expect(lines[ternaryArm + 1]).toContain(': items[1];');
    const chainHead = lines.findIndex((line) => line.includes('String.valueOf(chosen)'));
    expect(lines[chainHead + 1]).toContain('.trim();');
    // Completed chain snapshots with the declared name definitely assigned.
    expect(lines[chainHead + 2]).toContain('"label", label');
    // No unreachable snapshot after the multi-line return's final line.
    const returnTail = lines.findIndex((line) => line.includes('+ items.length;'));
    expect(returnTail).toBeGreaterThanOrEqual(0);
    expect(lines[returnTail + 1]?.trim()).toBe('}');
  });

  it('keeps switch bodies quiet instead of splicing between case labels', () => {
    const code = [
      'class Solution {',
      '  int pick(int x) {',
      '    int out = 0;',
      '    switch (x) {',
      '      case 1:',
      '        out = 1;',
      '        break;',
      '      default:',
      '        out = 2;',
      '    }',
      '    return out;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'pick');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).not.toContain('__RunnerDbg.snap(6,');
    expect(result.instrumented.code).toContain('__RunnerDbg.snap(11, "x", x, "out", out);');
  });

  it('suppresses snapshots inside lambdas and anonymous classes', () => {
    const code = [
      'class Solution {',
      '  int total(java.util.List<Integer> items) {',
      '    int[] sum = new int[1];',
      '    items.forEach(item -> {',
      '      sum[0] += item;',
      '    });',
      '    return sum[0];',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'total');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).not.toContain('__RunnerDbg.snap(5,');
    expect(result.instrumented.code).toContain('__RunnerDbg.snap(7, "items", items, "sum", sum);');
  });

  it('bails on text blocks, block comments, and multi-line headers', () => {
    const textBlock = [
      'class Solution {',
      '  String greet(String name) {',
      '    String s = """',
      '        hi""";',
      '    return s;',
      '  }',
      '}',
    ].join('\n');
    expect(instrumentDebugSource(textBlock, 'java', 'greet').ok).toBe(false);

    const blockComment = [
      'class Solution {',
      '  int id(int x) {',
      '    /* note */ int y = x;',
      '    return y;',
      '  }',
      '}',
    ].join('\n');
    expect(instrumentDebugSource(blockComment, 'java', 'id').ok).toBe(false);

    const splitHeader = [
      'class Solution {',
      '  int check(int a, int b) {',
      '    if (a == 0 ||',
      '        b == 1) {',
      '      return 1;',
      '    }',
      '    return 0;',
      '  }',
      '}',
    ].join('\n');
    expect(instrumentDebugSource(splitHeader, 'java', 'check').ok).toBe(false);
  });

  it('refuses methods it cannot find', () => {
    expect(instrumentDebugSource(JAVA_TWO_SUM, 'java', 'missing').ok).toBe(false);
    expect(instrumentDebugSource(JAVA_TWO_SUM, 'java', 'two sum').ok).toBe(false);
  });

  it('ignores call sites that merely mention the entrypoint name', () => {
    const code = [
      'class Solution {',
      '  int helper(int x) {',
      '    return solve(x);',
      '  }',
      '  int solve(int x) {',
      '    int doubled = x * 2;',
      '    return doubled;',
      '  }',
      '}',
    ].join('\n');
    const result = instrumentDebugSource(code, 'java', 'solve');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain('__RunnerDbg.snap(5, "x", x);');
    expect(result.instrumented.code).toContain('"doubled", doubled');
  });

  it('parses a java-shaped trace back into steps', () => {
    const stdout = [
      '__DBG__{"l":2,"v":{"nums":[2,7,11,15],"target":9}}',
      '__DBG__{"l":3,"v":{"nums":[2,7,11,15],"target":9,"seen":{}}}',
      '__DBG__{"l":5,"v":{"target":9,"index":0,"need":7,"seen":{"2":0}}}',
      '[0,1]',
    ].join('\n');
    const trace = extractDebugTrace(stdout);
    expect(trace.cleanStdout).toBe('[0,1]');
    expect(trace.truncated).toBe(false);
    expect(trace.steps).toHaveLength(3);
    expect(trace.steps[0]).toEqual({ line: 2, vars: { nums: [2, 7, 11, 15], target: 9 } });
    expect(trace.steps[2]?.vars).toMatchObject({ need: 7, seen: { '2': 0 } });
  });
});

describe('instrumentDebugSource · review-hardened python wrapper', () => {
  it('tolerates decorated entrypoints and recursion', () => {
    const result = instrumentDebugSource('def fib(n):\n    return n\n', 'python', 'fib');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instrumented.code).toContain("getattr(fn, '__code__', None)");
    expect(result.instrumented.code).toContain("state['active']");
  });
});

describe('extractDebugTrace with non-finite numbers', () => {
  it('keeps a step whose payload has a bare Infinity or NaN', () => {
    const trace = extractDebugTrace('__DBG__{"l": 3, "v": {"best": Infinity, "x": NaN}}\n42');
    expect(trace.steps).toHaveLength(1);
    expect(trace.steps[0]?.vars).toEqual({ best: 'Infinity', x: 'NaN' });
    expect(trace.cleanStdout).toBe('42');
  });
});
