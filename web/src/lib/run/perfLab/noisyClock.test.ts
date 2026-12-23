import { describe, expect, it } from 'vitest';
import { buildPerfLabProgram } from './index';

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
});
