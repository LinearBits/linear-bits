import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, homedir, loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPerfLabProgram, fitGrowth, parsePerfLabOutput, type PerfLabOutput } from './index';

/** A JDK that can both compile and run (macOS ships a /usr/bin/java stub without one). */
function findJdk(): { javac: string; java: string } | null {
  const bins = [
    process.env.PERF_LAB_JDK_BIN,
    join(homedir(), 'sdk/zulu15.29.15-ca-jdk15.0.2-macosx_aarch64/bin'),
    process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin') : undefined,
  ].filter((bin): bin is string => Boolean(bin));
  for (const bin of bins) {
    try {
      execFileSync(join(bin, 'javac'), ['-version'], { stdio: 'ignore' });
      execFileSync(join(bin, 'java'), ['-version'], { stdio: 'ignore' });
      return { javac: join(bin, 'javac'), java: join(bin, 'java') };
    } catch {
      // Try the next JDK location.
    }
  }
  return null;
}

const JDK = findJdk();

type LabRun = PerfLabOutput & { stderr: string };

/** Compile like the hosted sandbox, then hand `measure` a runner: a 32 MiB heap (128 MiB container). */
function withLab<T>(code: string, input: unknown, measure: (run: () => LabRun) => T): T {
  const build = buildPerfLabProgram(code, 'java', input);
  if (!build.ok) throw new Error(build.reason);
  const dir = mkdtempSync(join(tmpdir(), 'perf-lab-java-'));
  try {
    writeFileSync(join(dir, 'Main.java'), build.source);
    execFileSync(JDK!.javac, ['-nowarn', 'Main.java'], { cwd: dir, stdio: 'pipe' });
    return measure(() => {
      const run = spawnSync(JDK!.java, ['-Xmx32m', '-Xss512k', 'Main'], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 20_000,
      });
      if (run.error) throw run.error;
      if (run.status !== 0) throw new Error(`java exited ${run.status}: ${run.stderr.slice(-400)}`);
      return { ...parsePerfLabOutput(run.stdout), stderr: run.stderr };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runLab(code: string, input: unknown): LabRun {
  return withLab(code, input, (run) => run());
}

const GROWTH_RUNS = 5;

/**
 * Asserts an upper growth bound from real timings. Load from other processes
 * adds wall-clock time, and most of it to the longest calls at the top of the
 * ladder, so a busy machine bends a fit steeper than the code is. A bound is
 * therefore met once any of a few runs fits it; `check` must pass on every run.
 */
function expectFitWithin(
  code: string,
  input: unknown,
  bound: readonly string[],
  check: (out: LabRun) => void,
): void {
  let samples: LabRun['samples'] = [];
  const labels = withLab(code, input, (run) => {
    const seen: string[] = [];
    for (let attempt = 0; attempt < GROWTH_RUNS; attempt++) {
      const out = run();
      check(out);
      samples = out.samples;
      const label = fitGrowth(out.samples)?.label ?? 'no fit';
      seen.push(label);
      if (bound.includes(label)) break;
    }
    return seen;
  });
  const load = `load ${loadavg()[0]!.toFixed(1)} on ${cpus().length} CPUs`;
  const timings = samples.map(({ n, ns }) => `${n}:${ns}`).join(' ');
  expect(
    bound,
    `fits across ${labels.length} runs: ${labels.join(', ')} (${load}, ${JDK!.java}); last n:ns ${timings}`,
  ).toContain(labels.at(-1));
}

const TWO_SUM = { nums: [3, 2, 4], target: 6 };

// Real timings: a busy machine (a parallel compile sweep) can blur any fit.
describe.skipIf(!JDK)('perf lab java end-to-end', { retry: 2 }, () => {
  it('fits a hash-map two-sum as O(n) and still prints the example answer', () => {
    expectFitWithin(
      [
        'import java.util.*;',
        'class Solution {',
        '  public int[] twoSum(int[] nums, int target) {',
        '    Map<Integer, Integer> seen = new HashMap<>();',
        '    for (int i = 0; i < nums.length; i++) {',
        '      Integer at = seen.get(target - nums[i]);',
        '      if (at != null) return new int[]{at, i};',
        '      seen.put(nums[i], i);',
        '    }',
        '    return new int[0];',
        '  }',
        '}',
      ].join('\n'),
      TWO_SUM,
      ['O(n)'],
      (out) => {
        expect(['cap', 'budget']).toContain(out.stop);
        expect(out.cleanStdout).toBe('[1,2]\n');
        expect(out.samples.length).toBeGreaterThanOrEqual(8);
      },
    );
  }, 90_000);

  it('fits a nested-loop two-sum as O(n²)', () => {
    const out = runLab(
      [
        'class Solution {',
        '  public int[] twoSum(int[] nums, int target) {',
        '    for (int i = 0; i < nums.length; i++)',
        '      for (int j = i + 1; j < nums.length; j++)',
        '        if (nums[i] + nums[j] == target) return new int[]{i, j};',
        '    return new int[0];',
        '  }',
        '}',
      ].join('\n'),
      TWO_SUM,
    );
    expect(out.cleanStdout).toBe('[1,2]\n');
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(fitGrowth(out.samples)?.label).toBe('O(n²)');
  }, 60_000);

  it('fits a sort-then-scan solution as O(n log n) or O(n)', () => {
    expectFitWithin(
      [
        'import java.util.Arrays;',
        'class Solution {',
        '  public boolean containsDuplicate(int[] nums) {',
        '    Arrays.sort(nums);',
        '    for (int i = 1; i < nums.length; i++) if (nums[i] == nums[i - 1]) return true;',
        '    return false;',
        '  }',
        '}',
      ].join('\n'),
      { nums: [3, 1, 4, 2] },
      ['O(n)', 'O(n log n)'],
      (out) => expect(out.cleanStdout).toBe('false\n'),
    );
  }, 90_000);

  it('compiles and runs every supported parameter shape', () => {
    const out = runLab(
      [
        'import java.util.*;',
        'class Solution {',
        '  public long mix(List<Integer> a, String s, int[][] grid, char[][] board, long[] ls,',
        '      double[] ds, String[] words, List<String> names, List<List<Integer>> pairs,',
        '      char[] cs, int k, boolean flag) {',
        '    long total = a.size() + s.length() + ls.length + ds.length + words.length + names.size() + cs.length;',
        '    for (int[] row : grid) total += row.length;',
        '    for (char[] row : board) total += row.length;',
        '    for (List<Integer> pair : pairs) total += pair.size();',
        '    Collections.sort(a);',
        '    Arrays.sort(words);',
        '    return total + k + (flag ? 1 : 0);',
        '  }',
        '}',
      ].join('\n'),
      {
        a: [3, 1, 2],
        s: 'abc',
        grid: [
          [1, 2],
          [3, 4],
        ],
        board: [
          ['a', 'b'],
          ['c', 'd'],
        ],
        ls: [5, 6],
        ds: [0.5, 1.5],
        words: ['eat', 'tea'],
        names: ['x', 'y'],
        pairs: [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
        cs: 'hello',
        k: 2,
        flag: true,
      },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('36\n');
  }, 60_000);

  it('stops on a StackOverflowError and keeps the example output', () => {
    const out = runLab(
      [
        'class Solution {',
        '  public long total(int[] nums) { return sum(nums, 0); }',
        '  private long sum(int[] nums, int i) { return i == nums.length ? 0 : nums[i] + sum(nums, i + 1); }',
        '}',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.stop).toBe('error');
    expect(out.error).toMatch(/^StackOverflowError at n=\d+$/);
    expect(out.samples.length).toBeGreaterThanOrEqual(1);
    expect(out.cleanStdout).toBe('6\n');
  }, 60_000);

  it('silences learner prints during the lab only', () => {
    const out = runLab(
      [
        'class Solution {',
        '  public int count(int[] nums) {',
        '    System.out.println("visiting " + nums.length);',
        '    return nums.length;',
        '  }',
        '}',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('visiting 3\n3\n');
  }, 60_000);

  it('grows sorted coins upward, so Coin Change never sees a negative coin', () => {
    const out = runLab(
      [
        'import java.util.Arrays;',
        'class Solution {',
        '  public int coinChange(int[] coins, int amount) {',
        '    int[] dp = new int[amount + 1];',
        '    Arrays.fill(dp, amount + 1);',
        '    dp[0] = 0;',
        '    for (int i = 1; i <= amount; i++)',
        '      for (int c : coins) if (c <= i) dp[i] = Math.min(dp[i], dp[i - c] + 1);',
        '    return dp[amount] > amount ? -1 : dp[amount];',
        '  }',
        '}',
      ].join('\n'),
      { coins: [1, 2, 5], amount: 11 },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('3\n');
  }, 60_000);

  it('keeps a duplicate-heavy example from exiting early, so a hash scan reads as O(n)', () => {
    expectFitWithin(
      [
        'import java.util.*;',
        'class Solution {',
        '  public boolean containsDuplicate(int[] nums) {',
        '    Set<Integer> seen = new HashSet<>();',
        '    for (int x : nums) if (!seen.add(x)) return true;',
        '    return false;',
        '  }',
        '}',
      ].join('\n'),
      { nums: [1, 2, 3, 1] },
      ['O(n)'],
      (out) => {
        expect(out.cleanStdout).toBe('true\n');
        expect(out.samples.at(-1)!.n).toBeGreaterThanOrEqual(1 << 14);
      },
    );
  }, 90_000);

  it('times the entry beside a same-name helper and reads markers through a saved System.out', () => {
    const out = runLab(
      [
        'class Solution {',
        '  static final java.io.PrintStream OUT = System.out;',
        '  public long total(int[] nums) {',
        '    if (nums.length >= 4096) OUT.print(".");',
        '    return total(nums, 0);',
        '  }',
        '  private long total(int[] nums, int from) {',
        '    long s = 0;',
        '    for (int i = from; i < nums.length; i++) s += nums[i];',
        '    return s;',
        '  }',
        '}',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    // Small derived values, so a failure never pretty-prints the whole dot stream.
    expect(out.cleanStdout.startsWith('..')).toBe(true);
    expect(out.cleanStdout.replace(/\./g, '')).toBe('6\n');
  }, 60_000);

  it('mutes System.err while timing', () => {
    const out = runLab(
      [
        'class Solution {',
        '  public long total(int[] nums) {',
        '    System.err.println("dbg " + nums.length);',
        '    long s = 0;',
        '    for (int x : nums) s += x;',
        '    return s;',
        '  }',
        '}',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.error).toBeUndefined();
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    expect(out.cleanStdout).toBe('6\n');
    expect(out.stderr).toBe('dbg 3\n');
  }, 60_000);
});
