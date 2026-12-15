import { platformFetchResult, type PlatformResult } from './platformClient';
import type { UsagePeriod } from './usageLimitApi';

/**
 * The sandbox-run allowance (migrations 279, 299).
 *
 * Running code is Pro, but a Free account holds a small allowance of sandbox
 * runs per period so the first green test happens before the paywall. The
 * limit AND the period are server rows (admin Billing Catalog → Usage limits),
 * never constants here, so an operator can retune either without shipping a
 * client. Debug traces have their own allowance, 0 unless an operator offers
 * a taster.
 *
 * The server contract lives in backend/internal/domains/learning/learning/run_quota.go.
 */
export interface RunQuotaState {
  /** Paid plan, staff, or runs are not gated on this deployment: no meter. */
  unlimited: boolean;
  /** Runs per period. Absent when unlimited. */
  limit?: number;
  /** Runs left this period. Absent when unlimited. */
  remaining?: number;
  /** day, week, month or never. Absent from a pre-299 API, which meant day. */
  period?: UsagePeriod;
  /** ISO timestamp the allowance refills. Absent for a "never" period. */
  resets_at?: string;
  /** A debug trace may start: paid plan, or a Free debug taster with traces left. */
  debug_allowed: boolean;
  /** The Free debug taster, when the operator offers one. */
  debug?: {
    unlimited: boolean;
    limit?: number;
    remaining?: number;
    period?: UsagePeriod;
    resets_at?: string;
  };
  /**
   * The AI coach may answer without Pro: an operator offers Free a coach taster
   * (ai_requests above 0) and some is left this period. Absent otherwise.
   */
  ai_allowed?: boolean;
  /** The Free AI coach taster, when the operator offers one. */
  ai?: {
    unlimited: boolean;
    limit?: number;
    remaining?: number;
    period?: UsagePeriod;
    resets_at?: string;
  };
  min_plan?: string;
}

/**
 * Reads the allowance without spending from it, so a Run button can say
 * "7 of 10 runs left today" before the first click.
 *
 *   401 — guest (sign in first)
 *   402 — a catalog with no allowance for this plan: the plain Pro prompt
 *   412 — cookie account changed since Learn confirmed the profile
 */
export function fetchRunQuota(expectedProfileId: string): Promise<PlatformResult<RunQuotaState>> {
  return platformFetchResult(
    `/api/learning/run-quota?expected_profile_id=${encodeURIComponent(expectedProfileId)}`,
  );
}
