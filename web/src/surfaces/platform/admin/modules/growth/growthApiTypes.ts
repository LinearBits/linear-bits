import type { CompDuration } from '@admin/modules/comps/compsApi';

export type BillingInterval = 'week' | 'month' | 'year';
export const BILLING_INTERVALS: readonly BillingInterval[] = ['week', 'month', 'year'];

export type PromoStatus = 'live' | 'scheduled' | 'expired' | 'exhausted' | 'inactive' | 'archived';
export type PromoStatusFilter = PromoStatus | 'all';
export const PROMO_STATUSES: readonly PromoStatus[] = [
  'live',
  'scheduled',
  'expired',
  'exhausted',
  'inactive',
  'archived',
];

export type PromoStats = {
  started: number;
  trialing: number;
  converted: number;
  canceled: number;
  expired: number;
  /** trialing + converted + canceled. */
  redeemed: number;
  /** converted / (converted + canceled); null before any trial has ended. */
  conversion_rate: number | null;
};

export type PromoCode = {
  id: string;
  code: string;
  description: string;
  trial_days: number;
  plan_ids: string[];
  intervals: BillingInterval[];
  new_customers_only: boolean;
  max_redemptions: number | null;
  per_customer_limit: number;
  starts_at: string | null;
  expires_at: string | null;
  active: boolean;
  campaign: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  created_by_email: string | null;
  status: PromoStatus;
  stats: PromoStats;
  share_path: string;
};

export type PromoCodeInput = {
  /** Optional on create (the server generates one); immutable afterwards. */
  code?: string;
  description: string;
  trial_days: number;
  plan_ids: string[];
  intervals: BillingInterval[];
  new_customers_only: boolean;
  max_redemptions: number | null;
  per_customer_limit: number;
  starts_at: string | null;
  expires_at: string | null;
  active: boolean;
  campaign: string | null;
};

export type PromoRedemptionStatus = 'started' | 'trialing' | 'converted' | 'canceled' | 'expired';

export type PromoRedemption = {
  id: string;
  profile_id: string | null;
  email: string | null;
  plan_id: string;
  interval: string;
  trial_days: number;
  status: PromoRedemptionStatus;
  started_at: string;
  trial_started_at: string | null;
  converted_at: string | null;
  canceled_at: string | null;
  checkout_session_id: string;
};

export type GrowthPage<T> = { items: T[]; total: number };

export type ReferralFunnel = {
  visits: number;
  claims: number;
  activated: number;
  converted: number;
};

export type ReferralSeriesPoint = { date: string; visits: number; claims: number; rewards: number };

/** One UTC day of promo redemption events (`GET …/promo-codes/overview`). */
export type PromoSeriesPoint = {
  date: string;
  started: number;
  trialing: number;
  converted: number;
  canceled: number;
};

/** Redemptions whose Checkout opened in the window, plus their daily events. */
export type PromoOverview = { days: number; stats: PromoStats; series: PromoSeriesPoint[] };

export type ReferralTotals = {
  codes: number;
  active_referrers: number;
  weeks_granted_referee: number;
  weeks_granted_referrer: number;
  milestones_awarded: number;
};

export type TopReferrer = {
  profile_id: string;
  email: string;
  display_name: string;
  code: string;
  code_disabled: boolean;
  visits: number;
  invited: number;
  rewarded: number;
  converted: number;
  last_claim_at: string | null;
};

export type ReferralOverview = {
  funnel: ReferralFunnel;
  series: ReferralSeriesPoint[];
  totals: ReferralTotals;
  top_referrers: TopReferrer[];
};

export type ReferralClaimStatus = 'pending' | 'activated' | 'revoked';
export type ReferralClaimStatusFilter = ReferralClaimStatus | 'all';

export type ReferralClaim = {
  /** The referral comp's id — what `POST /api/admin/comps/{id}/revoke` takes. */
  id: string;
  code: string;
  claimant_profile_id: string;
  claimant_email: string;
  referrer_profile_id: string;
  referrer_email: string;
  claimed_at: string;
  granted_until: string;
  rewarded_at: string | null;
  revoked_at: string | null;
  status: ReferralClaimStatus;
  /** e.g. `same_domain`, `burst`. */
  flags: string[];
};

export type ReferralMilestone = { referrals: number; reward: CompDuration };

export type ReferralProgramSettings = {
  enabled: boolean;
  referee_reward: CompDuration;
  referrer_reward: CompDuration;
  reward_cap: number;
  reward_window_days: number;
  milestones: ReferralMilestone[];
  share_message: string;
  updated_at: string;
  updated_by_email: string | null;
};

export type ReferralSettingsInput = Omit<
  ReferralProgramSettings,
  'updated_at' | 'updated_by_email'
>;

export type ReferralCodeState = {
  code: string;
  disabled_at: string | null;
  disabled_reason?: string | null;
};

/**
 * Statuses that mean "this server has no Growth API yet" rather than "this
 * read failed": the backend ships separately and may lag the console.
 */
export const GROWTH_EXPORT_CAP = 5000;
export type GrowthExport<T> = { rows: T[]; total: number; capped: boolean };
