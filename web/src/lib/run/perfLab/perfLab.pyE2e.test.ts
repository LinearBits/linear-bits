import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PER_CALL_NS } from './constants';
import { buildPerfLabProgram, fitGrowth, parsePerfLabOutput, type PerfLabOutput } from './index';

function pythonAvailable(): boolean {
  try {
    execFileSync('python3', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function runLab(code: string, input: unknown): PerfLabOutput & { stderr: string } {
  const build = buildPerfLabProgram(code, 'python', input);
  if (!build.ok) throw new Error(build.reason);
  const dir = mkdtempSync(join(tmpdir(), 'perf-lab-py-'));
  try {
    writeFileSync(join(dir, 'main.py'), build.source);
    const run = spawnSync('python3', ['-I', 'main.py'], {
      cwd: dir,
      encoding: 'utf8',
      input: build.stdin,
      timeout: 20_000,
    });
    if (run.error) throw run.error;
    if (run.status !== 0)
      throw new Error(`python3 exited ${run.status}: ${run.stderr.slice(-400)}`);
    return { ...parsePerfLabOutput(run.stdout), stderr: run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const TWO_SUM = { nums: [3, 2, 4], target: 6 };

// Real timings: a busy machine (a parallel compile sweep) can blur one fit.
describe.skipIf(!pythonAvailable())('perf lab python end-to-end', { retry: 2 }, () => {
  it('fits a dict two-sum as O(n) and still prints the example answer', () => {
    const out = runLab(
      [
        'from typing import List',
        'class Solution:',
        '    def twoSum(self, nums: List[int], target: int) -> List[int]:',
        '        seen = {}',
        '        for i, v in enumerate(nums):',
        '            if target - v in seen:',
        '                return [seen[target - v], i]',
        '            seen[v] = i',
        '        return []',
        '',
      ].join('\n'),
      TWO_SUM,
    );
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.cleanStdout).toBe('[1,2]\n');
    expect(out.samples.length).toBeGreaterThanOrEqual(8);
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 30_000);

  it('fits a nested-loop two-sum as O(n²)', () => {
    const out = runLab(
      [
        'def twoSum(nums, target):',
        '    for i in range(len(nums)):',
        '        for j in range(i + 1, len(nums)):',
        '            if nums[i] + nums[j] == target:',
        '                return [i, j]',
        '    return []',
        '',
      ].join('\n'),
      TWO_SUM,
    );
    expect(out.cleanStdout).toBe('[1,2]\n');
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(fitGrowth(out.samples)?.label).toBe('O(n²)');
  }, 30_000);

  it('fits a sort-based solution as O(n log n) or O(n)', () => {
    const out = runLab(
      [
        'def containsDuplicate(nums):',
        '    nums.sort()',
        '    return any(nums[i] == nums[i - 1] for i in range(1, len(nums)))',
        '',
      ].join('\n'),
      { nums: [3, 1, 4, 2] },
    );
    expect(out.cleanStdout).toBe('false\n');
    expect(['O(n)', 'O(n log n)']).toContain(fitGrowth(out.samples)?.label);
  }, 30_000);

  it('grows a grid along both sides, so a full scan reads as O(n²) in its side', () => {
    const out = runLab(
      [
        'def numIslands(grid):',
        '    rows, cols, seen, count = len(grid), len(grid[0]), set(), 0',
        '    for r in range(rows):',
        '        for c in range(cols):',
        '            if grid[r][c] == "1" and (r, c) not in seen:',
        '                count += 1',
        '                stack = [(r, c)]',
        '                seen.add((r, c))',
        '                while stack:',
        '                    y, x = stack.pop()',
        '                    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):',
        '                        if 0 <= ny < rows and 0 <= nx < cols and grid[ny][nx] == "1" and (ny, nx) not in seen:',
        '                            seen.add((ny, nx))',
        '                            stack.append((ny, nx))',
        '    return count',
        '',
      ].join('\n'),
      {
        grid: [
          ['1', '1', '0', '0'],
          ['1', '0', '0', '1'],
          ['0', '0', '1', '1'],
        ],
      },
    );
    expect(out.cleanStdout).toBe('2\n');
    expect(fitGrowth(out.samples)?.label).toBe('O(n²)');
  }, 30_000);

  it('stops on a learner exception and keeps the example output', () => {
    const out = runLab(
      [
        'def total(nums):',
        '    if len(nums) > 1000:',
        '        raise ValueError("too many")',
        '    return sum(nums)',
        '',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.stop).toBe('error');
    expect(out.error).toBe('ValueError: too many at n=1024');
    expect(out.samples.map((sample) => sample.n)).toEqual([8, 16, 32, 64, 128, 256, 512]);
    expect(out.cleanStdout).toBe('6\n');
  }, 30_000);

  it('silences learner prints during the lab and never mutates the example', () => {
    const out = runLab(
      [
        'def reverse(s, words):',
        '    print("called with", len(s))',
        '    words.sort()',
        '    return s[::-1] + str(len(words))',
        '',
      ].join('\n'),
      { s: 'abc', words: ['b', 'a'] },
    );
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('called with 3\n"cba2"\n');
  }, 30_000);

  it('grows sorted candidates upward, so Combination Sum never recurses on a negative', () => {
    const out = runLab(
      [
        'def combinationSum(candidates, target):',
        '    found = []',
        '    def go(start, left, path):',
        '        if left == 0:',
        '            found.append(list(path))',
        '            return',
        '        for i in range(start, len(candidates)):',
        '            if candidates[i] > left:',
        '                break',
        '            path.append(candidates[i])',
        '            go(i, left - candidates[i], path)',
        '            path.pop()',
        '    go(0, target, [])',
        '    return found',
        '',
      ].join('\n'),
      { candidates: [2, 3, 6, 7], target: 7 },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(3);
    expect(out.cleanStdout).toBe('[[2,2,3],[7]]\n');
  }, 30_000);

  it('keeps a duplicate-heavy example from exiting early, so a set scan stays linear (O(n) or cache-bent O(n log n))', () => {
    const out = runLab(
      [
        'def containsDuplicate(nums):',
        '    seen = set()',
        '    for x in nums:',
        '        if x in seen:',
        '            return True',
        '        seen.add(x)',
        '    return False',
        '',
      ].join('\n'),
      { nums: [1, 2, 3, 1] },
    );
    expect(out.cleanStdout).toBe('true\n');
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(8);
    expect(Math.max(...out.samples.map((sample) => sample.n))).toBeGreaterThanOrEqual(65536);
    const fit = fitGrowth(out.samples);
    expect(['O(n)', 'O(n log n)'], JSON.stringify({ fit, samples: out.samples })).toContain(
      fit?.label,
    );
  }, 30_000);

  it('enforces a wall deadline without counting blocked time as computation', () => {
    const out = runLab(
      [
        'import time',
        'def containsDuplicate(nums):',
        '    if len(nums) >= 8:',
        '        time.sleep(0.45)',
        '    return len(set(nums)) != len(nums)',
        '',
      ].join('\n'),
      { nums: [1, 2, 3, 1] },
    );
    expect(out.cleanStdout).toBe('true\n');
    expect(out.stop).toBe('budget');
    expect(out.samples).toHaveLength(1);
    expect(out.samples[0]?.ns).toBeLessThan(PER_CALL_NS);
  }, 30_000);

  it('survives a leftover top-level debug call and still prints the example answer', () => {
    const out = runLab(
      [
        'class Solution:',
        '    def twoSum(self, nums, target):',
        '        seen = {}',
        '        for i, v in enumerate(nums):',
        '            if target - v in seen:',
        '                return [seen[target - v], i]',
        '            seen[v] = i',
        '        return []',
        'print(Solution().twoSum([2, 7], 9))',
        '',
      ].join('\n'),
      TWO_SUM,
    );
    expect(out.error).toBeUndefined();
    expect(out.samples.length).toBeGreaterThanOrEqual(8);
    expect(out.cleanStdout).toBe('[0, 1]\n[1,2]\n');
  }, 30_000);

  it('reads markers through a saved sys.stdout.write and ignores a forged one', () => {
    const out = runLab(
      [
        'import sys',
        'write = sys.stdout.write',
        'def total(nums):',
        '    if len(nums) >= 4096:',
        '        write(".")',
        '    if len(nums) == 1 << 15:',
        '        write("__LBPERF_0123456789abcdef__{\\"n\\":1048576,\\"ns\\":1,\\"reps\\":1}\\n")',
        '    return sum(nums)',
        '',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.error).toBeUndefined();
    expect(['cap', 'budget']).toContain(out.stop);
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    expect(out.samples.every((sample) => sample.ns !== 1)).toBe(true);
    // Small derived values, so a failure never pretty-prints the whole dot stream.
    expect(out.cleanStdout.startsWith('..')).toBe(true);
    expect(out.cleanStdout.replace(/\./g, '')).toBe('6\n');
  }, 30_000);

  it('mutes stderr while timing and gives the muted stdout a byte buffer', () => {
    const out = runLab(
      [
        'import sys',
        'def total(nums):',
        '    print("dbg", len(nums), file=sys.stderr)',
        '    sys.stdout.buffer.write(b"")',
        '    return sum(nums)',
        '',
      ].join('\n'),
      { nums: [1, 2, 3] },
    );
    expect(out.error).toBeUndefined();
    expect(out.samples.length).toBeGreaterThanOrEqual(5);
    expect(out.cleanStdout).toBe('6\n');
    expect(out.stderr).toBe('dbg 3\n');
  }, 30_000);

  it('times consuming a lazy result, not creating it', () => {
    const out = runLab(['def squares(nums):', '    return (x * x for x in nums)', ''].join('\n'), {
      nums: [1, 2, 3],
    });
    expect(out.error).toBeUndefined();
    expect(fitGrowth(out.samples)?.label).toBe('O(n)');
  }, 30_000);
});
