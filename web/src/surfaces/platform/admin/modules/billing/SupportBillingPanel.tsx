import { createOperatorIntentKey } from './operatorIntentKey';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  BanIcon,
  CalendarPlusIcon,
  Loader2Icon,
  ReceiptIcon,
  Undo2Icon,
} from 'lucide-react';
import { safeExternalBillingUrl } from '@linearbits/shared/billing/helpers';
import { btnCls, dangerCls, Field, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { cn } from '@admin/lib/cn';
import {
  changeUserSubscription,
  extendUserTrial,
  getUserPayments,
  refundUserCharge,
  type AdminPayment,
  type AdminRefund,
  type RefundReason,
} from './billingUserApi';
import { formatMoney, stampedTime } from '@admin/lib/format';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import {
  recordCardClass,
  useDetailRows,
  type DetailRowSpec,
} from '@admin/shell/detail/useDetailRows';

/**
 * The money half of a support conversation.
 *
 * Everything here used to require a Stripe dashboard login, which meant refunds
 * were issued by whoever happened to have one and left no trace in the product.
 * Each action is gated on the billing-edit permission, audited server-side, and
 * — for refunds — confirmed against the exact amount before it fires.
 */

const REFUND_REASONS: { value: RefundReason; label: string }[] = [
  { value: 'requested_by_customer', label: 'Requested by customer' },
  { value: 'duplicate', label: 'Duplicate charge' },
  { value: 'fraudulent', label: 'Fraudulent' },
  { value: '', label: 'No reason recorded' },
];

const TRIAL_EXTENSION_DAYS = [3, 7, 14] as const;

/** Statuses Stripe can still cancel; a canceled or missing subscription has nothing left to stop. */
const CANCELABLE_STATUSES = ['active', 'trialing', 'past_due', 'unpaid'];

/**
 * The charge list the server returns is capped at this many with no cursor, so
 * an older charge is only refundable from Stripe itself. The panel says so
 * rather than presenting the page as the whole history.
 */
const PAYMENT_HISTORY_LIMIT = 20;

function money(cents: number, currency: string): string {
  return formatMoney(cents, { currency: currency || 'usd' });
}

function shortDate(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '—' : at.toISOString().slice(0, 10);
}

function ReceiptLink({ url }: { url: string | null | undefined }) {
  const safe = safeExternalBillingUrl(url);
  return safe ? (
    <a className={btnCls} href={safe} target="_blank" rel="noreferrer noopener">
      Receipt
    </a>
  ) : null;
}

/**
 * Cents the refund will send. Blank means the whole remaining balance — the
 * field exists so a goodwill refund smaller than the charge is reachable at all.
 */
function plannedRefundCents(charge: AdminPayment, raw: string): number {
  const trimmed = raw.trim();
  return trimmed ? Number(trimmed) : charge.refundable_cents;
}

function refundAmountProblem(charge: AdminPayment, cents: number): string {
  if (!Number.isInteger(cents) || cents <= 0) {
    return 'Refund amount must be a whole number of cents above zero.';
  }
  if (cents > charge.refundable_cents) {
    return `Only ${money(charge.refundable_cents, charge.currency)} is left to refund on this charge.`;
  }
  return '';
}

export function SupportBillingPanel({
  userId,
  hasSubscription,
  subscriptionStatus = '',
  trialing = false,
  cancelAtPeriodEnd = null,
  onUpdated,
}: {
  userId: string;
  hasSubscription: boolean;
  /** The loaded subscription status; cancellation is offered only while Stripe can still bill. */
  subscriptionStatus?: string;
  /**
   * The loaded subscription status is `trialing`. Extend trial is offered only
   * then: on a paying subscription the same Stripe write starts a new trial and
   * moves the renewal date. The server refuses it too.
   */
  trialing?: boolean;
  /** Known pending cancellation state from the billing record, or null when unknown. */
  cancelAtPeriodEnd?: boolean | null;
  onUpdated?: () => void;
}) {
  const canEditBilling = useAdminPermission('billing', 'edit');
  const { toast } = useToast();
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [refunds, setRefunds] = useState<AdminRefund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Kept apart from the load error, which hides the charge list: a mistyped
  // amount must leave the Refund buttons on screen to retry with.
  const [amountError, setAmountError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<RefundReason>('requested_by_customer');
  const [note, setNote] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  // Only the charge is held: reason, note and amount are read at confirm time so
  // the values the dialog names are the values that ship.
  const [pending, setPending] = useState<AdminPayment | null>(null);
  // Resume rides the same dialog as the two cancels: it restarts billing the
  // customer asked to stop, and its button sits one position from "Cancel
  // immediately" on the same wrapped row.
  const [cancelMode, setCancelMode] = useState<'period_end' | 'immediate' | 'resume' | null>(null);
  const [trialDays, setTrialDays] = useState<number>(7);
  const [confirmTrial, setConfirmTrial] = useState(false);
  // The payments read never says whether a cancellation is pending — only the
  // cancel/resume RESPONSE carries `cancel_at_period_end` — so this is what the
  // panel learned in this session: null until a change answers.
  const [cancelPending, setCancelPending] = useState<boolean | null>(cancelAtPeriodEnd ?? null);
  useEffect(() => {
    if (typeof cancelAtPeriodEnd === 'boolean') {
      setCancelPending(cancelAtPeriodEnd);
    }
  }, [cancelAtPeriodEnd]);
  const cancelable =
    hasSubscription && CANCELABLE_STATUSES.includes(subscriptionStatus.trim().toLowerCase());

  // Every async handler re-checks this before touching state: the panel is
  // rendered inside a user drawer that can switch accounts mid-request, and
  // writing a previous user's payments into the new user's panel is the exact
  // bug that leads to refunding the wrong person.
  const activeUserRef = useRef(userId);
  activeUserRef.current = userId;
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stillCurrent = (target: string) => mountedRef.current && activeUserRef.current === target;

  const load = useCallback(async () => {
    const target = userId;
    setLoading(true);
    setError('');
    const res = await getUserPayments(target);
    if (!stillCurrent(target)) return;
    if (!res.ok) {
      // `canEditBilling` below mirrors the route's CanManageBilling gate, so a
      // 403 here means the client's cached role outlived the server's: the
      // panel is mounted but every read and write behind it is already walled.
      // Saying so beats the generic line, which reads as a broken Stripe.
      setError(
        res.status === 403
          ? 'Payment history unavailable: your role may not read billing.'
          : res.error || 'Could not load payment history',
      );
      setPayments([]);
      setRefunds([]);
    } else {
      setPayments(res.data?.payments ?? []);
      setRefunds(res.data?.refunds ?? []);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    setPending(null);
    setCancelMode(null);
    setCancelPending(typeof cancelAtPeriodEnd === 'boolean' ? cancelAtPeriodEnd : null);
    setConfirmTrial(false);
    setNote('');
    setRefundAmount('');
    setAmountError('');
    void load();
  }, [cancelAtPeriodEnd, load]);

  const refundIntentKey = useRef(createOperatorIntentKey());
  const runRefund = async () => {
    if (!pending) return;
    const amountCents = plannedRefundCents(pending, refundAmount);
    const problem = refundAmountProblem(pending, amountCents);
    // Thrown, not toasted: the dialog surfaces it beside the button that fired.
    if (problem) throw new Error(problem);
    const target = userId;
    setBusy(true);
    try {
      const res = await refundUserCharge(
        target,
        { chargeId: pending.charge_id, amountCents, reason, note },
        refundIntentKey.current.for(`${target}:${pending.charge_id}:${amountCents}`),
      );
      // The failure is read before the staleness guard, and thrown rather than
      // toasted: a refund that Stripe rejected must not close the dialog as if
      // it had gone through.
      if (!res.ok) throw new Error(res.error || 'Refund failed');
      refundIntentKey.current.settle();
      if (!stillCurrent(target)) return;
      toast(
        `Refunded ${money(amountCents, pending.currency)} — Stripe will email the receipt`,
        'good',
      );
      setPending(null);
      setNote('');
      setRefundAmount('');
      await load();
      onUpdated?.();
    } finally {
      if (stillCurrent(target)) setBusy(false);
    }
  };

  /** Checks the planned amount against the charge, then asks for confirmation. */
  const requestRefund = (charge: AdminPayment) => {
    const problem = refundAmountProblem(charge, plannedRefundCents(charge, refundAmount));
    setAmountError(problem);
    if (problem) return;
    setPending(charge);
  };
  // The sidebar's Refund reads the amount typed now, not when it was opened.
  const requestRefundRef = useRef(requestRefund);
  requestRefundRef.current = requestRefund;

  // A charge opens in the console's details sidebar: its Stripe ids, card,
  // dispute flag and the refunds issued against it here.
  const paymentDetail = (p: AdminPayment): DetailRowSpec => {
    const chargeRefunds = refunds.filter((r) => r.stripe_charge_id === p.charge_id);
    return {
      icon: ReceiptIcon,
      title: money(p.amount_cents, p.currency),
      subtitle: `Charge · ${stampedTime(p.created_at) || shortDate(p.created_at)}`,
      badges: (
        <>
          <span className="rounded-full border border-edge px-1.5 py-0.5 text-[10px] font-semibold text-ink2">
            {p.status}
          </span>
          {p.disputed ? (
            <span className="rounded-full border border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] px-1.5 py-0.5 text-[10px] font-semibold text-bad">
              disputed
            </span>
          ) : null}
          {p.refunded ? (
            <span className="rounded-full border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] px-1.5 py-0.5 text-[10px] font-semibold text-warn">
              refunded
            </span>
          ) : null}
        </>
      ),
      body: (
        <>
          <AdminDetailSection
            title="Charge"
            fields={[
              { label: 'Amount', value: money(p.amount_cents, p.currency) },
              {
                label: 'Refunded',
                value: p.refunded_cents > 0 ? money(p.refunded_cents, p.currency) : 'Nothing yet',
              },
              {
                label: 'Refundable',
                value:
                  p.refundable_cents > 0 ? money(p.refundable_cents, p.currency) : 'Nothing left',
              },
              { label: 'Card', value: p.brand ? `${p.brand} ••••${p.last4 ?? ''}` : null },
              ...(p.description
                ? [{ label: 'Description', value: p.description, wide: true }]
                : []),
              {
                label: 'Charge ID',
                value: <span className="break-all font-mono text-[11px]">{p.charge_id}</span>,
              },
            ]}
          />
          {chargeRefunds.length > 0 ? (
            <AdminDetailSection
              title="Refunds issued here"
              fields={chargeRefunds.map((r) => ({
                label: shortDate(r.created_at),
                value: [
                  money(r.amount_cents, r.currency),
                  r.reason ? r.reason.replace(/_/g, ' ') : '',
                  r.actor_email ?? '',
                  r.note,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }))}
            />
          ) : null}
        </>
      ),
      actions: (
        <>
          <CopyTextButton label="Copy charge ID" text={p.charge_id} />
          <ReceiptLink url={p.receipt_url} />
          {p.refundable_cents > 0 ? (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              className={dangerCls}
              disabled={busy}
              onClick={() => requestRefundRef.current(p)}
            >
              <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Refund
            </button>
          ) : null}
        </>
      ),
    };
  };
  const paymentSidebar = useDetailRows({
    rows: payments,
    keyOf: (p) => p.charge_id,
    build: paymentDetail,
    // A refund in flight disables the sidebar's Refund; the refunds list adds rows.
    refreshKey: `${busy}:${refunds.length}`,
  });

  const runSubscriptionChange = async (input: {
    immediate?: boolean;
    resume?: boolean;
    label: string;
  }) => {
    const target = userId;
    setBusy(true);
    try {
      const res = await changeUserSubscription(target, {
        ...(input.immediate === undefined ? {} : { immediate: input.immediate }),
        ...(input.resume === undefined ? {} : { resume: input.resume }),
        reason: note,
      });
      // Thrown like runRefund's: a rejected change must not close the dialog.
      if (!res.ok) throw new Error(res.error || 'Stripe rejected the change');
      if (!stillCurrent(target)) return;
      toast(`Subscription ${res.data?.action ?? input.label}`, 'good');
      if (typeof res.data?.cancel_at_period_end === 'boolean') {
        setCancelPending(res.data.cancel_at_period_end);
      }
      setCancelMode(null);
      setNote('');
      onUpdated?.();
    } finally {
      if (stillCurrent(target)) setBusy(false);
    }
  };

  const trialIntentKey = useRef(createOperatorIntentKey());
  const runTrialExtension = async () => {
    const target = userId;
    setBusy(true);
    try {
      const res = await extendUserTrial(
        target,
        trialDays,
        note,
        // Held until the extension is confirmed applied, so a retry after a lost
        // response is the same operation and not another block of days.
        trialIntentKey.current.for(`${target}:${trialDays}`),
      );
      // Thrown like runRefund's: a refused extension stays in the dialog.
      if (!res.ok) throw new Error(res.error || 'Could not extend the trial');
      trialIntentKey.current.settle();
      if (!stillCurrent(target)) return;
      toast(`Trial now ends ${shortDate(res.data?.trial_end ?? '')}`, 'good');
      setConfirmTrial(false);
      setNote('');
      onUpdated?.();
    } finally {
      if (stillCurrent(target)) setBusy(false);
    }
  };

  if (!canEditBilling) return null;

  return (
    <section
      className="space-y-2.5 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)] p-3"
      aria-busy={busy}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
          <ReceiptIcon className="h-4 w-4" aria-hidden="true" /> Payments &amp; refunds
        </h3>
        <button
          tabIndex={loading || busy ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={loading || busy}
          onClick={() => void load()}
        >
          {loading ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Refresh
        </button>
      </header>

      {/* Above the charge list on purpose: these three are what a Refund button
          below sends, and a control read after the button that consumes it is a
          control an operator sets too late. */}
      <Field label="Note (recorded on the refund / cancellation)">
        <input
          className={inputCls}
          value={note}
          maxLength={1000}
          placeholder="Why is this happening — the customer will never see this"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
        <Field label="Refund reason (sent to Stripe)">
          <select
            className={inputCls}
            value={reason}
            onChange={(e) => setReason(e.target.value as RefundReason)}
          >
            {REFUND_REASONS.map((r) => (
              <option key={r.value || 'none'} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Refund amount in minor units (cents; whole yen/won)"
          hint="Blank refunds everything still refundable on the charge."
        >
          <input
            className={inputCls}
            type="number"
            min={1}
            step={1}
            value={refundAmount}
            placeholder="Full remaining"
            onChange={(e) => {
              setRefundAmount(e.target.value);
              setAmountError('');
            }}
          />
        </Field>
      </div>

      {error || amountError ? (
        <p
          className="flex items-start gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-2 text-xs text-bad"
          role="alert"
        >
          <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error || amountError}
        </p>
      ) : null}

      {/* `error` short-circuits the empty-ledger line below: the failure box has
          already said what happened, and telling an operator whose read was
          refused that the customer never paid us anything is the same "403 reads
          as no data" confusion one line further down. */}
      {loading ? (
        <LoadingLine as="p">Loading payment history…</LoadingLine>
      ) : error ? null : payments.length === 0 ? (
        <p className="text-xs text-ink3">
          No Stripe charges on file. Comped and free accounts never have any.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {payments.map((p, index) => (
            <li
              key={p.charge_id}
              {...paymentSidebar.cardProps(index)}
              className={cn(
                'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs',
                recordCardClass(paymentSidebar.enabled, paymentSidebar.openKey === p.charge_id),
              )}
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold text-ink">
                  {money(p.amount_cents, p.currency)}
                  {p.refunded_cents > 0 ? (
                    <span className="ml-1.5 font-normal text-ink3">
                      · {money(p.refunded_cents, p.currency)} refunded
                    </span>
                  ) : null}
                </span>
                <span className="truncate text-ink3">
                  {shortDate(p.created_at)} · {p.status}
                  {p.brand ? ` · ${p.brand} ••••${p.last4 ?? ''}` : ''}
                  {p.disputed ? ' · disputed' : ''}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <ReceiptLink url={p.receipt_url} />
                {p.refundable_cents > 0 ? (
                  <button
                    tabIndex={busy ? -1 : 0}
                    type="button"
                    className={dangerCls}
                    disabled={busy}
                    onClick={() => requestRefund(p)}
                  >
                    <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Refund
                  </button>
                ) : (
                  <span className="text-ink3">fully refunded</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {payments.length >= PAYMENT_HISTORY_LIMIT ? (
        <p className="text-[11px] text-ink3">
          Showing the {PAYMENT_HISTORY_LIMIT} most recent charges. Anything older is refunded from
          the Stripe dashboard.
        </p>
      ) : null}

      {refunds.length > 0 ? (
        <div className="space-y-1">
          <h4 className="text-[11px] font-semibold text-ink3">Refunds issued here</h4>
          <ul className="space-y-1">
            {refunds.map((r) => (
              <li key={r.id} className="rounded-lg border border-edge px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-ink">{money(r.amount_cents, r.currency)}</span>{' '}
                <span className="text-ink3">
                  {shortDate(r.created_at)}
                  {r.actor_email ? ` · ${r.actor_email}` : ''}
                  {r.reason ? ` · ${r.reason.replace(/_/g, ' ')}` : ''}
                </span>
                {r.note ? <p className="mt-0.5 text-ink3">{r.note}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasSubscription ? (
        <div className="space-y-2 border-t border-edge pt-2.5">
          <h4 className="text-[11px] font-semibold text-ink3">Subscription</h4>
          {cancelable ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {cancelPending === true ? null : (
                <button
                  tabIndex={busy ? -1 : 0}
                  type="button"
                  className={btnCls}
                  disabled={busy}
                  onClick={() => setCancelMode('period_end')}
                >
                  <BanIcon className="h-3.5 w-3.5" aria-hidden="true" /> Cancel at period end
                </button>
              )}
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                className={dangerCls}
                disabled={busy}
                onClick={() => setCancelMode('immediate')}
              >
                <BanIcon className="h-3.5 w-3.5" aria-hidden="true" /> Cancel immediately
              </button>
              {cancelPending === false ? null : (
                <button
                  tabIndex={busy ? -1 : 0}
                  type="button"
                  className={btnCls}
                  disabled={busy}
                  onClick={() => setCancelMode('resume')}
                >
                  {cancelPending
                    ? 'Undo pending cancellation'
                    : 'Undo pending cancellation (if Stripe has one)'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-ink3">
              Nothing to cancel: the subscription on file is{' '}
              {subscriptionStatus.trim() || 'no longer'} billing.
            </p>
          )}

          {trialing ? (
            <div className="flex flex-wrap items-end gap-1.5">
              <label className="flex flex-col gap-1 text-xs text-ink3">
                Extend trial by
                <select
                  className={cn(inputCls, 'w-28')}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                >
                  {TRIAL_EXTENSION_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d} days
                    </option>
                  ))}
                </select>
              </label>
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy}
                onClick={() => setConfirmTrial(true)}
              >
                <CalendarPlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Extend trial
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Issue this refund?"
        description={
          pending
            ? `Refunds ${money(plannedRefundCents(pending, refundAmount), pending.currency)} to the customer's original payment method. ` +
              `Reason: ${REFUND_REASONS.find((r) => r.value === reason)?.label ?? 'No reason recorded'}. ` +
              `Note: ${note.trim() || 'none'}. ` +
              `Stripe emails them a refund receipt, and any entitlement the charge granted is revoked when the refund webhook lands. This cannot be undone.`
            : ''
        }
        confirmLabel="Issue refund"
        destructive
        onConfirm={runRefund}
      />
      <ConfirmDialog
        open={confirmTrial}
        onClose={() => setConfirmTrial(false)}
        title={`Extend this trial by ${trialDays} days?`}
        description={
          `The first charge moves ${trialDays} days later, counted from the current trial end. ` +
          `Note: ${note.trim() || 'none'}. ` +
          'Confirming again after a failed attempt does not add the days twice.'
        }
        confirmLabel={`Extend by ${trialDays} days`}
        onConfirm={runTrialExtension}
      />
      <ConfirmDialog
        open={cancelMode !== null}
        onClose={() => setCancelMode(null)}
        title={
          cancelMode === 'resume'
            ? 'Restart this subscription?'
            : cancelMode === 'immediate'
              ? 'Cancel immediately?'
              : 'Cancel at the end of the period?'
        }
        description={
          cancelMode === 'resume'
            ? cancelPending
              ? 'Undoes the pending cancellation: billing restarts and the customer is charged again at the next renewal date. The only way back is to cancel again, which Stripe treats as a fresh cancellation.'
              : 'If a cancellation is pending, this undoes it: billing restarts and the customer is charged again at the next renewal date. The only way back is to cancel again, which Stripe treats as a fresh cancellation.'
            : cancelMode === 'immediate'
              ? 'Access ends now and no further invoices are issued. Time already paid for is NOT refunded automatically — issue a refund separately if that is the intent.'
              : 'Billing stops at the end of the current period. The customer keeps everything they have already paid for until then.'
        }
        // Named actions, not a bare "Confirm" — these move a customer's money
        // and access, and the dismiss button beside them is labelled "Cancel".
        confirmLabel={
          cancelMode === 'resume'
            ? 'Restart subscription'
            : cancelMode === 'immediate'
              ? 'Cancel immediately'
              : 'Cancel at period end'
        }
        destructive={cancelMode !== null && cancelMode !== 'resume'}
        onConfirm={() =>
          cancelMode === 'resume'
            ? runSubscriptionChange({ resume: true, label: 'resumed' })
            : runSubscriptionChange({
                immediate: cancelMode === 'immediate',
                label: 'updated',
              })
        }
      />
    </section>
  );
}
