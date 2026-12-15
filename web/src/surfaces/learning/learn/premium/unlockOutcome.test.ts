import { describe, expect, it } from 'vitest';
import { walletCannotCover, withoutTokenSpend, type UnlockOffer } from './unlockOutcome';

const TARGET = {
  action: 'problem_unlock',
  targetKind: 'problem',
  targetId: 'two-sum',
} as UnlockOffer['target'];

function offer(patch: Partial<UnlockOffer>): UnlockOffer {
  return {
    outcome: 'plan',
    ask: 'plan',
    signedIn: true,
    unlimited: false,
    cost: 1,
    balance: 0,
    periodEnd: null,
    target: TARGET,
    walletKnown: true,
    walletPending: false,
    ...patch,
  };
}

describe('walletCannotCover', () => {
  it('holds for an empty known wallet, priced or not', () => {
    expect(walletCannotCover(offer({}))).toBe(true);
    expect(walletCannotCover(offer({ target: null, cost: null }))).toBe(true);
  });

  it('holds when a known balance is short of the price', () => {
    expect(walletCannotCover(offer({ balance: 1, cost: 4 }))).toBe(true);
  });

  it('never claims a non-empty wallet is spent when nothing is priced', () => {
    expect(walletCannotCover(offer({ balance: 900, target: null, cost: null }))).toBe(false);
    expect(walletCannotCover(offer({ balance: 900, cost: null }))).toBe(false);
  });

  it('never asserts anything about an unread, unlimited or anonymous wallet', () => {
    expect(walletCannotCover(offer({ walletKnown: false }))).toBe(false);
    expect(walletCannotCover(offer({ unlimited: true }))).toBe(false);
    expect(walletCannotCover(offer({ signedIn: false }))).toBe(false);
  });
});

describe('withoutTokenSpend', () => {
  it('turns a spendable ask into the plan ask while token_unlocks is off', () => {
    const next = withoutTokenSpend(offer({ outcome: 'token', ask: 'token', balance: 900 }));
    expect(next.outcome).toBe('plan');
    expect(next.ask).toBe('plan');
    expect(next.balance).toBe(900);
  });

  it('leaves a target already held open, and every other ask alone', () => {
    expect(withoutTokenSpend(offer({ outcome: 'open', ask: 'token' })).outcome).toBe('open');
    const signIn = offer({ outcome: 'sign-in', ask: 'sign-in', signedIn: false });
    expect(withoutTokenSpend(signIn)).toBe(signIn);
  });
});
