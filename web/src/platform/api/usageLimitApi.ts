/**
 * Per-period usage limits (migration 299).
 *
 * Every metered surface — sandbox runs, debug traces, printable packs, timed
 * assessments, interview boards — answers a spent allowance with the same 402
 * body, so one parser and one sentence builder serve them all. The numbers and
 * periods are admin rows (Billing Catalog → Usage limits), never constants
 * here.
 *
 * The server contract lives in backend/internal/platform/entitlementkit/limits.go.
 */

export type UsagePeriod = 'day' | 'week' | 'month' | 'never';

export interface UsageLimitDenial {
  key: string;
  limit: number;
  period: UsagePeriod;
  /** ISO timestamp the allowance refills; absent for a total allowance. */
  resetsAt?: string;
  /** The plan that lifts the limit, from the live catalog. */
  minPlan?: string;
}

const USAGE_LIMIT_REACHED = 'usage_limit_reached';

function normalizePeriod(raw: unknown): UsagePeriod {
  return raw === 'week' || raw === 'month' || raw === 'never' ? raw : 'day';
}

/** The denial carried by a 402 body, or null for any other answer. */
export function parseUsageLimitDenial(status: number, body: unknown): UsageLimitDenial | null {
  if (status !== 402 || !body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  if (raw.reason !== USAGE_LIMIT_REACHED) return null;
  return {
    key: typeof raw.key === 'string' ? raw.key : '',
    limit: typeof raw.limit === 'number' ? raw.limit : 0,
    period: normalizePeriod(raw.period),
    ...(typeof raw.resets_at === 'string' ? { resetsAt: raw.resets_at } : {}),
    ...(typeof raw.min_plan === 'string' ? { minPlan: raw.min_plan } : {}),
  };
}

/** " Pro raises the limit." when a bigger plan exists; the server names none at the top. */
export function usageLimitUpgradeNote(denial: Pick<UsageLimitDenial, 'minPlan'>): string {
  return denial.minPlan ? ' Pro raises the limit.' : '';
}

const PERIOD_NOUN: Record<UsagePeriod, string> = {
  day: 'today',
  week: 'this week',
  month: 'this month',
  never: '',
};

/** "today", "this week", "this month", or "" for a total allowance. */
export function usagePeriodNoun(period: UsagePeriod | undefined): string {
  return PERIOD_NOUN[period ?? 'day'] ?? 'today';
}

/** "Mon, Oct 20" — when a weekly or monthly allowance refills, in local time. */
export function usageRefillLabel(resetsAt: string | undefined, now = new Date()): string | null {
  if (!resetsAt) return null;
  const at = new Date(resetsAt);
  if (Number.isNaN(at.getTime())) return null;
  const hours = (at.getTime() - now.getTime()) / 3_600_000;
  if (hours <= 0) return null;
  if (hours < 24) {
    return `at ${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  }
  return `on ${at.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
}

/**
 * "You have used this week's 3 timed assessments. They refill on Mon, Oct 20."
 * `noun` is the plural of the thing counted. Paid plans have limits too, so the
 * sentence never calls the allowance free.
 */
export function usageLimitMessage(
  denial: UsageLimitDenial,
  noun: string,
  now = new Date(),
): string {
  const when = usagePeriodNoun(denial.period);
  const count = denial.limit > 0 ? `${denial.limit} ` : '';
  const used =
    denial.period === 'never'
      ? `You have used your ${count}${noun}.`
      : `You have used ${when === 'today' ? "today's" : `${when}'s`} ${count}${noun}.`;
  const refill = usageRefillLabel(denial.resetsAt, now);
  return refill ? `${used} They refill ${refill}.` : used;
}
