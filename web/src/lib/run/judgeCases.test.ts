import { describe, expect, it } from 'vitest';
import { HIDDEN_JUDGE_CASES } from './hiddenCases.generated';
import { hiddenTransformedInput, resolveHiddenCases, withheldSampleIds } from './judgeCases';

describe('browser judge helpers', () => {
  it('keeps hidden cases and expectations out of the SPA module', () => {
    expect(HIDDEN_JUDGE_CASES).toEqual({});
    expect(resolveHiddenCases('any-problem', [{ id: 'sample', value: [1, 2] }])).toEqual([]);
    expect(withheldSampleIds('any-problem').size).toBe(0);
  });

  it('retains pure transforms only for the server-side corpus generator', () => {
    expect(hiddenTransformedInput({ values: [1, 2, 3] }, 'reversed', 1)).toEqual({
      values: [3, 2, 1],
    });
    expect(hiddenTransformedInput({ values: [1, 2] }, 'scale', 3)).toEqual({
      values: [1, 2, 1, 2, 1, 2],
    });
  });
});
