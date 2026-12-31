import { createOperatorIntentKey } from './operatorIntentKey';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BriefcaseBusinessIcon, Loader2Icon, MinusIcon, PlusIcon } from 'lucide-react';
import {
  accountQuery,
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  LivePreviewBlock,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { ConfirmDialog, Sheet } from '@admin/shell/overlays';
import {
  adjustmentDismissGuard,
  DEFAULT_ADJUSTMENT_AMOUNT,
  isAdjustmentTyped,
} from './adjustmentDismissGuard';
import {
  Field,
  LoadingLine,
  btnCls,
  inputCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { CREDIT_REASONS } from '@admin/shell/forms/readyReasons';
import { adjustUserCredits, getUserCredits, type JobsCreditLedgerEntry } from './billingUserApi';
import { countLabel } from '@/lib/utils/plural';

const LEDGER_REASONS: Readonly<Record<string, string>> = {
  monthly_grant: 'Monthly allowance',
  email_apply: 'Email application',
  email_apply_refund: 'Refund: email not sent',
  assisted_apply: 'Assisted application',
};

/** A system code in words; an operator's typed reason as written. */
function ledgerReason(reason: string): string {
  return LEDGER_REASONS[reason] ?? reason;
}

function LedgerList({ rows }: { rows: readonly JobsCreditLedgerEntry[] }) {
  if (rows.length === 0) {
    return <p className="text-[11px] text-ink3">No movements yet.</p>;
  }
  return (
    <ol
      aria-label="Jobs credit ledger"
      className="max-h-64 divide-y divide-[color:color-mix(in_srgb,var(--border)_60%,transparent)] overflow-y-auto rounded-lg border border-edge"
    >
      {rows.map((row) => (
        <li key={row.id} className="flex items-start gap-2 px-2.5 py-1.5 text-xs">
          <span
            className={cn(
              'min-w-10 shrink-0 text-right font-semibold tabular-nums',
              row.delta > 0 ? 'text-good' : row.delta < 0 ? 'text-bad' : 'text-ink3',
            )}
          >
            {row.delta > 0 ? `+${row.delta.toLocaleString()}` : row.delta.toLocaleString()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-ink">{ledgerReason(row.reason)}</span>
            {row.refId ? (
              <span className="block truncate font-mono text-[10px] text-ink3" title={row.refId}>
                {row.refId}
              </span>
            ) : null}
          </span>
          <time
            dateTime={row.createdAt}
            title={formatDateTime(row.createdAt, READABLE_DATE_TIME)}
            className="shrink-0 text-[11px] tabular-nums text-ink3"
          >
            {relativeTime(row.createdAt)}
          </time>
        </li>
      ))}
    </ol>
  );
}

/**
 * A member's Jobs application credits: what assisted and email applications in
 * LinearBits Jobs spend. This is the `linear_job` ledger, not Learn tokens
 * (those have their own sheet), and not anything Stripe holds.
 */
export function CreditSheet({
  open,
  onClose,
  userId,
  userLabel,
  canAdjust = true,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  userLabel: string;
  /** Billing view access reads the balance; adjusting it needs manage. */
  canAdjust?: boolean;
}) {
  const identity = useAccountIdentity();
  const [amount, setAmount] = useState(DEFAULT_ADJUSTMENT_AMOUNT);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [note, setNote] = useState('');
  const [pendingDeduct, setPendingDeduct] = useState<number | null>(null);
  useUnsavedChangesWarning(open && canAdjust && isAdjustmentTyped({ amount, reason }));
  const [openNonce, setOpenNonce] = useState(0);
  const sessionRef = useRef(0);
  const prevOpenRef = useRef(open);

  const creditQuery = useMemo(
    () =>
      accountQuery(
        ['admin', 'billing', 'credits', userId, openNonce],
        async () => {
          const res = await getUserCredits(userId);
          if (!res.ok) throw new Error(res.error);
          return res.data;
        },
        { staleTime: 0 },
      ),
    [userId, openNonce],
  );
  const query = useAccountQuery(open ? creditQuery : null);
  const balance = query.data?.balance ?? null;
  const ledger = query.data ? (query.data.ledger ?? []) : null;
  const balanceLoading = open && query.isFetching && balance === null;
  const error =
    actionError || (query.error ? query.error.message || 'Could not load credit balance' : '');

  useEffect(() => {
    const reopened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    sessionRef.current += 1;
    setBusy(false);
    if (!open) return;
    setActionError('');
    setNote('');
    setAmount(DEFAULT_ADJUSTMENT_AMOUNT);
    setReason('');
    setPendingDeduct(null);
    if (reopened) setOpenNonce((n) => n + 1);
    return () => {
      sessionRef.current += 1;
    };
  }, [open, userId]);

  /** The amount both buttons agree on, or null once the reason is reported. */
  const validatedAmount = (sign: 1 | -1): number | null => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0) {
      setActionError('Enter a positive whole amount');
      return null;
    }
    if (!reason.trim()) {
      setActionError('Reason is required for the credit ledger');
      return null;
    }
    // The server refuses a deduction past zero rather than clamping it, so the
    // confirm must never promise "goes to 0" for a request that will 409.
    if (sign < 0 && balance == null) {
      setActionError('Wait for the current balance to load before deducting credits.');
      return null;
    }
    if (sign < 0 && balance != null && n > balance) {
      setActionError(
        `Only ${countLabel(balance, 'credit')} left — a deduction cannot go below zero.`,
      );
      return null;
    }
    return n;
  };

  // Bound to the movement — account, direction and amount — and not to the
  // reason: rewording it before a retry minted a new key, so an adjustment
  // whose response was lost landed a second time.
  const intentKey = useRef(createOperatorIntentKey());
  const apply = async (sign: 1 | -1, n: number) => {
    const session = sessionRef.current;
    const auditReason = reason.trim();
    setBusy(true);
    setActionError('');
    setNote('');
    try {
      const res = await adjustUserCredits(
        userId,
        sign * n,
        auditReason,
        intentKey.current.for(`${userId}:${sign * n}`),
      );
      if (!res.ok) {
        const msg = res.error || 'Could not apply credits';
        if (session === sessionRef.current) setActionError(msg);
        if (sign < 0) throw new Error(msg);
        return;
      }
      intentKey.current.settle();
      if (session !== sessionRef.current) return;
      await cancelAccountQuery(identity, creditQuery);
      if (session !== sessionRef.current) return;
      setAccountQueryData(identity, creditQuery, (prev) => ({
        balance: res.data.balance,
        ledger: prev?.ledger ?? [],
      }));
      setNote(
        `${sign > 0 ? 'Granted' : 'Deducted'} ${countLabel(n, 'credit')}. New balance: ${res.data.balance}.`,
      );
      setAmount(DEFAULT_ADJUSTMENT_AMOUNT);
      setReason('');
      if (sign < 0) setPendingDeduct(null);
      void query.refetch();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not apply credits';
      if (session === sessionRef.current) setActionError(msg);
      if (sign < 0) throw err instanceof Error ? err : new Error(msg);
    } finally {
      if (session === sessionRef.current) setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      confirmDismiss={adjustmentDismissGuard({ busy, amount, reason })}
      icon={BriefcaseBusinessIcon}
      title={canAdjust ? 'Adjust Jobs credits' : 'Jobs credits'}
      description={userLabel}
      accent="#fbbf24"
    >
      <div className="space-y-3">
        <p className="text-[11px] leading-4 text-ink3">
          Jobs application credits pay for applications LinearBits Jobs sends for the member: one
          per email or assisted application, refunded when an email application is confirmed not
          sent. Staff and uncapped plans are never limited by them. Learn tokens are a separate
          wallet.
        </p>
        <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">
            Jobs credit balance
          </p>
          <p className="text-xl font-bold tabular-nums text-ink">
            {balance === null ? '—' : balance.toLocaleString()}
          </p>
          {balanceLoading ? <LoadingLine as="p">Loading balance…</LoadingLine> : null}
        </div>
        {canAdjust ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink2">Amount</span>
                <SyntaxClauseChip>delta</SyntaxClauseChip>
              </div>
              <input
                aria-label="Amount"
                className={inputCls}
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <QuickFillChips
                label="Quick credit amounts"
                activeValue={amount}
                onPick={setAmount}
                options={[
                  { label: '±1', value: '1' },
                  { label: '±5', value: '5' },
                  { label: '±10', value: '10' },
                  { label: '±25', value: '25' },
                  { label: '±50', value: '50' },
                  { label: '±100', value: '100' },
                ]}
              />
            </div>
            {balance !== null && Number.isInteger(Number(amount)) && Number(amount) > 0 ? (
              <LivePreviewBlock label="Balance impact">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                  <span className="text-good">
                    Grant: {balance.toLocaleString()} →{' '}
                    {(balance + Number(amount)).toLocaleString()}
                  </span>
                  <span className={Number(amount) > balance ? 'text-bad' : 'text-ink2'}>
                    Deduct: {balance.toLocaleString()} →{' '}
                    {Number(amount) > balance
                      ? 'exceeds balance'
                      : (balance - Number(amount)).toLocaleString()}
                  </span>
                </div>
              </LivePreviewBlock>
            ) : null}
            <Field label="Reason" required hint="Required for the audit ledger">
              <input
                className={inputCls}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Goodwill after the outage on Monday"
                maxLength={500}
                required
                aria-invalid={Boolean(error && !reason.trim())}
              />
            </Field>
            <ReasonPicks reasons={CREDIT_REASONS} value={reason} onPick={setReason} />
            <div className="flex flex-wrap gap-2">
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy}
                onClick={() => {
                  const n = validatedAmount(1);
                  if (n != null) void apply(1, n);
                }}
              >
                {busy ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusIcon className="h-3.5 w-3.5" />
                )}
                Grant
              </button>
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                disabled={busy || balanceLoading || balance === null}
                onClick={() => {
                  const n = validatedAmount(-1);
                  if (n != null) setPendingDeduct(n);
                }}
              >
                {busy ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MinusIcon className="h-3.5 w-3.5" />
                )}
                Deduct
              </button>
            </div>
          </>
        ) : null}
        {error ? (
          <p className="break-words text-xs text-bad" role="alert">
            {error}
          </p>
        ) : null}
        {note ? (
          <p className="text-xs text-good" role="status">
            {note}
          </p>
        ) : null}
        {ledger ? (
          <section aria-label="Recent movements" className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink3">
              Recent movements
            </h3>
            <LedgerList rows={ledger} />
          </section>
        ) : null}
        {canAdjust ? (
          <p className="text-[10px] text-ink3">
            Every adjustment is audited (Database → Audit log). Deductions cannot take the balance
            below zero.
          </p>
        ) : null}
      </div>
      {/* Deducting is the only action here that takes value away from a
          customer, so it is confirmed like every other one in this module. */}
      <ConfirmDialog
        open={pendingDeduct != null}
        onClose={() => setPendingDeduct(null)}
        title="Deduct these credits?"
        description={
          pendingDeduct == null
            ? ''
            : `Removes ${countLabel(pendingDeduct, 'Jobs credit')} from ${userLabel}. ` +
              (balance == null
                ? 'The current balance could not be read.'
                : `Balance goes from ${balance} to ${balance - pendingDeduct}.`)
        }
        confirmLabel="Deduct"
        destructive
        onConfirm={async () => {
          if (pendingDeduct != null) await apply(-1, pendingDeduct);
        }}
      />
    </Sheet>
  );
}
