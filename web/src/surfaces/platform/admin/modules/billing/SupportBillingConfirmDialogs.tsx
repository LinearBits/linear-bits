import { ConfirmDialog } from '@admin/shell/overlays';
import { type AdminPayment, type RefundReason } from './billingUserApi';
import { money, plannedRefundCents, REFUND_REASONS } from './supportBillingHelpers';

export function SupportBillingConfirmDialogs({
  pending,
  onClosePending,
  refundAmount,
  reason,
  note,
  onConfirmRefund,
  confirmTrial,
  onCloseTrial,
  trialDays,
  onConfirmTrial,
  cancelMode,
  onCloseCancel,
  cancelPending,
  onConfirmCancel,
}: {
  pending: AdminPayment | null;
  onClosePending: () => void;
  refundAmount: string;
  reason: RefundReason;
  note: string;
  onConfirmRefund: () => Promise<void>;
  confirmTrial: boolean;
  onCloseTrial: () => void;
  trialDays: number;
  onConfirmTrial: () => Promise<void>;
  cancelMode: 'period_end' | 'immediate' | 'resume' | null;
  onCloseCancel: () => void;
  cancelPending: boolean | null;
  onConfirmCancel: () => Promise<void>;
}) {
  return (
    <>
      <ConfirmDialog
        open={pending !== null}
        onClose={onClosePending}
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
        onConfirm={onConfirmRefund}
      />
      <ConfirmDialog
        open={confirmTrial}
        onClose={onCloseTrial}
        title={`Extend this trial by ${trialDays} days?`}
        description={
          `The first charge moves ${trialDays} days later, counted from the current trial end. ` +
          `Note: ${note.trim() || 'none'}. ` +
          'Confirming again after a failed attempt does not add the days twice.'
        }
        confirmLabel={`Extend by ${trialDays} days`}
        onConfirm={onConfirmTrial}
      />
      <ConfirmDialog
        open={cancelMode !== null}
        onClose={onCloseCancel}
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
        onConfirm={onConfirmCancel}
      />
    </>
  );
}
