// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const wallet = vi.hoisted(() => ({
  available: false,
  unlimited: false,
  cost: null as number | null,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    available: wallet.available,
    unlimited: wallet.unlimited,
    costOf: () => wallet.cost,
  }),
}));

import { ContentLockChip } from './ContentLockChip';

describe('ContentLockChip live price', () => {
  beforeEach(() => {
    wallet.available = false;
    wallet.unlimited = false;
    wallet.cost = null;
  });

  it('names the plan, not a retired token price, until the wallet has a cost', () => {
    render(<ContentLockChip unlock={{ min_plan: 'pro' }} itemKind="problem" />);
    expect(screen.getByText('Pro')).toBeTruthy();
    expect(screen.queryByText('1 token')).toBeNull();
  });

  it('shows the server cost once the wallet has loaded it', () => {
    wallet.available = true;
    wallet.cost = 4;
    render(<ContentLockChip unlock={{ min_plan: 'pro' }} itemKind="problem" />);
    expect(screen.getByText('4 tokens')).toBeTruthy();
  });

  it('shows Pro for an authored Pro problem even with a token price in the wallet', () => {
    wallet.available = true;
    wallet.cost = 4;
    render(
      <ContentLockChip
        unlock={{ min_plan: 'pro', required_entitlement: 'premium_content', preview: true }}
        itemKind="problem"
      />,
    );
    expect(screen.getByText('Pro')).toBeTruthy();
    expect(screen.queryByText('4 tokens')).toBeNull();
  });
});
