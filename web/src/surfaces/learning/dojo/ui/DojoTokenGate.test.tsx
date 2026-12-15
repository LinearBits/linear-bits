/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gate = vi.hoisted(() => ({
  gated: false,
  pending: true,
  hold: 'plan' as 'none' | 'wallet' | 'plan',
}));
const refresh = vi.hoisted(() => vi.fn(async () => true));

vi.mock('@/surfaces/learning/learn/tokens/useDojoTokenGate', () => ({
  useDojoTokenGate: () => gate,
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ refresh }),
}));
vi.mock('@/hooks/useTokens', () => ({ useTokens: () => ({}) }));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PREMIUM_CONTENT: 'premium_content',
  usePremiumFeature: () => ({ minPlan: 'pro' }),
}));
vi.mock('@/platform', () => ({ planDisplayName: () => 'Pro' }));
vi.mock('@/surfaces/learning/learn/premium/unlockOutcome', () => ({ nextAllowanceOn: () => null }));
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess: vi.fn() }),
}));
vi.mock('@/surfaces/learning/learn/tokens/TokenUnlockButton', () => ({
  TokenUnlockButton: () => null,
}));

import { dojoSessionLede, dojoUpgradeLede, DojoSessionGate } from './DojoTokenGate';

describe('DojoSessionGate plan hold', () => {
  beforeEach(() => {
    gate.hold = 'plan';
    gate.pending = true;
    gate.gated = false;
    refresh.mockClear();
  });

  it('offers another billing read instead of a spend while the plan is unconfirmed', () => {
    render(
      <DojoSessionGate gameId="vim" title="Vim">
        <div>dojo</div>
      </DojoSessionGate>,
    );
    expect(screen.getByTestId('dojo-plan-unconfirmed').textContent).toMatch(/nothing was spent/i);
    expect(screen.queryByText('dojo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(refresh).toHaveBeenCalledOnce();
  });
});

describe('dojoUpgradeLede', () => {
  it('names the session price instead of a problem unlock', () => {
    expect(dojoUpgradeLede(2, 'Pro')).toBe('A session costs 2 tokens, and Pro stops the counting.');
    expect(dojoUpgradeLede(4, 'Pro')).toBe('A session costs 4 tokens, and Pro stops the counting.');
  });

  it('omits a price the wallet has not given', () => {
    expect(dojoUpgradeLede(null, 'Pro')).toBeUndefined();
  });
});

describe('dojoSessionLede', () => {
  it('names a leftover that cannot cover the session', () => {
    expect(dojoSessionLede({ errored: false, cost: 4, balance: 1, refillOn: 'Oct 1' })).toBe(
      'A session costs 4 tokens and 1 token left cannot cover it. Your next allowance lands on Oct 1.',
    );
  });

  it('keeps a true zero as an empty allowance', () => {
    expect(dojoSessionLede({ errored: false, cost: 2, balance: 0, refillOn: null })).toBe(
      'A session costs 2 tokens and you have 0. More arrive with your next allowance.',
    );
  });
});
