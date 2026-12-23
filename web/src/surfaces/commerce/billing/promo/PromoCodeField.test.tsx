/**
 * @vitest-environment happy-dom
 */
import { StrictMode, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingInterval } from '@linearbits/shared/billing/types';

const fetchPromoCodePreview = vi.fn();

vi.mock('@/platform/api/billingApi', () => ({
  fetchPromoCodePreview: (...args: unknown[]) => fetchPromoCodePreview(...args),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => null }));

import {
  PROMO_STORAGE_KEY,
  parkPromoCode,
  pendingPromoCode,
  resetAcquisitionCampaignForTests,
} from '@/lib/analytics/acquisitionCampaign';
import { PromoCodeField } from './PromoCodeField';
import { usePromoCode } from './usePromoCode';

const VALID = {
  valid: true,
  code: 'FREEMONTH',
  trial_days: 30,
  headline: 'First month free',
  description: '',
  plan_ids: ['pro'],
  intervals: ['month', 'year'],
  card_required: true,
  expires_at: null,
};

function Harness({ initialCycle = 'month' }: { initialCycle?: BillingInterval }) {
  const [cycle, setCycle] = useState<BillingInterval>(initialCycle);
  const promo = usePromoCode({ planId: 'pro', interval: cycle });
  return (
    <>
      <button tabIndex={0} type="button" onClick={() => setCycle('week')}>
        weekly
      </button>
      <span data-testid="code-for">{promo.codeFor('pro', cycle) ?? 'none'}</span>
      <PromoCodeField promo={promo} planId="pro" interval={cycle} currency="usd" />
    </>
  );
}

describe('PromoCodeField', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAcquisitionCampaignForTests();
    fetchPromoCodePreview.mockReset();
    window.history.replaceState(null, '', '/pricing');
  });

  afterEach(() => cleanup());

  it('reports a parked code as pending from the first render, before the plan is known', () => {
    parkPromoCode('FREEMONTH');
    const seen: boolean[] = [];
    function Probe() {
      const promo = usePromoCode({ planId: null, interval: 'month' });
      seen.push(promo.pending === true);
      return null;
    }
    render(<Probe />);
    // A checkout resumed in that same commit must wait for the check.
    expect(seen[0]).toBe(true);
    expect(fetchPromoCodePreview).not.toHaveBeenCalled();
  });

  it('clears a draft and returns focus to the disclosure on a second Escape', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Have a promo code?' }));
    const input = screen.getByLabelText<HTMLInputElement>('Promo code');
    fireEvent.change(input, { target: { value: 'draft' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    fireEvent.keyDown(input, { key: 'Escape' });
    const toggle = screen.getByRole('button', { name: 'Have a promo code?' });
    await vi.waitFor(() => expect(document.activeElement).toBe(toggle));
    expect(fetchPromoCodePreview).not.toHaveBeenCalled();
  });

  it('starts collapsed and applies a typed code against the plan and cycle on screen', async () => {
    fetchPromoCodePreview.mockResolvedValue({ ok: true, status: 200, data: VALID });
    render(<Harness />);

    const toggle = screen.getByRole('button', { name: 'Have a promo code?' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Promo code')).toBeNull();
    expect(fetchPromoCodePreview).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText('Promo code'), { target: { value: 'freemonth' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    const chip = await screen.findByTestId('promo-applied');
    expect(fetchPromoCodePreview).toHaveBeenCalledWith(
      'FREEMONTH',
      'pro',
      'month',
      expect.any(AbortSignal),
    );
    expect(chip.textContent).toMatch(
      /^FREEMONTH · First month free — card required, \$0 today, renews .+ unless you cancel$/,
    );
    expect(screen.getByTestId('code-for').textContent).toBe('FREEMONTH');
    // Survives a sign-in round trip.
    expect(pendingPromoCode()).toBe('FREEMONTH');
  });

  it('shows the server message for a refused code and forgets it', async () => {
    parkPromoCode('OLDCODE');
    fetchPromoCodePreview.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        valid: false,
        code: 'OLDCODE',
        reason: 'expired',
        message: 'This promo code expired on 1 October.',
      },
    });
    render(<Harness />);

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'This promo code expired on 1 October.',
    );
    expect((screen.getByLabelText('Promo code') as HTMLInputElement).value).toBe('OLDCODE');
    expect(screen.getByLabelText('Promo code').getAttribute('aria-invalid')).toBe('true');
    expect(window.localStorage.getItem(PROMO_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId('code-for').textContent).toBe('none');
  });

  it('refuses a malformed code without calling the API', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Have a promo code?' }));
    fireEvent.change(screen.getByLabelText('Promo code'), { target: { value: 'a!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert').textContent).toMatch(/3–32 letters/);
    expect(fetchPromoCodePreview).not.toHaveBeenCalled();
  });

  it('auto-applies a code parked by a ?promo= landing', async () => {
    window.history.replaceState(null, '', '/pricing?promo=freemonth');
    fetchPromoCodePreview.mockResolvedValue({ ok: true, status: 200, data: VALID });
    render(<Harness />);
    expect(await screen.findByTestId('promo-applied')).toBeTruthy();
    expect(fetchPromoCodePreview).toHaveBeenCalledTimes(1);
    expect(fetchPromoCodePreview.mock.calls[0]?.[0]).toBe('FREEMONTH');
  });

  it('asks again when a sign-in cancels the preview mid-flight', async () => {
    parkPromoCode('FREEMONTH');
    fetchPromoCodePreview
      .mockResolvedValueOnce({
        ok: false,
        status: 0,
        error: 'Request audience changed',
        reason: 'audience-changed',
      })
      .mockResolvedValue({ ok: true, status: 200, data: VALID });
    render(<Harness />);
    expect(await screen.findByTestId('promo-applied')).toBeTruthy();
    expect(fetchPromoCodePreview).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps a code that only misses this cycle and says where it works', async () => {
    fetchPromoCodePreview.mockResolvedValue({ ok: true, status: 200, data: VALID });
    parkPromoCode('FREEMONTH');
    render(<Harness />);
    await screen.findByTestId('promo-applied');

    act(() => screen.getByRole('button', { name: 'weekly' }).click());
    expect(screen.getByTestId('promo-not-this-cycle').textContent).toBe(
      'FREEMONTH works on monthly and yearly billing — switch cycle to use it.',
    );
    expect(screen.getByTestId('code-for').textContent).toBe('none');
    expect(pendingPromoCode()).toBe('FREEMONTH');
  });

  it('removes an applied code', async () => {
    fetchPromoCodePreview.mockResolvedValue({ ok: true, status: 200, data: VALID });
    parkPromoCode('FREEMONTH');
    render(<Harness />);
    await screen.findByTestId('promo-applied');

    fireEvent.click(screen.getByRole('button', { name: 'Remove promo code FREEMONTH' }));
    await waitFor(() => expect(screen.queryByTestId('promo-applied')).toBeNull());
    expect(pendingPromoCode()).toBeNull();
    expect(screen.getByLabelText('Promo code')).toBeTruthy();
  });

  it('auto-applies a parked code cleanly under React.StrictMode without self-aborting into unreachable', async () => {
    parkPromoCode('FREEMONTH');
    fetchPromoCodePreview.mockImplementation(
      (_code: string, _plan: string, _interval: string, signal?: AbortSignal) =>
        new Promise((resolve) => {
          if (signal?.aborted) {
            resolve({ ok: false, status: 0, reason: 'aborted' });
            return;
          }
          signal?.addEventListener(
            'abort',
            () => resolve({ ok: false, status: 0, reason: 'aborted' }),
            { once: true },
          );
          setTimeout(() => {
            if (!signal?.aborted) {
              resolve({ ok: true, status: 200, data: VALID });
            }
          }, 10);
        }),
    );

    render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );
    expect(await screen.findByTestId('promo-applied')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('re-validates a plan_not_eligible promo code when planId changes and clears stuck checking state when disabled', async () => {
    parkPromoCode('PROONLY');
    fetchPromoCodePreview
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          valid: false,
          code: 'PROONLY',
          reason: 'plan_not_eligible',
          message: 'Only valid on Pro.',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ...VALID, code: 'PROONLY' },
      });

    function PlanSwitchHarness({
      planId,
      enabled = true,
    }: {
      planId: string | null;
      enabled?: boolean;
    }) {
      const promo = usePromoCode({ planId, interval: 'month', enabled });
      return (
        <div>
          <span data-testid="pending">{String(promo.pending)}</span>
          <span data-testid="status">{promo.state.status}</span>
        </div>
      );
    }

    const { rerender } = render(<PlanSwitchHarness planId="starter" />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('invalid'));
    expect(fetchPromoCodePreview).toHaveBeenCalledTimes(1);

    rerender(<PlanSwitchHarness planId="pro" />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('applied'));
    expect(fetchPromoCodePreview).toHaveBeenCalledTimes(2);
  });

  it('does not erase a parked promo code when the server replies already_subscribed', async () => {
    parkPromoCode('KEEPME');
    fetchPromoCodePreview.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        valid: false,
        code: 'KEEPME',
        reason: 'already_subscribed',
        message: 'Your account already has an active subscription.',
      },
    });
    render(<Harness />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(pendingPromoCode()).toBe('KEEPME');
  });
});
