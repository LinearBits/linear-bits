/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AllowanceRow } from './useAllAllowances';
import { ProAllowanceHud } from './ProAllowanceHud';

const usage = vi.hoisted(() => ({ loading: false, isPro: false, meters: [] as AllowanceRow[] }));
vi.mock('./useAllAllowances', () => ({ useAllAllowances: () => usage }));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({ useOptionalPremiumUpgrade: () => null }));

afterEach(() => {
  cleanup();
  usage.loading = false;
  usage.meters = [];
});

describe('ProAllowanceHud', () => {
  it('shows a live status while loading and hides missing usage', () => {
    usage.loading = true;
    const page = render(<ProAllowanceHud />);
    expect(screen.getByRole('status').textContent).toContain('Checking allowances');
    usage.loading = false;
    page.rerender(<ProAllowanceHud />);
    expect(screen.queryByTestId('pro-allowance-hud')).toBeNull();
  });

  it('describes used and remaining counts without drawing a meter for unlimited access', () => {
    const row: AllowanceRow = {
      key: 'sandbox_runs',
      label: 'Code runs',
      unit: 'runs',
      used: 8,
      limit: 10,
      remaining: 2,
      unlimited: false,
      percentUsed: 80,
      nearCap: true,
      exhausted: false,
      period: 'day',
      resetsAt: null,
    };
    usage.meters = [
      row,
      { ...row, key: 'ai_requests', label: 'AI Coach', unlimited: true, nearCap: false },
    ];
    render(<ProAllowanceHud />);
    const meter = screen.getByRole('meter', { name: 'Code runs used' });
    expect(meter.getAttribute('aria-valuenow')).toBe('80');
    expect(meter.getAttribute('aria-valuetext')).toBe('80% used, 2 runs left');
    expect(screen.getAllByRole('meter')).toHaveLength(1);
    expect(screen.getByText('Unlimited')).toBeTruthy();
  });
});
