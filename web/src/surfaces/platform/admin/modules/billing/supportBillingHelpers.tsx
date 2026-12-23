import { safeExternalBillingUrl } from '@linearbits/shared/billing/helpers';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { formatMoney } from '@admin/lib/format';
import { type AdminPayment, type RefundReason } from './billingUserApi';

export const REFUND_REASONS: { value: RefundReason; label: string }[] = [
  { value: 'requested_by_customer', label: 'Requested by customer' },
  { value: 'duplicate', label: 'Duplicate charge' },
  { value: 'fraudulent', label: 'Fraudulent' },
  { value: '', label: 'No reason recorded' },
];

export const TRIAL_EXTENSION_DAYS = [3, 7, 14] as const;

/** Statuses Stripe can still cancel; a canceled or missing subscription has nothing left to stop. */
export const CANCELABLE_STATUSES = ['active', 'trialing', 'past_due', 'unpaid'];

/**
 * The charge list the server returns is capped at this many with no cursor, so
 * an older charge is only refundable from Stripe itself. The panel says so
 * rather than presenting the page as the whole history.
 */
export const PAYMENT_HISTORY_LIMIT = 20;

export function money(cents: number, currency: string): string {
  return formatMoney(cents, { currency: currency || 'usd' });
}

export function shortDate(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '—' : at.toISOString().slice(0, 10);
}

export function ReceiptLink({ url }: { url: string | null | undefined }) {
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
export function plannedRefundCents(charge: AdminPayment, raw: string): number {
  const trimmed = raw.trim();
  return trimmed ? Number(trimmed) : charge.refundable_cents;
}

export function refundAmountProblem(charge: AdminPayment, cents: number): string {
  if (!Number.isInteger(cents) || cents <= 0) {
    return 'Refund amount must be a whole number of cents above zero.';
  }
  if (cents > charge.refundable_cents) {
    return `Only ${money(charge.refundable_cents, charge.currency)} is left to refund on this charge.`;
  }
  return '';
}
