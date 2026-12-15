import { describe, expect, it } from 'vitest';
import { hasRunnerVerifiedProblemSource, runnerVariantSupportReady } from './verifiedLanguages';

describe('generated runner support (live)', () => {
  it('keeps the guest starter and canonical Free practice entry runnable', async () => {
    await runnerVariantSupportReady();
    await expect(hasRunnerVerifiedProblemSource('two-sum-sorted')).resolves.toBe(true);
    await expect(hasRunnerVerifiedProblemSource('binary-search')).resolves.toBe(true);
    await expect(hasRunnerVerifiedProblemSource('valid-palindrome-core')).resolves.toBe(true);
    await expect(hasRunnerVerifiedProblemSource('prep-strings-is-palindrome')).resolves.toBe(true);
  });
});
