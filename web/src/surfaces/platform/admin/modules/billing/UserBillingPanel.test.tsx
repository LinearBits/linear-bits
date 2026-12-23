/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Profile } from '@linearbits/shared/api/types';
import {
  clearAdminUserBilling,
  patchAdminUserBilling,
  type BillingState,
} from '@linearbits/shared/api/adminUsersApi';
import { createAdminBillingGrant } from '@linearbits/shared/billing/adminApi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { UserBillingPanel } from './UserBillingPanel';
import { getAdminUserBillingResult, resyncUserBilling } from './billingUserApi';

const unsavedWarning = vi.hoisted(() => vi.fn());
const canEditBilling = vi.hoisted(() => vi.fn());
const isOwner = vi.hoisted(() => vi.fn());

vi.mock('@admin/shell/forms/adminFormUi', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/forms/adminFormUi')>(
    '@admin/shell/forms/adminFormUi',
  );
  return { ...actual, useUnsavedChangesWarning: unsavedWarning };
});

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: canEditBilling,
  useAdminModulePermission: canEditBilling,
  useAdminRole: () => 'admin',
  useIsPlatformOwner: isOwner,
}));

// Like the real dialog, a thrown confirm stays open and shows its message.
vi.mock('@admin/shell/overlays', async () => {
  const { useState } = await import('react');
  return {
    ConfirmDialog: ({
      open,
      title,
      description,
      confirmLabel,
      onConfirm,
    }: {
      open: boolean;
      title: string;
      description: string;
      confirmLabel: string;
      onConfirm: () => Promise<void>;
    }) => {
      const [error, setError] = useState('');
      return open ? (
        <div role="dialog" aria-label={title}>
          <p>{title}</p>
          <p data-testid="confirm-description">{description}</p>
          {error ? <p role="alert">{error}</p> : null}
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              void onConfirm().catch((err: unknown) =>
                setError(err instanceof Error ? err.message : 'Action failed'),
              )
            }
          >
            {confirmLabel}
          </button>
        </div>
      ) : null;
    },
  };
});

vi.mock('./CreditSheet', () => ({ CreditSheet: () => null }));
vi.mock('./LearnTokenSheet', () => ({ LearnTokenSheet: () => null }));

// The panel remounts per subscriber, so it must take its plan ids from the
// workbench rather than reading the billing catalog itself on every selection.
vi.mock('./usePlanOptions', () => ({
  usePlanOptions: () => {
    throw new Error('UserBillingPanel must not read the plan catalog itself');
  },
}));

vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  createAdminBillingGrant: vi.fn(),
}));

vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  clearAdminUserBilling: vi.fn(),
  patchAdminUserBilling: vi.fn(),
}));

vi.mock('./billingUserApi', () => ({
  getAdminUserBillingResult: vi.fn(),
  resyncUserBilling: vi.fn(),
  // SupportBillingPanel loads payment history on mount; without these the
  // panel's effect throws inside an unrelated billing assertion.
  getUserPayments: vi.fn().mockResolvedValue({
    ok: true,
    data: { payments: [], refunds: [], stripe_customer_id: '' },
  }),
  refundUserCharge: vi.fn(),
  changeUserSubscription: vi.fn(),
  extendUserTrial: vi.fn(),
}));

const user: Profile = {
  id: 'user-1',
  email: 'ada@example.com',
  display_name: 'Ada',
  avatar_seed: 'ada',
  is_admin: false,
  admin_role: '',
  is_anonymous: false,
  xp: 20,
  level: 2,
  plan_id: 'pro',
  subscription_status: 'comp',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function billing(overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    status: 200,
    data: {
      plan_id: 'pro',
      subscription_status: 'comp',
      current_period_end: '2026-08-31T23:59:59Z',
      stripe_customer_id: '',
      stripe_subscription_id: '',
      ...overrides,
    } as BillingState,
  } as Awaited<ReturnType<typeof getAdminUserBillingResult>>;
}

function successfulPatch(data: Record<string, unknown> = {}) {
  return {
    ok: true,
    status: 200,
    data: {
      profile_id: 'user-1',
      plan_id: 'starter',
      subscription_status: 'comp',
      current_period_end: '2026-08-31T23:59:59Z',
      ...data,
    },
  } as unknown as Awaited<ReturnType<typeof patchAdminUserBilling>>;
}

function renderPanel(onUpdated = vi.fn()) {
  return {
    onUpdated,
    ...render(
      <ToastProvider>
        <UserBillingPanel
          user={user}
          onUpdated={onUpdated}
          // `team` is an active catalog plan the server's NormalizePlanID would
          // coerce to `free`, so the workbench never hands it to this panel.
          assignablePlanIds={['free', 'starter', 'pro']}
        />
      </ToastProvider>,
    ),
  };
}

beforeEach(() => {
  canEditBilling.mockReturnValue(true);
  isOwner.mockReturnValue(true);
  vi.mocked(getAdminUserBillingResult).mockResolvedValue(billing());
  vi.mocked(patchAdminUserBilling).mockResolvedValue(successfulPatch());
  vi.mocked(createAdminBillingGrant).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, id: 'grant-1', replayed: false },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('UserBillingPanel', () => {
  it('offers re-sync with an explicit Stripe reference when no subscription is on file', async () => {
    // The webhook never landed, so `stripe_subscription_id` is empty — which is
    // exactly when re-sync is needed and exactly when it used to be hidden.
    vi.mocked(resyncUserBilling).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        profile_id: 'user-1',
        plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: null,
      },
    });
    renderPanel();
    await screen.findByDisplayValue('pro');

    fireEvent.change(screen.getByPlaceholderText(/sub_/), { target: { value: 'cs_test_123' } });
    fireEvent.click(screen.getByRole('button', { name: /Re-sync from Stripe/ }));

    await waitFor(() => expect(resyncUserBilling).toHaveBeenCalledWith('user-1', 'cs_test_123'));
  });

  it('clears the loading state after a rejected billing load', async () => {
    vi.mocked(getAdminUserBillingResult).mockRejectedValue(new Error('billing load offline'));
    renderPanel();

    expect(await screen.findByText('billing load offline')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy();
  });

  it('refuses to edit a billing record it could not read, and retries instead', async () => {
    // The read answers a status, not a rejection: a 403 or a 500 used to fall
    // through to the profiles list row and the next save nulled the real
    // renewal date.
    vi.mocked(getAdminUserBillingResult).mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'billing lookup failed',
    } as Awaited<ReturnType<typeof getAdminUserBillingResult>>);
    renderPanel();

    expect(await screen.findByText('billing lookup failed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save billing' })).toBeNull();
    expect(screen.queryByDisplayValue('pro')).toBeNull();
    expect(patchAdminUserBilling).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(await screen.findByDisplayValue('pro')).toBeTruthy();
    expect(screen.getByDisplayValue('2026-08-31')).toBeTruthy();
  });

  it('gives a read-only operator no editable control and no unsaved-changes prompt', async () => {
    canEditBilling.mockReturnValue(false);
    renderPanel();

    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    expect(plan.disabled).toBe(true);
    expect((screen.getByDisplayValue('comp') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByDisplayValue('2026-08-31') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save billing' })).toBeNull();
    expect(unsavedWarning).toHaveBeenLastCalledWith(false);
    // The wallet reads are billing view access, so the viewer can open both.
    expect(screen.getByRole('button', { name: 'Jobs credits' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Learn tokens' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Adjust Jobs credits' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Re-sync/ })).toBeNull();
  });

  it('lets a billing manager edit, but keeps the paid choices owner-only', async () => {
    // Mirrors paidBillingOverride in internal/admin/handler.go: a manager may
    // write free/none or free/canceled; anything paid is refused with a 403.
    isOwner.mockReturnValue(false);
    renderPanel();

    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    expect(plan.disabled).toBe(false);
    expect((screen.getByRole('option', { name: 'free' }) as HTMLOptionElement).disabled).toBe(
      false,
    );
    expect((screen.getByRole('option', { name: 'starter' }) as HTMLOptionElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('option', { name: 'active' }) as HTMLOptionElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('option', { name: 'comp' }) as HTMLOptionElement).disabled).toBe(true);
    expect(screen.getByText(/Only the platform owner can grant paid billing/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Adjust Jobs credits' })).toBeTruthy();

    // Loaded pro/comp is itself a paid override, so the untouched draft cannot
    // be submitted by a manager; the downgrade to free/none can.
    fireEvent.change(plan, { target: { value: 'free' } });
    const save = screen.getByRole('button', { name: 'Save billing' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByDisplayValue('comp'), { target: { value: 'none' } });
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(unsavedWarning).toHaveBeenLastCalledWith(true);

    fireEvent.click(save);
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
    await waitFor(() =>
      expect(patchAdminUserBilling).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ plan_id: 'free', subscription_status: 'none' }),
      ),
    );
  });

  it('names what is loading instead of a bare spinner', async () => {
    renderPanel();
    expect(screen.getByText('Loading billing…')).toBeTruthy();
    await screen.findByDisplayValue('pro');
  });

  it('ends a one-month comp on the last day of a shorter month', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-31T12:00:00Z'));
    try {
      renderPanel();
      await screen.findByDisplayValue('2026-08-31');
      fireEvent.click(screen.getByRole('button', { name: '1 mo' }));
      expect(screen.getByDisplayValue('2027-02-28')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: '3 mo' }));
      expect(screen.getByDisplayValue('2027-04-30')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('describes the ignored period end through the field hint', async () => {
    renderPanel();
    const status = (await screen.findByDisplayValue('comp')) as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'active' } });
    const period = screen.getByDisplayValue('2026-08-31') as HTMLInputElement;
    const described = period.getAttribute('aria-describedby') ?? '';
    expect(described).not.toBe('');
    const hint = described
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ');
    expect(hint).toMatch(/Ignored for active/);
  });

  it('re-reads its own Stripe state after a re-sync instead of waiting to be remounted', async () => {
    vi.mocked(getAdminUserBillingResult)
      .mockResolvedValueOnce(billing())
      .mockResolvedValueOnce(
        billing({
          plan_id: 'pro',
          subscription_status: 'active',
          stripe_subscription_id: 'sub_live',
        }),
      );
    vi.mocked(resyncUserBilling).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        profile_id: 'user-1',
        plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: null,
      },
    });
    renderPanel();
    await screen.findByDisplayValue('pro');
    expect(screen.queryByText(/sub_live/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Re-sync from Stripe/ }));

    expect(await screen.findByText(/sub_live/)).toBeTruthy();
    expect(screen.getByDisplayValue('active')).toBeTruthy();
  });

  it('keeps unsaved state and recovers controls after a rejected save', async () => {
    vi.mocked(patchAdminUserBilling).mockRejectedValue(new Error('billing mutation offline'));
    renderPanel();
    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    fireEvent.change(plan, { target: { value: 'starter' } });

    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    expect(unsavedWarning).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    expect(await screen.findByText('billing mutation offline')).toBeTruthy();
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Save billing' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('requires confirmation before clearing complimentary billing', async () => {
    const onUpdated = vi.fn();
    vi.mocked(clearAdminUserBilling).mockResolvedValue({
      ok: true,
      status: 200,
      data: null,
    } as Awaited<ReturnType<typeof clearAdminUserBilling>>);
    renderPanel(onUpdated);
    await screen.findByDisplayValue('pro');

    fireEvent.click(screen.getByRole('button', { name: 'Clear comp' }));
    expect(clearAdminUserBilling).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Clear complimentary billing?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear comp' }));

    await waitFor(() => expect(clearAdminUserBilling).toHaveBeenCalledWith('user-1'));
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('names the plan transition in a confirm before the override is written', async () => {
    // Two adjacent selects are all that stand between a misclick and downgrading
    // a paying customer, and the server normalises rather than rejects.
    renderPanel();
    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    fireEvent.change(plan, { target: { value: 'free' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));

    expect(patchAdminUserBilling).not.toHaveBeenCalled();
    const description = screen.getByTestId('confirm-description').textContent ?? '';
    expect(description).toContain('ada@example.com');
    expect(description).toContain('pro/comp');
    expect(description).toContain('free/comp');
    expect(description).toContain('next session refresh');

    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
    await waitFor(() => expect(patchAdminUserBilling).toHaveBeenCalledTimes(1));
  });

  it('keeps Save disabled while clean and answers ⌘S with the same confirm', async () => {
    renderPanel();
    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    // A second press used to re-PATCH unchanged values, writing a redundant
    // billing_change row into the audit log the overview renders.
    expect(
      (screen.getByRole('button', { name: 'Save billing' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    // Nothing is registered while clean, so ⌘S falls through to the browser.
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    expect(screen.queryByRole('button', { name: 'Apply change' })).toBeNull();

    fireEvent.change(plan, { target: { value: 'starter' } });
    fireEvent.keyDown(window, { key: 's', metaKey: true });

    expect(screen.getByRole('button', { name: 'Apply change' })).toBeTruthy();
    expect(patchAdminUserBilling).not.toHaveBeenCalled();
  });

  it('offers only server-assignable plans and pins the current one', async () => {
    // Picking a catalog plan the server does not accept wrote the customer to
    // `free` — a silent downgrade — so the assignment select carries the
    // assignable list, not the (wider) filter list.
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(billing({ plan_id: 'enterprise' }));
    renderPanel();

    const plan = (await screen.findByDisplayValue('enterprise')) as HTMLSelectElement;
    expect(Array.from(plan.options).map((option) => option.value)).toEqual([
      'enterprise',
      'free',
      'starter',
      'pro',
    ]);
  });

  it('preserves unknown plan and subscription values when saving another field', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ plan_id: 'enterprise', subscription_status: 'paused' }),
    );
    vi.mocked(patchAdminUserBilling).mockResolvedValue(
      successfulPatch({
        plan_id: 'enterprise',
        subscription_status: 'paused',
        current_period_end: '2026-09-30T23:59:59Z',
      }),
    );
    renderPanel();
    expect(await screen.findByDisplayValue('enterprise')).toBeTruthy();
    expect(screen.getByDisplayValue('paused')).toBeTruthy();

    fireEvent.change(screen.getByDisplayValue('2026-08-31'), {
      target: { value: '2026-09-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    await waitFor(() => {
      expect(patchAdminUserBilling).toHaveBeenCalledWith('user-1', {
        plan_id: 'enterprise',
        subscription_status: 'paused',
        current_period_end: '2026-09-30T23:59:59Z',
      });
    });
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).toBeNull());
  });

  it('renders the saved state the server returned instead of the submitted values', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ plan_id: 'enterprise', subscription_status: 'paused' }),
    );
    // The server normalizes unknown plan ids to free; showing the submitted
    // value would leave the operator believing a comp plan was granted.
    vi.mocked(patchAdminUserBilling).mockResolvedValue(
      successfulPatch({
        plan_id: 'free',
        subscription_status: 'active',
        current_period_end: '2026-12-31T23:59:59Z',
      }),
    );
    renderPanel();
    await screen.findByDisplayValue('enterprise');

    // Save is dirty-gated, so the transition has to exist before it can fire.
    fireEvent.change(screen.getByDisplayValue('2026-08-31'), { target: { value: '2026-09-30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    await waitFor(() => expect(screen.getByDisplayValue('free')).toBeTruthy());
    expect(screen.getByDisplayValue('active')).toBeTruthy();
    expect(screen.getByDisplayValue('2026-12-31')).toBeTruthy();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect(screen.getByText(/adjusted/i)).toBeTruthy();
  });

  it('keeps the draft dirty when the billing response is incomplete', async () => {
    vi.mocked(patchAdminUserBilling).mockResolvedValue({
      ok: false,
      status: 200,
      error: 'Response was empty — please try again',
    });
    renderPanel();
    const plan = (await screen.findByDisplayValue('pro')) as HTMLSelectElement;
    fireEvent.change(plan, { target: { value: 'starter' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    await waitFor(() =>
      expect(screen.getByText('Response was empty — please try again')).toBeTruthy(),
    );
    // A refused write used to resolve the confirm — which closes it as though
    // it had landed — and report itself only in a toast behind the dialog.
    const dialog = screen.getByRole('dialog', { name: 'Apply this billing change?' });
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'Response was empty — please try again',
    );
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    expect(screen.getByDisplayValue('starter')).toBeTruthy();
  });
});

describe('the console does not offer writes Stripe will contradict', () => {
  beforeEach(() => {
    canEditBilling.mockReturnValue(true);
    vi.mocked(resyncUserBilling).mockResolvedValue({ ok: true, status: 200, data: {} } as never);
  });
  afterEach(cleanup);

  const clearButton = async () =>
    (await screen.findByRole('button', { name: 'Clear comp' })) as HTMLButtonElement;

  // "Clear comp" nulls stripe_subscription_id. Run against a live subscriber
  // that cancels nothing at Stripe, closes the customer's billing portal (which
  // needs the id), and defeats the double-subscription guard in
  // billing.startCheckout — which reads this row rather than Stripe. The
  // customer then sees Free, subscribes again, and is billed twice.
  it('refuses Clear comp while Stripe is still billing', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ subscription_status: 'active', stripe_subscription_id: 'sub_live' }),
    );
    renderPanel();

    const clear = await clearButton();
    await waitFor(() => expect(clear.disabled).toBe(true));
    expect(clear.getAttribute('title')).toMatch(/live Stripe subscription/i);
  });

  // A member who cancelled in the portal stays active until the period ends;
  // support has to see that before overriding or refunding.
  it('shows when a live subscription is set to cancel', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({
        subscription_status: 'active',
        stripe_subscription_id: 'sub_live',
        current_period_end: '2026-12-01T10:31:00Z',
        cancel_at_period_end: true,
        cancel_at: null,
      }),
    );
    renderPanel();

    const when = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date('2026-12-01T10:31:00Z'));
    expect(await screen.findByText(`cancels: ${when} · at period end`)).toBeTruthy();
  });

  it('says nothing about cancelling for a renewing subscription or a gift', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ subscription_status: 'active', stripe_subscription_id: 'sub_live' }),
    );
    renderPanel();
    expect(await screen.findByText('subscription: sub_live')).toBeTruthy();
    expect(screen.queryByText(/cancels:/)).toBeNull();
    cleanup();

    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({
        subscription_status: 'comp',
        stripe_customer_id: 'cus_1',
        cancel_at_period_end: true,
        cancel_at: '2026-12-01T10:31:00Z',
      }),
    );
    renderPanel();
    expect(await screen.findByText('customer: cus_1')).toBeTruthy();
    expect(screen.queryByText(/cancels:/)).toBeNull();
  });

  it('still allows Clear comp on a genuine comp', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ subscription_status: 'comp', stripe_subscription_id: '' }),
    );
    renderPanel();

    const clear = await clearButton();
    await waitFor(() => expect(clear.disabled).toBe(false));
  });

  it('allows Clear comp once Stripe has stopped billing', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ subscription_status: 'canceled', stripe_subscription_id: 'sub_old' }),
    );
    renderPanel();

    const clear = await clearButton();
    await waitFor(() => expect(clear.disabled).toBe(false));
  });

  // The entitlement resolver ignores current_period_end for active/trialing, so
  // "Pro until 31 Dec" was really "Pro, forever, free". The field was offered
  // for every status and the confirm dialog said it applied.
  it('disables the period end for a status that ignores it', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(billing());
    renderPanel();

    const status = (await screen.findByDisplayValue('comp')) as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'active' } });

    await waitFor(() =>
      expect((screen.getByDisplayValue('2026-08-31') as HTMLInputElement).disabled).toBe(true),
    );
    expect(screen.getByText(/renewals are owned by Stripe/i)).toBeTruthy();
  });

  it('keeps the period end editable for a comp, which is how a grant expires', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(billing());
    renderPanel();

    const period = (await screen.findByDisplayValue('2026-08-31')) as HTMLInputElement;
    await waitFor(() => expect(period.disabled).toBe(false));
  });

  // The date field holds a day; re-sending it untouched moved a Stripe period
  // end of 10:31 to 23:59:59 whenever only the plan or status changed.
  it('leaves an untouched period end out of the save', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(
      billing({ subscription_status: 'past_due', current_period_end: '2026-08-31T10:31:00Z' }),
    );
    vi.mocked(patchAdminUserBilling).mockResolvedValue(
      successfulPatch({
        plan_id: 'pro',
        subscription_status: 'canceled',
        current_period_end: '2026-08-31T10:31:00Z',
      }),
    );
    renderPanel();

    const status = (await screen.findByDisplayValue('past_due')) as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'canceled' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    await waitFor(() => {
      expect(patchAdminUserBilling).toHaveBeenCalledWith('user-1', {
        plan_id: 'pro',
        subscription_status: 'canceled',
      });
    });
  });

  it('omits a stale period end when saving a status that ignores it', async () => {
    vi.mocked(getAdminUserBillingResult).mockResolvedValue(billing());
    renderPanel();

    const status = (await screen.findByDisplayValue('comp')) as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'active' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save billing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));

    await waitFor(() => {
      expect(patchAdminUserBilling).toHaveBeenCalledWith('user-1', {
        plan_id: 'pro',
        subscription_status: 'active',
      });
    });
    expect(vi.mocked(patchAdminUserBilling).mock.calls[0]?.[1]).not.toHaveProperty(
      'current_period_end',
    );
  });
});
