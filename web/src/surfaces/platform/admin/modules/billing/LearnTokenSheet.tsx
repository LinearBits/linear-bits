import { useEffect, useRef, useState } from 'react';
import { GaugeIcon, Loader2Icon, MinusIcon, PlusIcon } from 'lucide-react';
import {
  LivePreviewBlock,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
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
import { formatDateTime } from '@admin/lib/format';
import { createOperatorIntentKey } from './operatorIntentKey';
import { adjustLearnTokens, fetchLearnTokenWallet } from './tokenEconomyApi';
import { countLabel } from '@/lib/utils/plural';

/** The server's `maxTokenAdjustment`: one correction moves at most this many tokens. */
const MAX_TOKEN_ADJUSTMENT = 100_000;

/** Ledger reasons are the priced action key, or `admin_adjust:<why>` for a correction. */
function ledgerReasonLabel(reason: string): string {
  return reason.startsWith('admin_adjust:')
    ? `Adjustment — ${reason.slice('admin_adjust:'.length)}`
    : reason.replace(/_/g, ' ');
}

/**
 * The learn-token wallet: what an account has left this period, what it spent
 * it on, and a signed correction when a charge was wrong. Mirrors
 * {@link ./CreditSheet} (the jobs credit meter) so the two read the same.
 */
export function LearnTokenSheet({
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
  /** Billing view access reads the wallet; a correction needs manage. */
  canAdjust?: boolean;
}) {
  const [amount, setAmount] = useState(DEFAULT_ADJUSTMENT_AMOUNT);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [note, setNote] = useState('');
  const [pendingDeduct, setPendingDeduct] = useState<number | null>(null);
  useUnsavedChangesWarning(open && canAdjust && isAdjustmentTyped({ amount, reason }));
  // One key per submitted adjustment: a double-click or a retried request
  // reuses it, so the server's ledger ref lands the correction once. It is
  // bound to the movement — account, direction and amount — so a Deduct after a
  // failed Grant never shares the Grant's key, and a different amount is never
  // reported as the earlier one. Not to the reason: rewording it before a retry
  // minted a new key, and a correction whose response was lost landed twice.
  const intentKey = useRef(createOperatorIntentKey());
  const sessionRef = useRef(0);

  const walletQuery = useAccountQuery(
    open
      ? accountQuery(
          ['admin', 'billing', 'learn-tokens', userId],
          async () => {
            const res = await fetchLearnTokenWallet(userId);
            if (!res.ok) throw new Error(res.error || 'Could not load the token wallet');
            return res.data;
          },
          { staleTime: 0 },
        )
      : null,
  );
  const wallet = walletQuery.data ?? null;
  const loading = open && walletQuery.isFetching;
  const error =
    actionError ||
    (walletQuery.error ? walletQuery.error.message || 'Could not load the token wallet' : '');

  useEffect(() => {
    sessionRef.current += 1;
    setBusy(false);
    if (!open) return;
    setActionError('');
    setNote('');
    setAmount(DEFAULT_ADJUSTMENT_AMOUNT);
    setReason('');
    setPendingDeduct(null);
    return () => {
      sessionRef.current += 1;
    };
  }, [open, userId]);

  const validatedAmount = (sign: 1 | -1): number | null => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0 || n > MAX_TOKEN_ADJUSTMENT) {
      setActionError(
        `Enter a whole amount from 1 to ${MAX_TOKEN_ADJUSTMENT.toLocaleString('en-US')}`,
      );
      return null;
    }
    if (!reason.trim()) {
      setActionError('Reason is required for the token ledger');
      return null;
    }
    // The server refuses a debit past zero rather than clamping it, so the
    // confirm must never promise "goes to 0" for a request that will 409.
    if (sign < 0 && wallet && n > wallet.balance) {
      setActionError(
        `Only ${countLabel(wallet.balance, 'token')} left — a deduction cannot go below zero.`,
      );
      return null;
    }
    return n;
  };

  const apply = async (sign: 1 | -1, n: number) => {
    const session = sessionRef.current;
    const auditReason = reason.trim();
    setBusy(true);
    setActionError('');
    setNote('');
    try {
      const res = await adjustLearnTokens(
        userId,
        { delta: sign * n, reason: auditReason },
        intentKey.current.for(`${userId}:${sign * n}`),
      );
      if (!res.ok) {
        const msg = res.error || 'Could not adjust tokens';
        if (session === sessionRef.current) setActionError(msg);
        if (sign < 0) throw new Error(msg);
        return;
      }
      intentKey.current.settle();
      if (session !== sessionRef.current) return;
      setNote(
        `${sign > 0 ? 'Granted' : 'Deducted'} ${countLabel(n, 'token')}. New balance: ${res.data.balance}.`,
      );
      setAmount(DEFAULT_ADJUSTMENT_AMOUNT);
      setReason('');
      if (sign < 0) setPendingDeduct(null);
      void walletQuery.refetch();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not adjust tokens';
      if (session === sessionRef.current) setActionError(msg);
      if (sign < 0) throw err instanceof Error ? err : new Error(msg);
    } finally {
      if (session === sessionRef.current) setBusy(false);
    }
  };

  const unlimited = wallet?.unlimited === true;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      confirmDismiss={adjustmentDismissGuard({ busy, amount, reason })}
      icon={GaugeIcon}
      title="Learn tokens"
      description={userLabel}
      accent="#f97316"
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Balance</p>
          <p className="text-xl font-bold tabular-nums text-ink">
            {unlimited ? 'Unlimited' : (wallet?.balance ?? '—')}
          </p>
          {wallet && !unlimited ? (
            <p className="text-[11px] text-ink3">
              {wallet.allowance} a period · rollover cap {wallet.cap}
              {wallet.period_end ? ` · period ends ${formatDateTime(wallet.period_end)}` : ''}
            </p>
          ) : null}
          {unlimited ? (
            <p className="text-[11px] text-ink3">
              This plan is never charged tokens, so there is nothing to adjust.
            </p>
          ) : null}
          {loading ? <LoadingLine as="p">Loading wallet…</LoadingLine> : null}
        </div>
        {unlimited || !canAdjust ? null : (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink2">Amount</span>
                <SyntaxClauseChip>tokens</SyntaxClauseChip>
              </div>
              <input
                aria-label="Amount"
                className={inputCls}
                type="number"
                min={1}
                value={amount}
                max={MAX_TOKEN_ADJUSTMENT}
                onChange={(e) => setAmount(e.target.value)}
              />
              <QuickFillChips
                label="Quick token amounts"
                activeValue={amount}
                onPick={setAmount}
                options={[
                  { label: '±50', value: '50' },
                  { label: '±100', value: '100' },
                  { label: '±250', value: '250' },
                  { label: '±500', value: '500' },
                  { label: '±1,000', value: '1000' },
                ]}
              />
            </div>
            {wallet && Number.isInteger(Number(amount)) && Number(amount) > 0 ? (
              <LivePreviewBlock label="Balance impact">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                  <span className="text-good">
                    Grant: {wallet.balance.toLocaleString()} →{' '}
                    {(wallet.balance + Number(amount)).toLocaleString()}
                  </span>
                  <span className={Number(amount) > wallet.balance ? 'text-bad' : 'text-ink2'}>
                    Deduct: {wallet.balance.toLocaleString()} →{' '}
                    {Number(amount) > wallet.balance
                      ? 'exceeds balance'
                      : (wallet.balance - Number(amount)).toLocaleString()}
                  </span>
                </div>
              </LivePreviewBlock>
            ) : null}
            <Field label="Reason" required hint="Written to the token ledger">
              <input
                className={inputCls}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Refund for a run that failed"
                maxLength={200}
                required
                aria-invalid={Boolean(error && !reason.trim())}
              />
            </Field>
            <ReasonPicks
              reasons={CREDIT_REASONS}
              value={reason}
              maxLength={200}
              onPick={setReason}
            />
            <div className="flex flex-wrap gap-2">
              <button
                tabIndex={busy || !wallet ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy || !wallet}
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
                tabIndex={busy || !wallet ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy || !wallet}
                onClick={() => {
                  const n = validatedAmount(-1);
                  if (n != null) setPendingDeduct(n);
                }}
              >
                <MinusIcon className="h-3.5 w-3.5" /> Deduct
              </button>
            </div>
          </>
        )}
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
        {wallet && wallet.ledger.length > 0 ? (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink3">
              Recent ledger
            </p>
            <ul className="max-h-64 divide-y divide-edge overflow-y-auto rounded-lg border border-edge text-[11px]">
              {wallet.ledger.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="min-w-0 truncate text-ink2" title={entry.reason}>
                    {ledgerReasonLabel(entry.reason)}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink3">
                    <span className={entry.delta < 0 ? 'text-bad' : 'text-good'}>
                      {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                    </span>{' '}
                    · {formatDateTime(entry.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : wallet ? (
          <p className="text-[11px] text-ink3">No token activity yet.</p>
        ) : null}
        {canAdjust ? (
          <p className="text-[10px] text-ink3">
            Every adjustment is audited (Database → Audit log). Deductions cannot take the balance
            below zero.
          </p>
        ) : null}
      </div>
      <ConfirmDialog
        open={pendingDeduct != null}
        onClose={() => setPendingDeduct(null)}
        title="Deduct these tokens?"
        description={
          pendingDeduct == null
            ? ''
            : `Removes ${countLabel(pendingDeduct, 'token')} from ${userLabel}. ` +
              (wallet == null
                ? 'The current balance could not be read.'
                : `Balance goes from ${wallet.balance} to ${wallet.balance - pendingDeduct}.`)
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
