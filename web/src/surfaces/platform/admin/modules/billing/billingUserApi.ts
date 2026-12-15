import {
  platformAuthRequest,
  platformFetchStatus,
  requireDocument,
} from '@linearbits/shared/api/client';
import { type BillingState } from '@linearbits/shared/api/adminUsersApi';

export function getAdminUserBillingResult(profileId: string) {
  return platformFetchStatus<BillingState>(
    `/api/admin/users/${encodeURIComponent(profileId)}/billing`,
  ).then((res) => {
    const loaded = requireDocument(res, ['plan_id', 'subscription_status', 'current_period_end']);
    if (loaded.ok && loaded.data.profile_id && loaded.data.profile_id !== profileId) {
      return {
        ok: false as const,
        status: loaded.status,
        error: 'Billing response was for another account',
      };
    }
    return loaded;
  });
}

/** One movement on a member's Jobs application-credit ledger. */
export type JobsCreditLedgerEntry = {
  id: number;
  delta: number;
  /** A system code (`monthly_grant`, `email_apply`, …) or an operator's typed reason. */
  reason: string;
  /** The application or email-apply operation it paid for, when there is one. */
  refId?: string;
  createdAt: string;
};

/** The member's Jobs application credits: balance and the 50 latest ledger rows. */
export function getUserCredits(profileId: string) {
  return platformFetchStatus<{ balance: number; ledger?: JobsCreditLedgerEntry[] | null }>(
    `/api/admin/users/${encodeURIComponent(profileId)}/credits`,
  );
}

/** `idempotencyKey` names one operator intent, so a retried click is one adjustment. */
export function adjustUserCredits(
  profileId: string,
  delta: number,
  reason: string,
  idempotencyKey: string,
) {
  return platformAuthRequest<{ balance: number; ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(profileId)}/credits`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ delta, reason }),
    },
  );
}

/**
 * `ref` is the Stripe object to re-sync from when the local record has no
 * subscription id — which is exactly when a webhook never landed and re-sync is
 * needed. `cs_…` is a Checkout Session; anything else is treated as a
 * subscription id so the server's own validation error surfaces verbatim.
 */
export async function resyncUserBilling(profileId: string, ref?: string) {
  const target = ref?.trim();
  const res = await platformAuthRequest<BillingState>(
    `/api/billing/admin/resync/${encodeURIComponent(profileId)}`,
    {
      method: 'POST',
      ...(target
        ? {
            body: JSON.stringify(
              target.startsWith('cs_')
                ? { checkout_session_id: target }
                : { subscription_id: target },
            ),
          }
        : {}),
    },
  );
  const saved = requireDocument(res, [
    'profile_id',
    'plan_id',
    'subscription_status',
    'current_period_end',
  ]);
  if (saved.ok && saved.data.profile_id !== profileId) {
    return {
      ok: false as const,
      status: saved.status,
      error: 'Billing response was for another account',
    };
  }
  return saved;
}

/** One Stripe charge as the support panel renders it. */
export interface AdminPayment {
  charge_id: string;
  amount_cents: number;
  refunded_cents: number;
  /** 0 when nothing is left to refund — the panel hides the button on that. */
  refundable_cents: number;
  currency: string;
  status: string;
  description?: string;
  receipt_url?: string;
  disputed: boolean;
  refunded: boolean;
  brand?: string;
  last4?: string;
  created_at: string;
}

/** One row of the local refund ledger (migration 158). */
export interface AdminRefund {
  id: string;
  stripe_charge_id: string;
  stripe_refund_id: string;
  amount_cents: number;
  currency: string;
  reason: string;
  note: string;
  status: string;
  actor_email?: string;
  created_at: string;
}

export type RefundReason = '' | 'duplicate' | 'fraudulent' | 'requested_by_customer';

export function getUserPayments(profileId: string) {
  return platformFetchStatus<{
    payments: AdminPayment[];
    refunds: AdminRefund[];
    stripe_customer_id: string;
  }>(`/api/billing/admin/payments/${encodeURIComponent(profileId)}`);
}

/** amountCents omitted (or 0) refunds the full remaining balance of the charge. */
export function refundUserCharge(
  profileId: string,
  input: { chargeId: string; amountCents?: number; reason: RefundReason; note: string },
  idempotencyKey: string,
) {
  return platformAuthRequest<{ refund: AdminRefund }>(
    `/api/billing/admin/refund/${encodeURIComponent(profileId)}`,
    {
      method: 'POST',
      // Without a key the server derives one from charge + amount, and Stripe
      // replays it for 24h: a second, deliberate refund of the same amount on
      // the same charge reported success while moving no money.
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        charge_id: input.chargeId,
        amount_cents: input.amountCents ?? 0,
        reason: input.reason,
        note: input.note,
      }),
    },
  );
}

export function changeUserSubscription(
  profileId: string,
  input: { immediate?: boolean; resume?: boolean; reason?: string },
) {
  return platformAuthRequest<{
    action: string;
    cancel_at_period_end: boolean;
    status: string;
  }>(`/api/billing/admin/cancel/${encodeURIComponent(profileId)}`, {
    method: 'POST',
    body: JSON.stringify({
      immediate: input.immediate ?? false,
      resume: input.resume ?? false,
      reason: input.reason ?? '',
    }),
  });
}

/**
 * `handleAdminExtendTrial` always writes `trial_end` after moving the Stripe
 * trial. A body missing it is a dropped response, not "nothing changed" —
 * `runTrialExtension` would otherwise format the missing date as "—" and free
 * the button up for another click, extending the trial by the same number of
 * days again. See Learn infra flaw audit item 196.
 *
 * The key names the operator's intent. The server binds it to the subscription
 * and the day count, so a retry after a lost response answers with the first
 * result (`replayed`) instead of adding the days a second time.
 */
export async function extendUserTrial(
  profileId: string,
  days: number,
  reason: string,
  idempotencyKey: string,
) {
  const res = await platformAuthRequest<{ trial_end: string; status: string; replayed?: boolean }>(
    `/api/billing/admin/trial/${encodeURIComponent(profileId)}`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ days, reason }),
    },
  );
  return requireDocument(res, ['trial_end']);
}
