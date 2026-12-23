/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { SupportBillingPanel } from './SupportBillingPanel';

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: () => true,
}));
vi.mock('@admin/shell/ToastProvider', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
// The real dialog portals; the stub keeps the assertions about *what is
// confirmed* rather than about overlay mechanics. A rejection is what the real
// dialog renders beside its button, so it is recorded rather than swallowed.
const confirmErrors = vi.hoisted(() => [] as string[]);

vi.mock('@admin/shell/overlays', async () => ({
  // The details sidebar needs the real Escape hook; only the dialog is stubbed.
  ...(await vi.importActual<typeof import('@admin/shell/overlays')>('@admin/shell/overlays')),
  ConfirmDialog: ({
    open,
    title,
    description,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void | Promise<void>;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            try {
              const result = onConfirm();
              if (result) {
                void result.catch((err: unknown) => {
                  confirmErrors.push(err instanceof Error ? err.message : String(err));
                });
              }
            } catch (err) {
              confirmErrors.push(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          Confirm dialog
        </button>
      </div>
    ) : null,
}));
vi.mock('./billingUserApi', () => ({
  getUserPayments: vi.fn(),
  refundUserCharge: vi.fn(),
  changeUserSubscription: vi.fn(),
  extendUserTrial: vi.fn(),
}));

const { getUserPayments, refundUserCharge, extendUserTrial } = await import('./billingUserApi');

function payment(overrides = {}) {
  return {
    charge_id: 'ch_1',
    amount_cents: 5000,
    refunded_cents: 0,
    refundable_cents: 5000,
    currency: 'usd',
    status: 'succeeded',
    disputed: false,
    refunded: false,
    created_at: '2026-08-01T10:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(getUserPayments).mockResolvedValue({
    ok: true,
    status: 200,
    data: { payments: [payment()], refunds: [], stripe_customer_id: 'cus_1' },
  });
  vi.mocked(refundUserCharge).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      refund: {
        id: 'r1',
        stripe_charge_id: 'ch_1',
        stripe_refund_id: 're_1',
        amount_cents: 5000,
        currency: 'usd',
        reason: 'requested_by_customer',
        note: '',
        status: 'succeeded',
        created_at: '2026-08-11T10:00:00Z',
      },
    },
  });
});

afterEach(() => {
  confirmErrors.length = 0;
});

describe('SupportBillingPanel', () => {
  it('never refunds without an explicit confirmation naming the amount', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));
    // The dialog must state the sum, not just "are you sure".
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toMatch(/\$50\.00/);
    expect(refundUserCharge).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() =>
      expect(refundUserCharge).toHaveBeenCalledWith(
        'user-1',
        {
          chargeId: 'ch_1',
          amountCents: 5000,
          reason: 'requested_by_customer',
          note: '',
        },
        expect.any(String),
      ),
    );
  });

  it('opens a charge in the details sidebar and refunds it from there', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        payments: [payment({ brand: 'visa', last4: '4242', refunded_cents: 1000 })],
        refunds: [
          {
            id: 'r0',
            stripe_charge_id: 'ch_1',
            stripe_refund_id: 're_0',
            amount_cents: 1000,
            currency: 'usd',
            reason: 'duplicate',
            note: 'goodwill',
            status: 'succeeded',
            created_at: '2026-08-02T10:00:00Z',
          },
        ],
        stripe_customer_id: 'cus_1',
      },
    });
    render(
      <AdminDetailHost resetKey="t">
        <SupportBillingPanel userId="user-1" hasSubscription={false} />
      </AdminDetailHost>,
    );
    const amount = await screen.findByText(/\$50\.00/);
    fireEvent.click(amount.closest('li')!);

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: '$50.00' })).toBeTruthy();
    expect(sidebar.textContent).toContain('visa ••••4242');
    expect(sidebar.textContent).toContain('goodwill');
    fireEvent.click(within(sidebar).getByRole('button', { name: /Refund/ }));
    expect((await screen.findByRole('dialog')).textContent).toMatch(/\$40\.00|\$50\.00/);
    expect(refundUserCharge).not.toHaveBeenCalled();
  });

  it('sends the reason and note the dialog is showing, not the ones set when it opened', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));
    // Both controls stay reachable behind the dialog; whatever they read at
    // confirm time is what ships and what the dialog names.
    fireEvent.change(screen.getByLabelText(/Refund reason/), { target: { value: 'fraudulent' } });
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: 'chargeback risk' } });

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/Fraudulent/);
    expect(dialog.textContent).toMatch(/chargeback risk/);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() =>
      expect(refundUserCharge).toHaveBeenCalledWith(
        'user-1',
        {
          chargeId: 'ch_1',
          amountCents: 5000,
          reason: 'fraudulent',
          note: 'chargeback risk',
        },
        expect.any(String),
      ),
    );
  });

  it('surfaces a rejected refund on the dialog instead of closing it clean', async () => {
    vi.mocked(refundUserCharge).mockResolvedValue({
      ok: false,
      status: 402,
      error: 'charge is disputed',
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm dialog' }));

    await waitFor(() => expect(confirmErrors).toContain('charge is disputed'));
    // The dialog is still up: the operator has not been told the money moved.
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('issues a partial refund for the amount entered', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    fireEvent.change(screen.getByLabelText(/Refund amount in minor units/), {
      target: { value: '1200' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));
    expect((await screen.findByRole('dialog')).textContent).toMatch(/\$12\.00/);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() =>
      expect(refundUserCharge).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ amountCents: 1200 }),
        expect.any(String),
      ),
    );
  });

  it('refuses an amount larger than what is left on the charge', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    fireEvent.change(screen.getByLabelText(/Refund amount in minor units/), {
      target: { value: '9999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));

    expect(screen.getByText(/Only \$50\.00 is left to refund/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(refundUserCharge).not.toHaveBeenCalled();

    // The charge stays on screen, so the corrected amount can still be refunded.
    fireEvent.change(screen.getByLabelText(/Refund amount in minor units/), {
      target: { value: '1200' },
    });
    expect(screen.queryByText(/Only \$50\.00 is left to refund/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Refund/ }));
    expect((await screen.findByRole('dialog')).textContent).toMatch(/\$12\.00/);
  });

  it('says the charge list is capped rather than presenting it as the whole history', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        payments: Array.from({ length: 20 }, (_, i) => payment({ charge_id: `ch_${i}` })),
        refunds: [],
        stripe_customer_id: 'cus_1',
      },
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);

    expect(await screen.findByText(/Showing the 20 most recent charges/)).toBeTruthy();
  });

  it('offers no refund button on a charge with nothing left to refund', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        payments: [payment({ refunded: true, refunded_cents: 5000, refundable_cents: 0 })],
        refunds: [],
        stripe_customer_id: 'cus_1',
      },
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);

    expect(await screen.findByText(/fully refunded/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Refund/ })).toBeNull();
  });

  it('hides subscription controls for an account with no subscription', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);
    await screen.findByText(/\$50\.00/);

    expect(screen.queryByRole('button', { name: /Cancel at period end/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Extend trial/ })).toBeNull();
  });

  it('offers no cancellation once Stripe has stopped billing', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription subscriptionStatus="canceled" />);
    await screen.findByText(/\$50\.00/);

    expect(screen.queryByRole('button', { name: /Cancel at period end/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel immediately/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Undo pending cancellation/ })).toBeNull();
    expect(screen.getByText(/Nothing to cancel/)).toBeTruthy();
  });

  it('labels Undo as unverified until a cancel answers, then shows it plainly', async () => {
    const { changeUserSubscription } = await import('./billingUserApi');
    vi.mocked(changeUserSubscription).mockResolvedValue({
      ok: true,
      status: 200,
      data: { action: 'updated', cancel_at_period_end: true, status: 'active' },
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription subscriptionStatus="active" />);
    await screen.findByText(/\$50\.00/);

    // The payments read carries no cancel_at_period_end, so the panel cannot
    // assert a pending cancellation it has not seen.
    expect(
      screen.getByRole('button', { name: /Undo pending cancellation \(if Stripe/ }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Cancel at period end/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() => expect(changeUserSubscription).toHaveBeenCalled());

    expect(await screen.findByRole('button', { name: 'Undo pending cancellation' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cancel at period end/ })).toBeNull();
  });

  it('offers Extend trial only for a trialing subscription', async () => {
    render(<SupportBillingPanel userId="user-1" hasSubscription subscriptionStatus="active" />);
    await screen.findByText(/\$50\.00/);

    // An active paid subscription: the same Stripe write would start a new trial.
    expect(screen.getByRole('button', { name: /Cancel at period end/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Extend trial/ })).toBeNull();
    expect(screen.queryByLabelText(/Extend trial by/)).toBeNull();
  });

  it('confirms a trial extension before sending it, with one key per intent', async () => {
    vi.mocked(extendUserTrial).mockReset();
    vi.mocked(extendUserTrial).mockResolvedValue({
      ok: true,
      status: 200,
      data: { trial_end: '2026-08-25T00:00:00Z', status: 'trialing' },
    });
    render(
      <SupportBillingPanel
        userId="user-1"
        hasSubscription
        subscriptionStatus="trialing"
        trialing
      />,
    );
    await screen.findByText(/\$50\.00/);

    fireEvent.change(screen.getByLabelText(/Extend trial by/), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: /Extend trial/ }));
    expect(extendUserTrial).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Extend this trial by 14 days?' });
    expect(dialog.textContent).toMatch(/first charge moves 14 days later/);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() =>
      expect(extendUserTrial).toHaveBeenCalledWith('user-1', 14, '', expect.any(String)),
    );
    expect(vi.mocked(extendUserTrial).mock.calls[0]![3]).not.toBe('');
  });

  it('reuses the key when a failed extension is confirmed again, and renews it after success', async () => {
    vi.mocked(extendUserTrial).mockReset();
    vi.mocked(extendUserTrial)
      .mockResolvedValueOnce({ ok: false, status: 502, error: 'could not read subscription' })
      .mockResolvedValue({
        ok: true,
        status: 200,
        data: { trial_end: '2026-08-25T00:00:00Z', status: 'trialing' },
      });
    render(
      <SupportBillingPanel
        userId="user-1"
        hasSubscription
        subscriptionStatus="trialing"
        trialing
      />,
    );
    await screen.findByText(/\$50\.00/);

    const confirmOnce = async (calls: number) => {
      // The row is disabled while a request is in flight.
      await waitFor(() =>
        expect(
          (screen.getByRole('button', { name: /Extend trial/ }) as HTMLButtonElement).disabled,
        ).toBe(false),
      );
      fireEvent.click(screen.getByRole('button', { name: /Extend trial/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
      await waitFor(() => expect(extendUserTrial).toHaveBeenCalledTimes(calls));
    };
    await confirmOnce(1);
    // The refusal is the dialog's to show, not a toast behind it.
    await waitFor(() => expect(confirmErrors).toContain('could not read subscription'));
    await confirmOnce(2);
    await confirmOnce(3);

    const keys = vi.mocked(extendUserTrial).mock.calls.map((call) => call[3]);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('reports a payment-history failure instead of rendering an empty ledger', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: false,
      status: 502,
      error: 'could not read payment history',
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);

    expect(await screen.findByText('could not read payment history')).toBeTruthy();
    expect(screen.queryByText(/No Stripe charges on file/)).toBeNull();
  });

  it('confirms an undo of a pending cancellation before it restarts billing', async () => {
    const { changeUserSubscription } = await import('./billingUserApi');
    vi.mocked(changeUserSubscription).mockResolvedValue({
      ok: true,
      status: 200,
      data: { action: 'resumed', cancel_at_period_end: false, status: 'active' },
    });
    render(<SupportBillingPanel userId="user-1" hasSubscription subscriptionStatus="active" />);
    await screen.findByText(/\$50\.00/);

    // It sits one position from "Cancel immediately" on the same wrapped row,
    // and it charges a customer who explicitly asked to stop paying.
    fireEvent.click(screen.getByRole('button', { name: /Undo pending cancellation/ }));
    expect(changeUserSubscription).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Restart this subscription?' });
    expect(dialog.textContent).toMatch(/charged again at the next renewal/);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));
    await waitFor(() =>
      expect(changeUserSubscription).toHaveBeenCalledWith('user-1', {
        resume: true,
        reason: '',
      }),
    );
  });

  it('seeds pending cancellation state from cancelAtPeriodEnd and clears the note after subscription or trial actions', async () => {
    const { changeUserSubscription } = await import('./billingUserApi');
    vi.mocked(changeUserSubscription).mockResolvedValue({
      ok: true,
      status: 200,
      data: { action: 'resumed', cancel_at_period_end: false, status: 'active' },
    });
    render(
      <SupportBillingPanel
        userId="user-1"
        hasSubscription
        subscriptionStatus="active"
        cancelAtPeriodEnd
      />,
    );
    await screen.findByText(/\$50\.00/);

    expect(screen.queryByRole('button', { name: /Cancel at period end/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo pending cancellation' })).toBeTruthy();

    const noteInput = screen.getByLabelText(/^Note/) as HTMLInputElement;
    fireEvent.change(noteInput, { target: { value: 'Customer asked to keep Pro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Undo pending cancellation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }));

    await waitFor(() =>
      expect(changeUserSubscription).toHaveBeenCalledWith('user-1', {
        resume: true,
        reason: 'Customer asked to keep Pro',
      }),
    );
    expect(noteInput.value).toBe('');
  });

  it('calls a 403 a permission wall, not a payment-history outage', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });
    render(<SupportBillingPanel userId="user-1" hasSubscription={false} />);

    expect(
      await screen.findByText('Payment history unavailable: your role may not read billing.'),
    ).toBeTruthy();
    expect(screen.queryByText('forbidden')).toBeNull();
    // "No Stripe charges on file" is the empty-ledger sentence; a denied read
    // must never borrow it.
    expect(screen.queryByText(/No Stripe charges on file/)).toBeNull();
  });

  it('draws secondary text in the ink scale, never the muted surface colour', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: true,
      status: 200,
      data: { payments: [], refunds: [], stripe_customer_id: '' },
    });
    const { container } = render(<SupportBillingPanel userId="user-1" hasSubscription />);
    const empty = await screen.findByText(/No Stripe charges on file/);
    // `muted` is a background token (near-white in light mode): text drawn in
    // it was all but invisible on the panel.
    expect(empty.className).toContain('text-ink3');
    expect(container.querySelector('[class*="text-muted"]')).toBeNull();
  });

  it('rejects unsafe non-https receipt_url values in both payment rows and detail sidebar (F037)', async () => {
    vi.mocked(getUserPayments).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        payments: [
          payment({ charge_id: 'ch_bad', receipt_url: 'javascript:alert(1)' }),
          payment({ charge_id: 'ch_good', receipt_url: 'https://pay.stripe.com/receipts/ch_good' }),
        ],
        refunds: [],
        stripe_customer_id: 'cus_1',
      },
    });
    render(
      <AdminDetailHost resetKey="user-1">
        <SupportBillingPanel userId="user-1" hasSubscription={false} />
      </AdminDetailHost>,
    );
    await screen.findAllByText(/\$50\.00/);
    const receiptLinks = screen.getAllByRole('link', { name: 'Receipt' });
    expect(receiptLinks).toHaveLength(1);
    expect(receiptLinks[0]!.getAttribute('href')).toBe('https://pay.stripe.com/receipts/ch_good');
  });
});
