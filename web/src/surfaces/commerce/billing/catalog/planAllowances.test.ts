import { describe, expect, it } from 'vitest';
import {
  FALLBACK_PLAN_ALLOWANCES,
  allowancePeriodPhrase,
  describeAllowance,
  paidRunLimitsPhrase,
  planAllowance,
  resolvePlanAllowance,
  resolveRunAllowances,
  runsAndTracesPhrase,
} from './planAllowances';

const catalog = {
  plans: [
    {
      id: 'free',
      allowances: {
        sandbox_runs: { limit: 7, period: 'week' as const },
        printable_pack_exports: { limit: 4, period: 'month' as const },
      },
    },
    {
      id: 'pro',
      allowances: {
        sandbox_runs: { limit: -1, period: 'day' as const },
        debug_traces: { limit: 300, period: 'day' as const },
      },
    },
    // A plan row from a server that predates allowances.
    { id: 'starter' },
  ],
};

describe('planAllowance', () => {
  it('reads the catalog row for a plan and meter', () => {
    expect(planAllowance(catalog, 'free', 'sandbox_runs')).toEqual({ limit: 7, period: 'week' });
    expect(planAllowance(catalog.plans, 'pro', 'debug_traces')).toEqual({
      limit: 300,
      period: 'day',
    });
  });

  it('normalizes unlimited and returns null when nothing is on record', () => {
    expect(planAllowance(catalog, 'pro', 'sandbox_runs')).toEqual({ limit: -1, period: 'day' });
    expect(planAllowance(catalog, 'free', 'debug_traces')).toBeNull();
    expect(planAllowance(catalog, 'team', 'sandbox_runs')).toBeNull();
    expect(planAllowance(null, 'free', 'sandbox_runs')).toBeNull();
  });

  it('rejects malformed rows and defaults an unknown period to a day', () => {
    const odd = {
      plans: [
        {
          id: 'free',
          allowances: {
            sandbox_runs: { limit: 'many', period: 'day' },
            debug_traces: { limit: 2.7, period: 'fortnight' },
          } as never,
        },
      ],
    };
    expect(planAllowance(odd, 'free', 'sandbox_runs')).toBeNull();
    expect(planAllowance(odd, 'free', 'debug_traces')).toEqual({ limit: 2, period: 'day' });
  });
});

describe('resolvePlanAllowance', () => {
  it('trusts a plan row that carries allowances, including "no rule" for a meter', () => {
    expect(resolvePlanAllowance(catalog, 'free', 'sandbox_runs')).toEqual({
      limit: 7,
      period: 'week',
    });
    // Free carries allowances but no debug_traces rule: that is an answer, not a gap.
    expect(resolvePlanAllowance(catalog, 'free', 'debug_traces')).toBeNull();
    expect(
      resolvePlanAllowance({ plans: [{ id: 'free', allowances: {} }] }, 'free', 'sandbox_runs'),
    ).toBeNull();
  });

  it('falls back to the seeded allowance when the catalog cannot answer', () => {
    // No catalog at all.
    expect(resolvePlanAllowance(undefined, 'free', 'sandbox_runs')).toEqual(
      FALLBACK_PLAN_ALLOWANCES.free?.sandbox_runs,
    );
    // The public catalog omits Pro without Stripe prices.
    expect(resolvePlanAllowance({ plans: [{ id: 'free' }] }, 'pro', 'debug_traces')).toEqual({
      limit: 200,
      period: 'day',
    });
    // A row without allowances (older server).
    expect(resolvePlanAllowance(catalog, 'starter', 'sandbox_runs')).toBeNull();
    expect(resolvePlanAllowance(null, 'free', 'timed_assessment_starts')).toEqual({
      limit: 1,
      period: 'week',
    });
  });

  it('takes an explicit fallback over the seeded one', () => {
    expect(resolvePlanAllowance(null, 'pro', 'sandbox_runs', null)).toBeNull();
    expect(
      resolvePlanAllowance(null, 'pro', 'sandbox_runs', { limit: 9, period: 'month' }),
    ).toEqual({ limit: 9, period: 'month' });
  });

  it('uses the current hosted run and trace defaults', () => {
    expect(resolveRunAllowances(null)).toEqual({
      // Migration 20261122021735_free_hosted_run_taste: a small daily taste.
      freeRuns: { limit: 3, period: 'day' },
      freeTraces: { limit: 0, period: 'day' },
      paidRuns: { limit: 100, period: 'day' },
      paidTraces: { limit: 200, period: 'day' },
    });
    expect(resolvePlanAllowance(null, 'pro', 'board_guests')).toEqual({
      limit: 9,
      period: 'never',
    });
    expect(resolvePlanAllowance(null, 'pro', 'certificate_claims')).toEqual({
      limit: -1,
      period: 'never',
    });
  });
});

describe('describeAllowance', () => {
  it('names the period, never "daily" for another one', () => {
    expect(describeAllowance({ limit: 500, period: 'day' })).toBe('500 a day');
    expect(describeAllowance({ limit: 3, period: 'week' })).toBe('3 a week');
    expect(describeAllowance({ limit: 2, period: 'month' })).toBe('2 a month');
    expect(describeAllowance({ limit: 10, period: 'never' })).toBe('10 in total');
    expect(describeAllowance({ limit: 50, period: 'billing_cycle' })).toBe('50 per billing period');
  });

  it('says unlimited, with or without a noun', () => {
    expect(describeAllowance({ limit: -1, period: 'day' })).toBe('unlimited');
    expect(describeAllowance({ limit: -1, period: 'day' }, ['run', 'runs'])).toBe('unlimited runs');
  });

  it('agrees the noun with the count', () => {
    expect(
      describeAllowance({ limit: 1, period: 'week' }, ['timed assessment', 'timed assessments']),
    ).toBe('1 timed assessment a week');
    expect(describeAllowance({ limit: 5, period: 'day' }, ['sandbox run', 'sandbox runs'])).toBe(
      '5 sandbox runs a day',
    );
    expect(describeAllowance({ limit: 0, period: 'day' }, 'runs')).toBe('0 runs a day');
  });

  it('phrases each period on its own', () => {
    expect(allowancePeriodPhrase('day')).toBe('a day');
    expect(allowancePeriodPhrase(undefined)).toBe('a day');
    expect(allowancePeriodPhrase('never')).toBe('in total');
  });
});

describe('runsAndTracesPhrase', () => {
  it('shares one period phrase when both allowances match', () => {
    expect(runsAndTracesPhrase({ limit: 500, period: 'day' }, { limit: 200, period: 'day' })).toBe(
      '500 hosted runs and 200 debug traces a day',
    );
    expect(runsAndTracesPhrase({ limit: 1, period: 'week' }, { limit: 1, period: 'week' })).toBe(
      '1 hosted run and 1 debug trace a week',
    );
  });

  it('gives each its own period when they differ', () => {
    expect(runsAndTracesPhrase({ limit: 500, period: 'day' }, { limit: 20, period: 'week' })).toBe(
      '500 hosted runs a day and 20 debug traces a week',
    );
  });

  it('handles unlimited and missing allowances', () => {
    expect(runsAndTracesPhrase({ limit: -1, period: 'day' }, { limit: 200, period: 'day' })).toBe(
      'unlimited hosted runs and 200 debug traces a day',
    );
    expect(runsAndTracesPhrase({ limit: 40, period: 'month' }, null)).toBe(
      '40 hosted runs a month',
    );
    expect(runsAndTracesPhrase(null, { limit: 3, period: 'day' })).toBe('3 debug traces a day');
    expect(runsAndTracesPhrase(null, null)).toBeNull();
  });

  it('falls back to words without numbers for the paid plan', () => {
    expect(paidRunLimitsPhrase({ paidRuns: null, paidTraces: null })).toBe(
      'higher run and debug-trace limits',
    );
    expect(
      paidRunLimitsPhrase({
        paidRuns: { limit: 500, period: 'day' },
        paidTraces: { limit: 200, period: 'day' },
      }),
    ).toBe('500 hosted runs and 200 debug traces a day');
  });
});
