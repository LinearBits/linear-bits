/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentLockChip } from './ContentLockChip';

const billing = vi.hoisted(() => ({
  includeMe: false,
  me: null as { plan_id: string } | null,
  meError: false,
  signedIn: false,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe ? { me: billing.me, meError: billing.meError } : null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    billing.signedIn ? { profile: { id: 'user-1' }, isAnonymous: false } : null,
}));

describe('ContentLockChip', () => {
  beforeEach(() => {
    billing.includeMe = false;
    billing.me = null;
    billing.meError = false;
    billing.signedIn = false;
  });

  it('pairs the sign-in glyph with the Sign in label', () => {
    render(<ContentLockChip unlock={{ requires_auth: true }} data-testid="lock-chip" />);
    const chip = screen.getByTestId('lock-chip');
    expect(chip.getAttribute('data-lock')).toBe('sign-in');
    expect(chip.querySelector('[data-lock-icon="sign-in"]')?.tagName).toBe('svg');
    expect(chip.textContent).toBe('Sign in');
  });

  it('drops the label when the host asks for a glyph-only mark', () => {
    render(<ContentLockChip unlock={{ requires_auth: true }} iconOnly data-testid="lock-chip" />);
    const chip = screen.getByTestId('lock-chip');
    expect(chip.querySelector('[data-lock-icon="sign-in"]')).toBeTruthy();
    expect(chip.textContent).toBe('');
    expect(chip.getAttribute('title')).toBe('Sign in');
  });

  it('does not name a plan while billing has not loaded', () => {
    billing.signedIn = true;
    billing.includeMe = true;
    billing.me = null;
    render(<ContentLockChip unlock={{ min_plan: 'pro' }} data-testid="lock-chip" />);
    expect(screen.getByTestId('lock-chip').textContent).toBe('Checking…');
  });

  it('does not name a token price while billing has not loaded', () => {
    billing.signedIn = true;
    billing.includeMe = true;
    billing.me = null;
    render(
      <ContentLockChip unlock={{ min_plan: 'pro' }} itemKind="problem" data-testid="lock-chip" />,
    );
    expect(screen.getByTestId('lock-chip').textContent).toBe('Checking…');
  });

  it('uses the padlock glyph for a plan wall', () => {
    render(<ContentLockChip unlock={{ min_plan: 'pro' }} iconOnly data-testid="lock-chip" />);
    const chip = screen.getByTestId('lock-chip');
    expect(chip.getAttribute('data-lock')).toBe('plan');
    expect(chip.querySelector('[data-lock-icon="lock"]')?.tagName).toBe('svg');
  });
  it('uses a host-supplied hold and token cost instead of reading them per chip', () => {
    // Billing would say "Checking…"; the host's precomputed answer wins.
    billing.signedIn = true;
    billing.includeMe = true;
    billing.me = null;
    const { rerender } = render(
      <ContentLockChip
        unlock={{ min_plan: 'pro' }}
        itemKind="problem"
        hold={null}
        tokenCost={3}
        data-testid="lock-chip"
      />,
    );
    expect(screen.getByTestId('lock-chip').textContent).not.toBe('Checking…');
    expect(screen.getByTestId('lock-chip').textContent).toMatch(/3/);
    rerender(
      <ContentLockChip
        unlock={{ min_plan: 'pro' }}
        itemKind="problem"
        hold="unconfirmed"
        tokenCost={null}
        data-testid="lock-chip"
      />,
    );
    expect(screen.getByTestId('lock-chip').textContent).toBe('Unconfirmed');
  });
});
