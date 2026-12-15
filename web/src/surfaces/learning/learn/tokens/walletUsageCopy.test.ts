import { describe, expect, it } from 'vitest';
import { walletDateLabel, walletUsageRecap } from './walletUsageCopy';

describe('walletUsageRecap', () => {
  it('says what was done, in counts rather than tokens', () => {
    expect(
      walletUsageRecap({
        spent: 260,
        actions: [
          { action_key: 'code_run', count: 48, tokens: 48 },
          { action_key: 'problem_unlock', count: 12, tokens: 12 },
        ],
      }),
    ).toBe('opened 12 problems and ran your code 48 times');
  });

  it('keeps to three clauses and a fixed reading order', () => {
    expect(
      walletUsageRecap({
        spent: 2000,
        actions: [
          { action_key: 'timed_assessment', count: 2, tokens: 6 },
          { action_key: 'debug_trace', count: 9, tokens: 27 },
          { action_key: 'dojo_session', count: 1, tokens: 2 },
          { action_key: 'code_run', count: 1200, tokens: 1200 },
          { action_key: 'problem_unlock', count: 1, tokens: 1 },
        ],
      }),
    ).toBe('opened 1 problem, ran your code 1,200 times and played 1 Recall Dojo');
  });

  it('stays quiet about a wallet that was barely used', () => {
    expect(walletUsageRecap(null)).toBeNull();
    expect(walletUsageRecap({ spent: 0, actions: [] })).toBeNull();
    expect(
      walletUsageRecap({ spent: 3, actions: [{ action_key: 'code_run', count: 3, tokens: 3 }] }),
    ).toBeNull();
  });

  it('ignores an action this build has never heard of', () => {
    expect(
      walletUsageRecap({
        spent: 40,
        actions: [
          { action_key: 'future_action', count: 30, tokens: 30 },
          { action_key: 'code_run', count: 10, tokens: 10 },
        ],
      }),
    ).toBe('ran your code 10 times');
  });
});

describe('walletDateLabel', () => {
  it('drops the clause rather than guess a date', () => {
    expect(walletDateLabel(null)).toBeNull();
    expect(walletDateLabel(new Date('2026-10-01T00:00:00Z'))).toMatch(/\d/);
  });
});
