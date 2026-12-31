import { createOperatorIntentKey } from './operatorIntentKey';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AlertTriangleIcon, Loader2Icon, ReceiptIcon, Undo2Icon } from 'lucide-react';
import { btnCls, dangerCls, Field, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { cn } from '@linearbits/shared/ui/cn';
import {
  changeUserSubscription,
  extendUserTrial,
  getUserPayments,
  refundUserCharge,
  type AdminPayment,
  type AdminRefund,
  type RefundReason,
} from './billingUserApi';
import { stampedTime } from '@admin/lib/format';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import {
  recordCardClass,
  useDetailRows,
  type DetailRowSpec,
} from '@admin/shell/detail/useDetailRows';
import {
  CANCELABLE_STATUSES,
  money,
  PAYMENT_HISTORY_LIMIT,
  plannedRefundCents,
  ReceiptLink,
  REFUND_REASONS,
  refundAmountProblem,
  shortDate,
} from './supportBillingHelpers';
import { SupportBillingConfirmDialogs } from './SupportBillingConfirmDialogs';
import {
  SupportBillingRefundsList,
  SupportBillingSubscriptionSection,
} from './SupportBillingSubscriptionSection';

/**
 * The money half of a support conversation.
 *
 * Everything here used to require a Stripe dashboard login, which meant refunds
 * were issued by whoever happened to have one and left no trace in the product.
 * Each action is gated on the billing-edit permission, audited server-side, and
 * — for refunds — confirmed against the exact amount before it fires.
 */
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
  const cancelAtPeriodEndRef = useRef(cancelAtPeriodEnd);
  cancelAtPeriodEndRef.current = cancelAtPeriodEnd;
  const loadReq = useLatestRequest();
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadReq.begin();
    };
  }, [loadReq]);

  const stillCurrent = (target: string) => mountedRef.current && activeUserRef.current === target;

  const load = useCallback(async () => {
    const target = userId;
    const reqId = loadReq.begin();
    setLoading(true);
    setError('');
    const res = await getUserPayments(target);
    if (!stillCurrent(target) || !loadReq.isLatest(reqId)) return;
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
  }, [loadReq, userId]);

  useEffect(() => {
    setPending(null);
    setCancelMode(null);
    setCancelPending(
      typeof cancelAtPeriodEndRef.current === 'boolean' ? cancelAtPeriodEndRef.current : null,
    );
    setConfirmTrial(false);
    setNote('');
    setRefundAmount('');
    setAmountError('');
    void load();
  }, [load]);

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

      <SupportBillingRefundsList refunds={refunds} />

      {hasSubscription ? (
        <SupportBillingSubscriptionSection
          cancelable={cancelable}
          cancelPending={cancelPending}
          subscriptionStatus={subscriptionStatus}
          trialing={trialing}
          trialDays={trialDays}
          busy={busy}
          onCancelMode={setCancelMode}
          onTrialDaysChange={setTrialDays}
          onConfirmTrial={() => setConfirmTrial(true)}
        />
      ) : null}

      <SupportBillingConfirmDialogs
        pending={pending}
        onClosePending={() => setPending(null)}
        refundAmount={refundAmount}
        reason={reason}
        note={note}
        onConfirmRefund={runRefund}
        confirmTrial={confirmTrial}
        onCloseTrial={() => setConfirmTrial(false)}
        trialDays={trialDays}
        onConfirmTrial={runTrialExtension}
        cancelMode={cancelMode}
        onCloseCancel={() => setCancelMode(null)}
        cancelPending={cancelPending}
        onConfirmCancel={() =>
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
