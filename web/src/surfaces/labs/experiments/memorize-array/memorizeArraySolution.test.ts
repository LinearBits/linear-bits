import { beforeEach, describe, expect, it, vi } from 'vitest';

const pullContentProblem = vi.fn();

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: (...args: unknown[]) => pullContentProblem(...args),
  clearContentProblemCache: () => {},
  pullContentCheckpointResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentItemResult: async () => ({ ok: true, status: 200, data: null }),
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

import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { loadMemorizeArraySolution, prefetchMemorizeArraySolution } from './memorizeArraySolution';

describe('memorizeArraySolution', () => {
  beforeEach(() => {
    runnerSupport.loaded.clear();
    pullContentProblem.mockReset();
  });

  it('uses only the gated API source and caches the load', async () => {
    pullContentProblem.mockResolvedValue({
      solutions: [
        {
          language: 'java',
          file: 'Solution.java',
          code: 'class Solution { int[] solve(int[] nums) { throw new RuntimeException(); } }',
          isPrimary: true,
        },
      ],
    });

    const first = await loadMemorizeArraySolution(
      'solution-live-test',
      'solution-live-test',
      'java',
    );
    const second = await loadMemorizeArraySolution(
      'solution-live-test',
      'solution-live-test',
      'java',
    );

    expect(first.code?.lang).toBe('java');
    expect(first.code?.text).toContain('RuntimeException');
    expect(first.source).toBe('api');
    expect(second).toBe(first);
    expect(pullContentProblem).toHaveBeenCalledTimes(1);
  });

  it('fails closed when gated content is offline', async () => {
    pullContentProblem.mockRejectedValue(new Error('offline'));

    const result = await loadMemorizeArraySolution(
      'solution-offline-test',
      'solution-offline-test',
      'python',
    );

    expect(result.code).toBeNull();
    expect(result.source).toBe('unavailable');
    expect(result.warning).toMatch(/unavailable/i);
  });

  it('does not pin a failed read, so the next load tries again', async () => {
    pullContentProblem.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      solutions: [
        {
          language: 'java',
          file: 'Solution.java',
          code: 'class Solution { int solve() { return 1; } }',
          isPrimary: true,
        },
      ],
    });

    const failed = await loadMemorizeArraySolution(
      'solution-retry-test',
      'solution-retry-test',
      'java',
    );
    expect(failed.source).toBe('unavailable');

    const recovered = await loadMemorizeArraySolution(
      'solution-retry-test',
      'solution-retry-test',
      'java',
    );
    expect(recovered.source).toBe('api');
    expect(recovered.code?.text).toContain('return 1');
    expect(pullContentProblem).toHaveBeenCalledTimes(2);
  });

  it('retries an answered read without a usable solution', async () => {
    pullContentProblem.mockResolvedValue(null);

    await loadMemorizeArraySolution('solution-empty-test', 'solution-empty-test', 'java');
    await loadMemorizeArraySolution('solution-empty-test', 'solution-empty-test', 'java');

    expect(pullContentProblem).toHaveBeenCalledTimes(2);
  });

  it('releases older reference solutions after the recent-item limit', async () => {
    pullContentProblem.mockResolvedValue({
      solutions: [
        {
          language: 'java',
          file: 'Solution.java',
          code: 'class Solution { int solve() { return 1; } }',
          isPrimary: true,
        },
      ],
    });

    for (let index = 0; index < 17; index += 1) {
      await loadMemorizeArraySolution(`cache-item-${index}`, `cache-item-${index}`, 'java');
    }
    await loadMemorizeArraySolution('cache-item-16', 'cache-item-16', 'java');
    expect(pullContentProblem).toHaveBeenCalledTimes(17);

    await loadMemorizeArraySolution('cache-item-0', 'cache-item-0', 'java');
    expect(pullContentProblem).toHaveBeenCalledTimes(18);
  });

  it('drops a cached solution when problem bodies are cleared', async () => {
    pullContentProblem
      .mockResolvedValueOnce({
        solutions: [
          {
            language: 'java',
            file: 'Guest.java',
            code: 'class Guest {}',
            isPrimary: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        solutions: [
          {
            language: 'java',
            file: 'Member.java',
            code: 'class Member {}',
            isPrimary: true,
          },
        ],
      });

    const guest = await loadMemorizeArraySolution('audience-drop', 'audience-drop', 'java');
    await loadMemorizeArraySolution('audience-drop', 'audience-drop', 'java');
    expect(guest.code?.text).toContain('Guest');
    expect(pullContentProblem).toHaveBeenCalledTimes(1);

    clearContentBodyCaches();
    const member = await loadMemorizeArraySolution('audience-drop', 'audience-drop', 'java');
    expect(member.code?.text).toContain('Member');
    expect(pullContentProblem).toHaveBeenCalledTimes(2);
  });

  it('prefetches only when a next plugin id exists', async () => {
    pullContentProblem.mockResolvedValue(null);

    prefetchMemorizeArraySolution(undefined, undefined, 'go');
    prefetchMemorizeArraySolution('solution-prefetch-test', 'solution-prefetch-test', 'go');
    await Promise.resolve();
    await Promise.resolve();

    expect(pullContentProblem).toHaveBeenCalledTimes(1);
    expect(pullContentProblem).toHaveBeenCalledWith(
      'solution-prefetch-test',
      'solution-prefetch-test',
    );
  });
});
