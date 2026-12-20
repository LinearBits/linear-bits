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
      unit: 'run',
      used: 8,
      limit: 10,
      remaining: 2,
      unlimited: false,
      percentUsed: 80,
      nearCap: true,
      exhausted: false,
      period: 'day',
      resetsAt: null,
      proAllowance: { limit: 200, period: 'day' },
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
    expect(screen.getByText('of 10 runs left')).toBeTruthy();
  });

  it('names what Pro adds instead of counting an allowance the plan does not have', () => {
    const none: AllowanceRow = {
      key: 'debug_traces',
      label: 'Debug traces',
      unit: 'trace',
      used: 0,
      limit: 0,
      remaining: 0,
      unlimited: false,
      percentUsed: 0,
      nearCap: false,
      exhausted: false,
      period: 'day',
      resetsAt: null,
      proAllowance: { limit: 200, period: 'day' },
    };
    usage.meters = [
      none,
      { ...none, key: 'retired', label: 'Retired', proAllowance: { limit: 0, period: 'day' } },
    ];
    render(<ProAllowanceHud />);
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.getByRole('link', { name: 'Debug traces' }).getAttribute('href')).toBe(
      '/pro/debug-trace',
    );
    expect(screen.getByText('200 a day')).toBeTruthy();
    expect(screen.queryByText('Retired')).toBeNull();
  });
});
