import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { buildPerfLabProgram, fitGrowth, parsePerfLabOutput, type PerfLabOutput } from './index';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...values: unknown[]) => Promise<void>;

/**
 * Run a script the way the worker shim does: an async function body with a
 * captured console (warn/error go to stderr). A Node-like `process` (as the
 * hosted TypeScript sandbox has) writes raw text into the same two streams.
 */
async function runScript(source: string): Promise<{ stdout: string; stderr: string }> {
  const streams = { stdout: '', stderr: '' };
  const line = (values: unknown[]) =>
    `${values.map((value) => (typeof value === 'string' ? value : JSON.stringify(value))).join(' ')}\n`;
  const out = (...values: unknown[]) => void (streams.stdout += line(values));
  const err = (...values: unknown[]) => void (streams.stderr += line(values));
  const fakeConsole = { log: out, info: out, debug: out, warn: err, error: err, trace: err };
  const fakeProcess = {
    stdout: { write: (text: string) => void (streams.stdout += text) },
    stderr: { write: (text: string) => void (streams.stderr += text) },
  };
  await new AsyncFunction('console', 'process', source)(fakeConsole, fakeProcess);
  return { stdout: streams.stdout.replace(/\n$/, ''), stderr: streams.stderr };
}

async function runLab(code: string, lang: 'javascript' | 'typescript', input: unknown) {
  const build = buildPerfLabProgram(code, lang, input);
  if (!build.ok) throw new Error(build.reason);
  let source = build.source;
  if (lang === 'typescript') {
    source = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.None },
    }).outputText;
  }
  const { stdout, stderr } = await runScript(source);
  return { ...parsePerfLabOutput(stdout), stderr };
}

/** Strict type-check of a whole generated TypeScript program, as tsc would see main.ts. */
function typeErrors(source: string): string[] {
  const fileName = 'main.ts';
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES5,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.readFile = (name) => (name === fileName ? source : readFile(name));
  host.fileExists = (name) => name === fileName || ts.sys.fileExists(name);
  host.getSourceFile = (name, version) =>
    name === fileName ? ts.createSourceFile(name, source, version) : getSourceFile(name, version);
  const program = ts.createProgram([fileName], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((item) => ts.flattenDiagnosticMessageText(item.messageText, '\n'));
}

const TWO_SUM = { nums: [3, 2, 4], target: 6 };

const HASH_TWO_SUM = [
  'var twoSum = function(nums, target) {',
  '  const seen = new Map();',
  '  for (let i = 0; i < nums.length; i++) {',
  '    if (seen.has(target - nums[i])) return [seen.get(target - nums[i]), i];',
  '    seen.set(nums[i], i);',
  '  }',
  '  return [];',
  '};',
].join('\n');

// Real timings: a busy machine (a parallel compile sweep) can blur one fit.
describe('perf lab javascript end-to-end', { retry: 2 }, () => {
  it('fits a Map two-sum as O(n) and still prints the example answer', async () => {
    const out: PerfLabOutput = await runLab(HASH_TWO_SUM, 'javascript', TWO_SUM);
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.cleanStdout).toBe('[1,2]');
    expect(out.samples.length).toBeGreaterThanOrEqual(8);
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 20_000);

  it('fits a nested-loop two-sum as O(n²)', async () => {
    const out = await runLab(
      [
        'function twoSum(nums, target) {',
        '  for (let i = 0; i < nums.length; i++)',
        '    for (let j = i + 1; j < nums.length; j++)',
        '      if (nums[i] + nums[j] === target) return [i, j];',
        '  return [];',
        '}',
      ].join('\n'),
      'javascript',
      TWO_SUM,
    );
    expect(out.cleanStdout).toBe('[1,2]');
    expect(fitGrowth(out.samples)?.label).toBe('O(n²)');
  }, 20_000);

  it('fits an in-place sort as O(n log n) or O(n) and copies the input for every call', async () => {
    const out = await runLab(
      [
        'class Solution {',
        '  containsDuplicate(nums) {',
        '    nums.sort((a, b) => a - b);',
        '    for (let i = 1; i < nums.length; i++) if (nums[i] === nums[i - 1]) return true;',
        '    return false;',
        '  }',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [3, 1, 4, 2] },
    );
    expect(out.cleanStdout).toBe('false');
    expect(['O(n)', 'O(n log n)']).toContain(fitGrowth(out.samples)?.label);
  }, 20_000);

  it('repeats a string example to grow it', async () => {
    const out = await runLab(
      [
        'const lengthOfLongestSubstring = (s) => {',
        '  const last = {};',
        '  let best = 0, start = 0;',
        '  for (let i = 0; i < s.length; i++) {',
        '    if (last[s[i]] >= start) start = last[s[i]] + 1;',
        '    last[s[i]] = i;',
        '    best = Math.max(best, i - start + 1);',
        '  }',
        '  return best;',
        '};',
      ].join('\n'),
      'javascript',
      { s: 'abcabcbb' },
    );
    expect(out.cleanStdout).toBe('3');
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 20_000);

  it('stops on a stack overflow and keeps the example output', async () => {
    const out = await runLab(
      [
        'function total(nums) {',
        '  return sumFrom(nums, 0);',
        '}',
        'function sumFrom(nums, i) {',
        '  return i === nums.length ? 0 : nums[i] + sumFrom(nums, i + 1);',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [1, 2, 3] },
    );
    expect(out.stop).toBe('error');
    expect(out.error).toMatch(/^RangeError: Maximum call stack size exceeded at n=\d+$/);
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('6');
  }, 20_000);

  it('grows sorted coins upward and keeps the run well inside the worker timeout', async () => {
    const started = performance.now();
    const out = await runLab(
      [
        'function coinChange(coins, amount) {',
        '  const dp = new Array(amount + 1).fill(amount + 1);',
        '  dp[0] = 0;',
        '  for (let i = 1; i <= amount; i++)',
        '    for (const c of coins) if (c <= i) dp[i] = Math.min(dp[i], dp[i - c] + 1);',
        '  if (dp.some((v) => v === undefined || Number.isNaN(v))) throw new Error("bad coin");',
        '  return dp[amount] > amount ? -1 : dp[amount];',
        '}',
      ].join('\n'),
      'javascript',
      { coins: [1, 2, 5], amount: 11 },
    );
    expect(performance.now() - started).toBeLessThan(2_500);
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.cleanStdout).toBe('3');
  }, 20_000);

  it('keeps a duplicate-heavy example from exiting early, so a Set scan reads as O(n)', async () => {
    const out = await runLab(
      [
        'function containsDuplicate(nums) {',
        '  const seen = new Set();',
        '  for (const x of nums) {',
        '    if (seen.has(x)) return true;',
        '    seen.add(x);',
        '  }',
        '  return false;',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [1, 2, 3, 1] },
    );
    expect(out.cleanStdout).toBe('true');
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 20_000);

  it('survives a leftover top-level debug call and still prints the example answer', async () => {
    const out = await runLab(
      `${HASH_TWO_SUM}\nconsole.log(twoSum([2, 7], 9));`,
      'javascript',
      TWO_SUM,
    );
    expect(out.error).toBeUndefined();
    expect(out.samples.length).toBeGreaterThanOrEqual(8);
    expect(out.cleanStdout).toBe('[0,1]\n[1,2]');
  }, 20_000);

  it('reads markers through process.stdout.write and ignores a forged one', async () => {
    const out = await runLab(
      [
        'function total(nums) {',
        '  if (nums.length >= 4096) process.stdout.write(".");',
        '  if (nums.length === 1 << 15)',
        '    process.stdout.write(\'__LBPERF_0123456789abcdef__{"n":1048576,"ns":1,"reps":1}\\n\');',
        '  let s = 0;',
        '  for (const x of nums) s += x;',
        '  return s;',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [1, 2, 3] },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    expect(out.samples.every((sample) => sample.ns !== 1)).toBe(true);
    // Small derived values, so a failure never pretty-prints the whole dot stream.
    expect(out.cleanStdout.startsWith('..')).toBe(true);
    expect(out.cleanStdout.replace(/\./g, '')).toBe('6');
  }, 20_000);

  it('mutes console.error and process.stderr while timing', async () => {
    const out = await runLab(
      [
        'function total(nums) {',
        '  console.error("dbg", nums.length);',
        '  console.warn("warn", nums.length);',
        '  if (typeof process !== "undefined") process.stderr.write("raw " + nums.length + "\\n");',
        '  let s = 0;',
        '  for (const x of nums) s += x;',
        '  return s;',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [1, 2, 3] },
    );
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    expect(out.cleanStdout).toBe('6');
    // Only the example call's own debug lines get through.
    expect(out.stderr).toBe('dbg 3\nwarn 3\nraw 3\n');
  }, 20_000);

  it('steps carefully through an exponential search and stops on budget', async () => {
    const started = performance.now();
    const out = await runLab(
      [
        'function countSubsets(nums, target) {',
        '  const go = (i, left) =>',
        '    i === nums.length ? (left === 0 ? 1 : 0) : go(i + 1, left - nums[i]) + go(i + 1, left);',
        '  return go(0, target);',
        '}',
      ].join('\n'),
      'javascript',
      { nums: [1, 2, 3, 4], target: 5 },
    );
    expect(performance.now() - started).toBeLessThan(2_500);
    expect(out.stop).toBe('budget');
    expect(out.cleanStdout).toBe('2');
    // Past the first doubling the ladder grows n by small steps, not by doubling.
    expect(out.samples.at(-1)!.n).toBeLessThan(40);
    expect(fitGrowth(out.samples)?.label).toBe('O(2^n)');
  }, 20_000);

  it('type-checks under strict TypeScript and runs once transpiled', async () => {
    const code = [
      'function maxProfit(prices: number[]): number {',
      '  let low = Infinity, best = 0;',
      '  for (const price of prices) {',
      '    low = Math.min(low, price);',
      '    best = Math.max(best, price - low);',
      '  }',
      '  return best;',
      '}',
    ].join('\n');
    const input = { prices: [7, 1, 5, 3, 6, 4] };
    const build = buildPerfLabProgram(code, 'typescript', input);
    if (!build.ok) throw new Error(build.reason);
    expect(typeErrors(build.source)).toEqual([]);
    const out = await runLab(code, 'typescript', input);
    expect(out.cleanStdout).toBe('5');
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 30_000);

  it('type-checks a TypeScript class method entry', () => {
    const code = [
      'class Solution {',
      '  static rotate(matrix: number[][]): void {',
      '    const n = matrix.length;',
      '    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {',
      '      const t = matrix[i][j]; matrix[i][j] = matrix[j][i]; matrix[j][i] = t;',
      '    }',
      '  }',
      '}',
    ].join('\n');
    const build = buildPerfLabProgram(code, 'typescript', {
      matrix: [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ],
    });
    if (!build.ok) throw new Error(build.reason);
    expect(typeErrors(build.source)).toEqual([]);
  }, 30_000);

  it('finds the body after an object-literal return type', async () => {
    const input = { nums: [3, 1, 2] };
    const sources = [
      [
        'function stats(nums: number[]): { lo: number; hi: number } {',
        '  let lo = Infinity, hi = -Infinity;',
        '  for (const x of nums) { lo = Math.min(lo, x); hi = Math.max(hi, x); }',
        '  return { lo, hi };',
        '}',
      ],
      [
        'function stats(nums: number[]): { lo: number } | null {',
        '  return nums.length ? { lo: Math.min(...nums) } : null;',
        '}',
      ],
      [
        'class Solution {',
        '  stats(nums: number[]): Array<{ lo: number }>[] {',
        '    return [[{ lo: nums.length }]];',
        '  }',
        '}',
      ],
    ].map((lines) => lines.join('\n'));
    for (const code of sources) {
      const build = buildPerfLabProgram(code, 'typescript', input);
      if (!build.ok) throw new Error(build.reason);
      expect(typeErrors(build.source), code).toEqual([]);
    }
    const out = await runLab(sources[0]!, 'typescript', input);
    expect(out.cleanStdout).toBe('{"lo":1,"hi":3}');
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 30_000);
});
