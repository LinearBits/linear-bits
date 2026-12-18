import { describe, expect, it } from 'vitest';
import { learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import { isProOnlyProblem } from './catalogLock';
import { RETIRED_TWIN_ALIASES } from '@/lib/content/itemAliases';
import { isProProblemId } from './proProblemIds';

describe('bundled authored problem access', () => {
  it('opens all Easy, Medium, and Hard authored problems by default', () => {
    const problems = learnerCatalog.items.filter((item) => item.kind === 'problem');
    expect(problems.length).toBeGreaterThan(300);
    expect(problems.filter((item) => isProProblemId(item.pluginId ?? item.id))).toEqual([]);
    expect(
      Object.entries(RETIRED_TWIN_ALIASES).filter(
        ([alias, primary]) => isProProblemId(alias) !== isProProblemId(primary),
      ),
    ).toEqual([]);
    expect(isProProblemId('unknown-synthetic-problem')).toBe(false);
  });

  it('still respects an explicit live tier override on a problem', () => {
    const medium = { id: 'two-sum-sorted', kind: 'problem' as const };
    expect(isProOnlyProblem(medium)).toBe(false);
    expect(isProOnlyProblem({ ...medium, accessTier: 'free' })).toBe(false);
    expect(isProOnlyProblem({ ...medium, accessTier: 'pro' })).toBe(true);
    const easy = { id: 'prep-arrays-two-sum', kind: 'problem' as const };
    expect(isProOnlyProblem(easy)).toBe(false);
    expect(isProOnlyProblem({ ...easy, accessTier: 'pro' })).toBe(true);
  });
});
