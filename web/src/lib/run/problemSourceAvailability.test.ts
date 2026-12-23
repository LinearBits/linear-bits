import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const hasRunnerVerifiedProblemSource = vi.hoisted(() => vi.fn<(id: string) => Promise<boolean>>());
const runnerVariantSupportLoaded = vi.hoisted(() => vi.fn(() => true));

vi.mock('./verifiedLanguages', () => ({
  hasRunnerVerifiedProblemSource,
  runnerVariantSupportLoaded,
}));

import {
  getProblemSourceAvailability,
  problemSourceLookupId,
  resetProblemSourceAvailabilityForTests,
  resolveProblemSourceAvailability,
} from './problemSourceAvailability';

describe('problemSourceAvailability', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    resetProblemSourceAvailabilityForTests(runtime);
    hasRunnerVerifiedProblemSource.mockReset();
    runnerVariantSupportLoaded.mockReset();
    runnerVariantSupportLoaded.mockReturnValue(true);
  });

  it('resolves and caches verified source availability', async () => {
    hasRunnerVerifiedProblemSource.mockResolvedValue(true);

    expect(getProblemSourceAvailability('two-sum', runtime)).toBe('unknown');
    await expect(resolveProblemSourceAvailability('two-sum', runtime)).resolves.toBe(true);
    expect(getProblemSourceAvailability('two-sum', runtime)).toBe('available');
    await expect(resolveProblemSourceAvailability('two-sum', runtime)).resolves.toBe(true);
    expect(hasRunnerVerifiedProblemSource).toHaveBeenCalledOnce();
  });

  it('opens an installed animation without promoting it to the hosted runner', async () => {
    const installedProblem = 'ext-go-invoice-in-cents';
    expect(getProblemSourceAvailability(installedProblem, runtime)).toBe('available');
    await expect(resolveProblemSourceAvailability(installedProblem, runtime)).resolves.toBe(true);
    expect(hasRunnerVerifiedProblemSource).not.toHaveBeenCalled();
  });

  it('deduplicates checks and fails closed when support cannot load', async () => {
    hasRunnerVerifiedProblemSource.mockRejectedValue(new Error('support unavailable'));

    const first = resolveProblemSourceAvailability('missing-source', runtime);
    const second = resolveProblemSourceAvailability('missing-source', runtime);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(false);
    expect(getProblemSourceAvailability('missing-source', runtime)).toBe('unknown');
    expect(hasRunnerVerifiedProblemSource).toHaveBeenCalledOnce();
  });

  it('looks up runner support by the curated catalog id when the plugin id differs', () => {
    expect(problemSourceLookupId({ id: 'two-sum-sorted' })).toBe('two-sum-sorted');
    expect(
      problemSourceLookupId({
        id: 'dijkstra',
        pluginId: 'imp-6-find-shortest-path-with-dijkstra-s',
      }),
    ).toBe('dijkstra');
    expect(
      problemSourceLookupId({
        id: 'valid-palindrome-core',
        pluginId: 'prep-strings-is-palindrome',
      }),
    ).toBe('valid-palindrome-core');
  });

  it('does not cache a miss when the generated support table never loaded', async () => {
    runnerVariantSupportLoaded.mockReturnValue(false);
    hasRunnerVerifiedProblemSource.mockResolvedValue(false);

    await expect(resolveProblemSourceAvailability('two-sum-sorted', runtime)).resolves.toBe(false);
    expect(getProblemSourceAvailability('two-sum-sorted', runtime)).toBe('unknown');
  });
});
