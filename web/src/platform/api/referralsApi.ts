import { platformFetchResult, type PlatformResult } from './platformClient';

/** One reward step on the program's ladder ("3 friends → two free weeks"). */
export interface ReferralMilestone {
  referrals: number;
  reward_label: string;
  reached: boolean;
  awarded_at: string | null;
}

/** Operator-configured program copy and rewards, as `/api/referrals/me` reports them. */
export interface ReferralProgram {
  enabled: boolean;
  /** What a friend gets, e.g. "a free week". */
  referee_reward_label: string;
  /** What the member gets per activated friend. */
  referrer_reward_label: string;
  share_message: string;
  milestones: ReferralMilestone[];
}

export type ReferralHistoryStatus = 'joined' | 'activated' | 'revoked';

/** One friend who claimed this member's code; `friend` is already masked server-side. */
export interface ReferralHistoryEntry {
  id: string;
  friend: string;
  status: ReferralHistoryStatus;
  joined_at: string;
  rewarded_at: string | null;
}

/**
 * What `GET /api/referrals/me` answers for the signed-in member.
 *
 * Everything after `claimed_until` arrived with the configurable program and
 * is optional here, so a card served by an older API still renders.
 */
export interface ReferralStatus {
  code: string;
  /** App path of the share link, e.g. `/start?ref=ABCD2345#room`. */
  share_path: string;
  invited: number;
  rewarded: number;
  rewards_remaining: number;
  reward_cap: number;
  reward_window_days: number;
  /** Set when this member redeemed someone else's code: when their week ends. */
  claimed_until?: string;
  /** An operator switched this member's code off; it can no longer be claimed. */
  code_disabled?: boolean;
  /** Landings on this member's link, all time. */
  visits?: number;
  /** Friends who claimed but have not activated yet (no reward paid). */
  pending?: number;
  program?: ReferralProgram;
  /** Newest first, at most 50. */
  history?: ReferralHistoryEntry[];
}

export interface ReferralClaim {
  ok: true;
  plan_id: string;
  plan_name: string;
  duration_label: string;
  granted_until: string;
}

export function getReferralStatus(): Promise<PlatformResult<ReferralStatus>> {
  return platformFetchResult<ReferralStatus>('/api/referrals/me', { cache: 'no-store' });
}

export function claimReferral(code: string): Promise<PlatformResult<ReferralClaim>> {
  return platformFetchResult<ReferralClaim>('/api/referrals/claim', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

/**
 * Counts one landing on a share link. Anonymous on purpose — the server hashes
 * the connection, never a session — and always 204 for a well-formed code.
 */
export function postReferralVisit(code: string, path: string): Promise<PlatformResult<null>> {
  return platformFetchResult<null>('/api/referrals/visit', {
    method: 'POST',
    auth: false,
    keepalive: true,
    body: JSON.stringify({ code, path }),
  });
}
