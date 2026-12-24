import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPerfLabProgram, fitGrowth, parsePerfLabOutput } from './index';

function pythonAvailable(): boolean {
  try {
    execFileSync('python3', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...values: unknown[]) => Promise<void>;

/** Runs the lab on a clock that only the measured function moves: 2^n ns a call. */
async function sizesTried(slowAt: number): Promise<number[]> {
  const build = buildPerfLabProgram(
    'function countSubsets(nums) { work(nums.length); return 0; }',
    'javascript',
    { nums: [1, 2, 3, 4] },
  );
  if (!build.ok) throw new Error(build.reason);
  let ms = 0;
  const sizes: number[] = [];
  const work = (n: number) => {
    if (sizes.at(-1) !== n) sizes.push(n);
    ms += (2 ** n * (n === slowAt ? 2.5 : 1)) / 1e6;
  };
  const quiet = () => {};
  const console = { log: quiet, info: quiet, debug: quiet, warn: quiet, error: quiet };
  const clock = { now: () => (ms += 1e-5) };
  await new AsyncFunction('console', 'process', 'performance', 'work', build.source)(
    console,
    undefined,
    clock,
    work,
  );
  return sizes;
}

describe('perf lab under a noisy clock', () => {
  it.each(Array.from({ length: 20 }, (_, i) => i + 9))(
    'does not leap ahead of 2^n after a slow reading of n=%i',
    async (slowAt) => {
      const sizes = await sizesTried(slowAt);
      for (const [i, n] of sizes.entries()) {
        // Eight elements more is 256 times the work, the most the first doubling takes.
        if (i > 0) expect(n - sizes[i - 1]!).toBeLessThanOrEqual(8);
      }
      expect(Math.max(...sizes)).toBeLessThan(32);
    },
  );

  it.skipIf(!pythonAvailable())(
    'labels the generated Python lab O(n) under a deterministic linear clock with cache bend',
    () => {
      const code = [
        'import time as _det_time',
        '_det_ns = [0]',
        'def _det_clock():',
        '    _det_ns[0] += 10',
        '    return _det_ns[0]',
        '_det_time.perf_counter_ns = _det_clock',
        '_det_time.process_time_ns = _det_clock',
        'def containsDuplicate(nums):',
        '    n = len(nums)',
        '    cost = n * 25',
        '    if n > 16384:',
        '        cost = int(cost * (1.2 ** ((n.bit_length() - 1) - 14)))',
        '    _det_ns[0] += cost',
        '    return len(set(nums)) != len(nums)',
        '',
      ].join('\n');
      const build = buildPerfLabProgram(code, 'python', { nums: [1, 2, 3, 1] });
      if (!build.ok) throw new Error(build.reason);
      const dir = mkdtempSync(join(tmpdir(), 'perf-lab-det-py-'));
      try {
        writeFileSync(join(dir, 'main.py'), build.source);
        const run = spawnSync('python3', ['-I', 'main.py'], {
          cwd: dir,
          encoding: 'utf8',
          input: build.stdin,
          timeout: 20_000,
        });
        expect(run.error).toBeUndefined();
        expect(run.status, run.stderr.slice(-400)).toBe(0);
        const out = parsePerfLabOutput(run.stdout);
        expect(out.cleanStdout).toBe('true\n');
        expect(out.stop).toBe('cap');
        expect(out.samples.map((s) => s.n)).toContain(262144);
        const fit = fitGrowth(out.samples);
        expect(fit?.label, JSON.stringify({ fit, samples: out.samples })).toBe('O(n)');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it.skipIf(!pythonAvailable())(
    'labels the generated Python lab O(n²) under a deterministic quadratic clock',
    () => {
      const code = [
        'import time as _det_time',
        '_det_ns = [0]',
        'def _det_clock():',
        '    _det_ns[0] += 10',
        '    return _det_ns[0]',
        '_det_time.perf_counter_ns = _det_clock',
        '_det_time.process_time_ns = _det_clock',
        'def containsDuplicate(nums):',
        '    n = len(nums)',
        '    _det_ns[0] += n * n * 5',
        '    return len(set(nums)) != len(nums)',
        '',
      ].join('\n');
      const build = buildPerfLabProgram(code, 'python', { nums: [1, 2, 3, 1] });
      if (!build.ok) throw new Error(build.reason);
      const dir = mkdtempSync(join(tmpdir(), 'perf-lab-det-py-n2-'));
      try {
        writeFileSync(join(dir, 'main.py'), build.source);
        const run = spawnSync('python3', ['-I', 'main.py'], {
          cwd: dir,
          encoding: 'utf8',
          input: build.stdin,
          timeout: 20_000,
        });
        expect(run.error).toBeUndefined();
        expect(run.status, run.stderr.slice(-400)).toBe(0);
        const out = parsePerfLabOutput(run.stdout);
        expect(out.cleanStdout).toBe('true\n');
        const fit = fitGrowth(out.samples);
        expect(fit?.label, JSON.stringify({ fit, samples: out.samples })).toBe('O(n²)');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    30_000,
  );

  it.skipIf(!pythonAvailable())(
    'labels the generated Python lab O(n log n) under a deterministic n log n clock',
    () => {
      const code = [
        'import math as _det_math',
        'import time as _det_time',
        '_det_ns = [0]',
        'def _det_clock():',
        '    _det_ns[0] += 10',
        '    return _det_ns[0]',
        '_det_time.perf_counter_ns = _det_clock',
        '_det_time.process_time_ns = _det_clock',
        'def containsDuplicate(nums):',
        '    n = len(nums)',
        '    _det_ns[0] += int(n * _det_math.log2(max(n, 2)) * 10)',
        '    return len(set(nums)) != len(nums)',
        '',
      ].join('\n');
      const build = buildPerfLabProgram(code, 'python', { nums: [1, 2, 3, 1] });
      if (!build.ok) throw new Error(build.reason);
      const dir = mkdtempSync(join(tmpdir(), 'perf-lab-det-py-nlogn-'));
      try {
        writeFileSync(join(dir, 'main.py'), build.source);
        const run = spawnSync('python3', ['-I', 'main.py'], {
          cwd: dir,
          encoding: 'utf8',
          input: build.stdin,
          timeout: 20_000,
        });
        expect(run.error).toBeUndefined();
        expect(run.status, run.stderr.slice(-400)).toBe(0);
        const out = parsePerfLabOutput(run.stdout);
        expect(out.cleanStdout).toBe('true\n');
        const fit = fitGrowth(out.samples);
        expect(fit?.label, JSON.stringify({ fit, samples: out.samples })).toBe('O(n log n)');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    30_000,
  );
});
