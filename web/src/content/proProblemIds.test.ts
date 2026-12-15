import { describe, expect, it } from 'vitest';
import { learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import { isProOnlyProblem } from './catalogLock';
import { RETIRED_TWIN_ALIASES } from '@/lib/content/itemAliases';
import { isProProblemId } from './proProblemIds';

describe('bundled authored problem access', () => {
  it('opens Easy authored problems and gates Medium and Hard problems as Pro', () => {
    const problems = learnerCatalog.items.filter((item) => item.kind === 'problem');
    expect(problems.length).toBeGreaterThan(300);
    const easy = problems.filter((item) => item.difficulty === 'Easy');
    const nonEasy = problems.filter((item) => item.difficulty !== 'Easy');
    expect(easy.length).toBe(100);
    expect(nonEasy.length).toBe(273);
    expect(easy.filter((item) => isProProblemId(item.pluginId ?? item.id))).toEqual([]);
    expect(nonEasy.filter((item) => !isProProblemId(item.pluginId ?? item.id))).toEqual([]);
    expect(
      Object.entries(RETIRED_TWIN_ALIASES).filter(
        ([alias, primary]) => isProProblemId(alias) !== isProProblemId(primary),
      ),
    ).toEqual([]);
    expect(isProProblemId('unknown-synthetic-problem')).toBe(false);
  });

  it('still respects the live tier on a problem', () => {
    const medium = { id: 'two-sum-sorted', kind: 'problem' as const };
    expect(isProOnlyProblem(medium)).toBe(true);
    expect(isProOnlyProblem({ ...medium, accessTier: 'free' })).toBe(false);
    expect(isProOnlyProblem({ ...medium, accessTier: 'pro' })).toBe(true);
    const easy = { id: 'prep-arrays-two-sum', kind: 'problem' as const };
    expect(isProOnlyProblem(easy)).toBe(false);
    expect(isProOnlyProblem({ ...easy, accessTier: 'pro' })).toBe(true);
  });
});
