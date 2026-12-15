import { platformFetchStatus } from '@linearbits/shared/api/client';
import { accountQuery, platformData } from '../query/accountQuery';

type UserBillingHistoryResponse = {
  profile_id: string;
  subscription_events: Array<{
    id: number;
    status: string;
    previous_status: string;
    plan_id: string;
    previous_plan: string;
    stripe_subscription_id: string;
    cancel_reason: string;
    save_offer: string;
    created_at: string;
  }>;
  grants: Array<{
    id: string;
    source_kind: string;
    reason: string;
    entitlement_key: string;
    content_ref_type: string;
    content_ref_id: string;
    grant_amount: number | null;
    starts_at: string;
    expires_at: string | null;
    state: string;
  }>;
  promo_redemptions: Array<{
    code: string;
    plan_id: string;
    interval: string;
    trial_days: number;
    status: string;
    started_at: string;
  }>;
  meter_ledger: Array<{
    id: number;
    meter_key: string;
    delta: number;
    reason: string;
    ref_id: string;
    period_ref: string;
    created_at: string;
  }>;
};

export function userBillingHistoryQuery(userId: string, reloadNonce: number) {
  return accountQuery(
    ['admin', 'billing-history', userId, reloadNonce],
    async (signal) => {
      const history = await platformData<UserBillingHistoryResponse>(
        platformFetchStatus<UserBillingHistoryResponse>(
          `/api/admin/billing/users/${encodeURIComponent(userId)}/history`,
          { signal },
        ),
      );
      if (!history || history.profile_id !== userId) {
        throw new Error('Could not match this history to the current account.');
      }
      return history;
    },
    { staleTime: 0 },
  );
}
