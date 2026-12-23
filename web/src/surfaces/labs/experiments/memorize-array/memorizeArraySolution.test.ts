import { beforeEach, describe, expect, it, vi } from 'vitest';

const pullProblemSolutions = vi.fn();

vi.mock('@/platform/api/contentApi', () => ({
  pullProblemSolutions: (...args: unknown[]) => pullProblemSolutions(...args),
  clearContentProblemCache: () => {},
  pullContentCheckpointResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentItemResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentProblem: async () => null,
  pullContentProblemBrief: async () => null,
  pullContentProblemResult: async () => ({ ok: true, status: 200, data: null }),
}));
// Runner support default-denies until its shard "arrives" a macrotask later, so
// a filter that runs before awaiting runnerVariantSupportReady sees no variants.
const runnerSupport = vi.hoisted(() => ({ loaded: new Set<string>() }));
vi.mock('@/lib/run/verifiedLanguages', () => ({
  runnerVariantSupportReady: (problemId: string) =>
    new Promise<void>((resolve) =>
      setTimeout(() => {
        runnerSupport.loaded.add(problemId);
        resolve();
      }, 0),
    ),
  filterRunnerVerifiedVariants: (problemId: string, variants: unknown[]) =>
    runnerSupport.loaded.has(problemId) ? variants : [],
}));

import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { loadMemorizeArraySolution, prefetchMemorizeArraySolution } from './memorizeArraySolution';

describe('memorizeArraySolution', () => {
  beforeEach(() => {
    runnerSupport.loaded.clear();
    pullProblemSolutions.mockReset();
  });

  it('uses only the gated API source and caches the load', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        problemId: 'solution-live-test',
        recorded: true,
        solutions: [
          {
            language: 'java',
            file: 'Solution.java',
            code: 'class Solution { int[] solve(int[] nums) { throw new RuntimeException(); } }',
            isPrimary: true,
          },
        ],
      },
    });

    const first = await loadMemorizeArraySolution(
      runtime,
      'solution-live-test',
      'solution-live-test',
      'java',
    );
    const second = await loadMemorizeArraySolution(
      runtime,
      'solution-live-test',
      'solution-live-test',
      'java',
    );

    expect(first.code?.lang).toBe('java');
    expect(first.code?.text).toContain('RuntimeException');
    expect(first.source).toBe('api');
    expect(second).toBe(first);
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);
  });

  it('fails closed when gated content is offline', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions.mockResolvedValue({ ok: false, status: 503, error: 'offline' });

    const result = await loadMemorizeArraySolution(
      runtime,
      'solution-offline-test',
      'solution-offline-test',
      'python',
    );

    expect(result.code).toBeNull();
    expect(result.source).toBe('unavailable');
    expect(result.warning).toMatch(/unavailable/i);
  });

  it('does not pin a failed read, so the next load tries again', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        problemId: 'solution-retry-test',
        recorded: true,
        solutions: [
          {
            language: 'java',
            file: 'Solution.java',
            code: 'class Solution { int solve() { return 1; } }',
            isPrimary: true,
          },
        ],
      },
    });

    const failed = await loadMemorizeArraySolution(
      runtime,
      'solution-retry-test',
      'solution-retry-test',
      'java',
    );
    expect(failed.source).toBe('unavailable');

    const recovered = await loadMemorizeArraySolution(
      runtime,
      'solution-retry-test',
      'solution-retry-test',
      'java',
    );
    expect(recovered.source).toBe('api');
    expect(recovered.code?.text).toContain('return 1');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(2);
  });

  it('retries an answered read without a usable solution', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions.mockResolvedValue({ ok: true, status: 200, data: null });

    await loadMemorizeArraySolution(runtime, 'solution-empty-test', 'solution-empty-test', 'java');
    await loadMemorizeArraySolution(runtime, 'solution-empty-test', 'solution-empty-test', 'java');

    expect(pullProblemSolutions).toHaveBeenCalledTimes(2);
  });

  it('releases older reference solutions after the recent-item limit', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        problemId: 'cache-item',
        recorded: true,
        solutions: [
          {
            language: 'java',
            file: 'Solution.java',
            code: 'class Solution { int solve() { return 1; } }',
            isPrimary: true,
          },
        ],
      },
    });

    for (let index = 0; index < 17; index += 1) {
      await loadMemorizeArraySolution(
        runtime,
        `cache-item-${index}`,
        `cache-item-${index}`,
        'java',
      );
    }
    await loadMemorizeArraySolution(runtime, 'cache-item-16', 'cache-item-16', 'java');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(17);

    await loadMemorizeArraySolution(runtime, 'cache-item-0', 'cache-item-0', 'java');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(18);
  });

  it('drops a cached solution when problem bodies are cleared', async () => {
    const runtime = createTestRuntime();
    pullProblemSolutions
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          problemId: 'audience-drop',
          recorded: true,
          solutions: [
            {
              language: 'java',
              file: 'Guest.java',
              code: 'class Guest {}',
              isPrimary: true,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          problemId: 'audience-drop',
          recorded: true,
          solutions: [
            {
              language: 'java',
              file: 'Member.java',
              code: 'class Member {}',
              isPrimary: true,
            },
          ],
        },
      });

    const guest = await loadMemorizeArraySolution(
      runtime,
      'audience-drop',
      'audience-drop',
      'java',
    );
    await loadMemorizeArraySolution(runtime, 'audience-drop', 'audience-drop', 'java');
    expect(guest.code?.text).toContain('Guest');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);

    runtime.resetAccountState();
    clearContentBodyCaches(runtime);
    const member = await loadMemorizeArraySolution(
      runtime,
      'audience-drop',
      'audience-drop',
      'java',
    );
    expect(member.code?.text).toContain('Member');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(2);
  });

  it('never records a solution view during background prefetch', async () => {
    prefetchMemorizeArraySolution(undefined, undefined, 'go');
    prefetchMemorizeArraySolution('solution-prefetch-test', 'solution-prefetch-test', 'go');
    await Promise.resolve();
    await Promise.resolve();

    expect(pullProblemSolutions).not.toHaveBeenCalled();
  });
});
