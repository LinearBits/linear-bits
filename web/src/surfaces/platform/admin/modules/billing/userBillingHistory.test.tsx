/** @vitest-environment happy-dom */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserBillingHistorySection } from './UserBillingHistorySection';

const mockFetch = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: mockFetch,
}));

afterEach(cleanup);

describe('UserBillingHistorySection', () => {
  it('fetches only when opened, refreshes after a billing update and refuses another customer', async () => {
    mockFetch.mockClear();
    const timeline = {
      profile_id: 'u-1',
      subscription_events: [],
      grants: [],
      promo_redemptions: [],
      meter_ledger: [],
    };
    mockFetch
      .mockResolvedValueOnce({ ok: true, data: timeline })
      .mockResolvedValueOnce({ ok: true, data: { ...timeline, profile_id: 'u-2' } });
    const { rerender } = render(<UserBillingHistorySection userId="u-1" reloadNonce={0} />);
    expect(mockFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Load timeline' }));
    await screen.findByText('No subscription events recorded.');
    rerender(<UserBillingHistorySection userId="u-1" reloadNonce={1} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not match this history');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('tab', { name: 'Events (0)' })).toBeNull();
  });

  it('can review all fetched entries and collapse back to the latest twelve', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      data: {
        profile_id: 'u-1',
        grants: [],
        promo_redemptions: [],
        meter_ledger: [],
        subscription_events: Array.from({ length: 13 }, (_, id) => ({
          id,
          status: `status-${id}`,
          created_at: '2026-11-18T12:00:00Z',
        })),
      },
    });
    render(<UserBillingHistorySection userId="u-1" reloadNonce={0} defaultOpen />);
    const expand = await screen.findByRole('button', { name: 'Show all 13' });
    expect(screen.queryByText('status-12')).toBeNull();
    fireEvent.click(expand);
    expect(screen.getByText('status-12')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.queryByText('status-12')).toBeNull();
  });

  it('ignores late replies for the last customer and recovers from failed timeline reads', async () => {
    let finish!: (result: unknown) => void;
    const first = new Promise((resolve) => {
      finish = resolve;
    });
    mockFetch
      .mockReturnValueOnce(first)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        ok: true,
        data: {
          profile_id: 'u-2',
          subscription_events: [],
          grants: [],
          promo_redemptions: [],
          meter_ledger: [],
        },
      });
    const { rerender } = render(
      <UserBillingHistorySection userId="u-1" reloadNonce={0} defaultOpen />,
    );
    const signal = mockFetch.mock.lastCall?.[1]?.signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    rerender(<UserBillingHistorySection userId="u-2" reloadNonce={0} defaultOpen />);
    expect(signal.aborted).toBe(true);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Events (0)' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh billing history' }));
    await screen.findByText('No subscription events recorded.');
    await act(async () => {
      finish({
        ok: true,
        data: {
          profile_id: 'u-1',
          subscription_events: [{ id: 111, status: 'Other customer' }],
          grants: [],
          promo_redemptions: [],
          meter_ledger: [],
        },
      });
      await first;
    });
    expect(screen.queryByText('Other customer')).toBeNull();
    expect(screen.getByText('No subscription events recorded.')).toBeTruthy();
  });

  it('loads and switches across subscription events, grants, promos, and meter ledger tabs', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        profile_id: 'u-1',
        subscription_events: [
          {
            id: 11,
            status: 'active',
            previous_status: 'trialing',
            plan_id: 'pro',
            previous_plan: 'free',
            stripe_subscription_id: 'sub_123',
            cancel_reason: '',
            save_offer: '',
            created_at: '2026-11-18T12:00:00Z',
          },
        ],
        grants: [
          {
            id: 'g-1',
            source_kind: 'admin',
            reason: 'support comp',
            entitlement_key: 'premium_content',
            content_ref_type: '',
            content_ref_id: '',
            grant_amount: null,
            starts_at: '2026-11-01T00:00:00Z',
            expires_at: null,
            state: 'active',
          },
        ],
        promo_redemptions: [
          {
            code: 'LAUNCH30',
            plan_id: 'pro',
            interval: 'month',
            trial_days: 30,
            status: 'converted',
            started_at: '2026-10-18T00:00:00Z',
          },
        ],
        meter_ledger: [
          {
            id: 7,
            meter_key: 'sandbox_runs',
            delta: -1,
            reason: 'run_code',
            ref_id: 'run-1',
            period_ref: '2026-11-18',
            created_at: '2026-11-18T13:00:00Z',
          },
        ],
      },
    });

    render(<UserBillingHistorySection userId="u-1" reloadNonce={0} defaultOpen />);
    await waitFor(() => expect(screen.getByText(/active/)).toBeTruthy());

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Events (1)' }), { key: 'ArrowRight' });
    const grants = screen.getByRole('tab', { name: 'Grants (1)' });
    await waitFor(() => expect(document.activeElement).toBe(grants));
    expect(grants.getAttribute('aria-controls')).toBe(
      screen.getByRole('tabpanel', { name: 'Grants (1)' }).id,
    );
    expect(screen.getByText('premium_content')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Promos (1)' }));
    expect(screen.getByText('LAUNCH30')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Meter ledger (1)' }));
    expect(screen.getByText('sandbox_runs')).toBeTruthy();
  });
});
