import { describe, expect, it } from 'vitest';
import {
  projectWalletRunOut,
  walletLevelOf,
  walletLevelWorsened,
  walletThreshold,
} from './walletLevel';

const DAY = 86_400_000;

describe('walletLevelOf', () => {
  it('reads a full and a rolled-over wallet as ok', () => {
    expect(walletLevelOf({ balance: 1000, allowance: 1000 })).toBe('ok');
    // Rollover pushes a balance past the allowance; that is simply more tokens.
    expect(walletLevelOf({ balance: 2400, allowance: 1000 })).toBe('ok');
  });

  it('steps down at a quarter and a tenth of the allowance', () => {
    expect(walletLevelOf({ balance: 250, allowance: 1000 })).toBe('ok');
    expect(walletLevelOf({ balance: 249, allowance: 1000 })).toBe('low');
    expect(walletLevelOf({ balance: 100, allowance: 1000 })).toBe('low');
    expect(walletLevelOf({ balance: 99, allowance: 1000 })).toBe('critical');
    expect(walletLevelOf({ balance: 1, allowance: 1000 })).toBe('critical');
  });

  it('scales with a repriced allowance instead of fixed counts', () => {
    expect(walletLevelOf({ balance: 40, allowance: 150 })).toBe('ok');
    expect(walletLevelOf({ balance: 37, allowance: 150 })).toBe('low');
    expect(walletLevelOf({ balance: 14, allowance: 150 })).toBe('critical');
    expect(walletThreshold(150, 'low')).toBe(38);
    expect(walletThreshold(150, 'critical')).toBe(15);
  });

  it('calls a wallet empty when it cannot buy the cheapest thing', () => {
    expect(walletLevelOf({ balance: 0, allowance: 1000 })).toBe('empty');
    expect(walletLevelOf({ balance: -3, allowance: 1000 })).toBe('empty');
    expect(walletLevelOf({ balance: 1, allowance: 1000, cheapestCost: 2 })).toBe('empty');
    // Two tokens still run code when a run costs one, whatever a trace costs.
    expect(walletLevelOf({ balance: 2, allowance: 1000, cheapestCost: 1 })).toBe('critical');
  });

  it('never invents a soft warning without a known allowance', () => {
    expect(walletLevelOf({ balance: 5, allowance: 0 })).toBe('ok');
    expect(walletLevelOf({ balance: 0, allowance: 0 })).toBe('empty');
  });
});

describe('walletLevelWorsened', () => {
  it('is true only for a move towards empty', () => {
    expect(walletLevelWorsened('ok', 'low')).toBe(true);
    expect(walletLevelWorsened('low', 'empty')).toBe(true);
    expect(walletLevelWorsened('critical', 'critical')).toBe(false);
    expect(walletLevelWorsened('empty', 'ok')).toBe(false);
  });
});

describe('projectWalletRunOut', () => {
  const now = new Date('2026-09-20T12:00:00Z');
  const periodEnd = new Date('2026-10-01T00:00:00Z');

  it('projects from the first spend, not the start of the period', () => {
    // 60 tokens in 3 days is 20 a day; 80 left is 4 more days.
    const runOut = projectWalletRunOut({
      balance: 80,
      spent: 60,
      firstSpendAt: new Date(now.getTime() - 3 * DAY),
      periodEnd,
      now,
    });
    expect(runOut?.toISOString()).toBe('2026-09-24T12:00:00.000Z');
  });

  it('says nothing when the refill lands first', () => {
    expect(
      projectWalletRunOut({
        balance: 900,
        spent: 60,
        firstSpendAt: new Date(now.getTime() - 3 * DAY),
        periodEnd,
        now,
      }),
    ).toBeNull();
  });

  it('refuses to forecast from too little history', () => {
    const recent = new Date(now.getTime() - DAY);
    expect(
      projectWalletRunOut({ balance: 50, spent: 40, firstSpendAt: recent, periodEnd, now }),
    ).toBeNull();
    expect(
      projectWalletRunOut({
        balance: 50,
        spent: 4,
        firstSpendAt: new Date(now.getTime() - 5 * DAY),
        periodEnd,
        now,
      }),
    ).toBeNull();
    expect(
      projectWalletRunOut({ balance: 50, spent: 40, firstSpendAt: null, periodEnd, now }),
    ).toBeNull();
  });

  it('has nothing to project for an empty wallet', () => {
    expect(
      projectWalletRunOut({
        balance: 0,
        spent: 1000,
        firstSpendAt: new Date(now.getTime() - 9 * DAY),
        periodEnd,
        now,
      }),
    ).toBeNull();
  });
});
