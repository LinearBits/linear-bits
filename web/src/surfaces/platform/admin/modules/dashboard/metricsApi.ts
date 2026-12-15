import { platformFetchStatus } from '@linearbits/shared/api/client';

/**
 * The full `/api/admin/metrics` response, which is shared with the standalone
 * console. `jobs`, `health.pollStaleMinutes` and `health.seeds.jobSources`
 * describe the Job Hunt Hub and are intentionally not surfaced here — the type
 * stays complete so it keeps describing what the endpoint actually returns
 * (`health.seeds` is iterated with `Object.values`, so an incomplete type there
 * would silently misreport), and DashboardWorkbench says why they are unused.
 */
export interface AdminMetrics {
  generatedAt: string;
  users: { total: number; new7d: number; prev7d: number; admins: number };
  /**
   * Plan-population counts. `paid` counts profiles on a paid plan_id, which
   * includes trialing and comped accounts — `ops.revenue.payingActive` is the
   * billed population.
   *
   * `mrrCents` used to live here as a hardcoded $2/$5 per month and is gone: it
   * predated Pro being $17 and ignored the billing cycle entirely. Revenue reads
   * from `ops.revenue` only.
   */
  billing: { starter: number; pro: number; paid: number };
  /**
   * The customer-operations block. `ops.revenue.mrrCents` prices from the live
   * plan catalog, against the cycle each subscriber actually bought, and excludes
   * trialing/comped accounts. `ops.revenue.mrrUnpriced` counts active
   * subscribers whose cycle could not be priced — non-zero means the figure is
   * an undercount rather than a drop.
   */
  ops?: AdminOpsMetrics;
  /** False when only the customer-ops aggregate failed; the other blocks remain live. */
  opsAvailable?: boolean;
  /**
   * The token meter between signup and subscription — the population the
   * free tier is priced against. Absent on an API that predates it.
   */
  wallet?: AdminWalletMetrics | null;
  walletAvailable?: boolean;
  /**
   * The daily sandbox-run allowance between signup and subscription
   * (migration 279). Absent on an API that predates it.
   */
  runQuota?: AdminRunQuotaMetrics | null;
  runQuotaAvailable?: boolean;
  /** The paid funnel and churn from server facts (migration 283). */
  funnel?: AdminFunnelMetrics | null;
  funnelAvailable?: boolean;
  /**
   * Retention of members activated in the last 90 days, free → Pro conversion
   * and the habit distribution. Absent on an API that predates it.
   */
  acquisition?: AdminAcquisitionMetrics | null;
  acquisitionAvailable?: boolean;
  /**
   * The cost side of MRR. `available` is false until the fixed costs are
   * declared in env (RAILWAY_MONTHLY_CENTS and friends); the variable side —
   * metered AI spend, mail sends, Stripe fees derived from MRR — is reported
   * either way. Absent on an API that predates it.
   */
  costs?: AdminCostMetrics;
  content: { courses: number; problems: number; items: number };
  pages: { total: number; published: number };
  auditCount: number;
  signups: { date: string; count: number }[];
  signupsAvailable: boolean;
  health: {
    /** null when the latency probe itself failed — the database did not answer. */
    dbLatencyMs: number | null;
    pollStaleMinutes: number | null;
    webhookLagSeconds: number | null;
    schemaVersion: string;
    migration?: {
      appliedVersion: string;
      latestVersion: string;
      appliedCount: number;
      totalCount: number;
      pendingCount: number;
      driftedCount?: number;
      unverifiedCount?: number;
      checksumTracking?: boolean;
      available: boolean;
    };
    seeds?: {
      achievements: number;
      contentCourses: number;
      jobSources: number;
    };
    seedStatus?: {
      available: boolean;
      achievements: SeedState;
      content: SeedState;
      jobtrace: SeedState;
    };
  };
}

export interface AdminOpsMetrics {
  revenue: {
    mrrCents: number;
    /**
     * Active subscribers whose billing cycle could not be priced against the
     * catalog — written before the cycle was recorded, or on a price no longer
     * sold. They contribute nothing to mrrCents, so a non-zero value means the
     * figure is an undercount rather than churn.
     */
    mrrUnpriced?: number;
    payingActive: number;
    trialing: number;
    comped: number;
    pastDue: number;
    canceled30d: number;
    /** About to be charged for the first time — next week's support volume. */
    trialEndingIn3d: number;
    /** Trials old enough to have resolved (started 37–7 days ago). */
    trialsSettled: number;
    trialsConverted: number;
    /** null when no trial has settled yet — "no data" is not "nobody converted". */
    trialConversionRate: number | null;
  };
  refunds: {
    /**
     * False when the refund ledger could not be read; the amounts are then
     * placeholders, not "nothing refunded". Absent on an API that predates it.
     */
    available?: boolean;
    count30d: number;
    /** USD only; nonUsdCount30d counts the refunds it leaves out. */
    amountCents30d: number;
    countAll: number;
    /** USD only; nonUsdCountAll counts the refunds it leaves out. */
    amountCentsAll: number;
    /** Absent on an API that predates the USD-only sums. */
    nonUsdCount30d?: number;
    nonUsdCountAll?: number;
  };
  support: {
    open: number;
    /** Open tickets where the last word was the customer's. */
    awaitingUs: number;
    neverAnswered: number;
    oldestWaitingDays: number | null;
    medianFirstReplyHours: number | null;
    new24h: number;
    /** Waiting tickets filed at high/urgent — what Pro's "Priority support" promises. */
    priorityWaiting: number;
  };
  reliability: {
    clientErrors24h: number;
    clientErrorUsers24h: number;
    webhookUnprocessed: number;
    webhookLagSeconds: number | null;
  };
}

interface AdminFunnelMetrics {
  windowDays: number;
  /** Non-anonymous, non-test accounts created in the window. */
  signups: number;
  /** Signups with any activity day within 24h of creation. */
  activated: number;
  /** Signups whose daily run allowance reached zero at least once. */
  hitLimit: number;
  /** Signups for whom the API created a plan checkout session. */
  checkoutStarted: number;
  /** Signups with a trialing/active/comp subscription event. */
  purchased: number;
  /** Paying at the window start, and subscriptions that ended inside it. */
  payingAtStart: number;
  canceled: number;
  churnRate: number;
  /** Recorded cancel intents by reason, window-wide. */
  cancelReasons: Record<string, number>;
}

/** A cohort old enough to be measured, and how many of it came back. */
interface CohortMetric {
  eligible: number;
  retained: number;
  rate: number;
}

/**
 * `acquisition_metrics.go`: members activated (did something within 24h of
 * signing up) in the last `windowDays`. D1/D7/D30 count a return on exactly
 * that day after activation, over the members activated long enough ago.
 */
interface AdminAcquisitionMetrics {
  windowDays: number;
  activated: number;
  activityDays: {
    one: number;
    two: number;
    threeToFive: number;
    sixToTen: number;
    elevenPlus: number;
  };
  d1: CohortMetric;
  d7: CohortMetric;
  d30: CohortMetric;
  /** Activated while free, then started Pro (trial, paid or comp). */
  freeToPro: { eligible: number; converted: number; rate: number };
  /** First paid 30–90 days ago and active again on day 30. */
  paidD30: CohortMetric;
}

interface AdminRunQuotaMetrics {
  /** "2026-10-15" — the UTC day the "today" tiles describe. */
  dayRef: string;
  /** The free plan's configured daily allowance; 0 when missing or unlimited. */
  limit: number;
  /** Non-anonymous, non-test accounts. */
  members: number;
  /** Members who spent at least one run today. */
  ranToday: number;
  /** Every run spent today. */
  runsToday: number;
  /** Today's runners with nothing left today. */
  hitLimit: number;
  /** Members who spent a run in the last seven days. */
  ran7d: number;
  /** Of those, how many started a paid plan in the same window. */
  converted7d: number;
}

interface AdminCostMetrics {
  available: boolean;
  /** Env names still unset when `available` is false. */
  missing?: string[];
  mrrCents: number;
  fixedCents: number;
  fixed: { railwayCents: number; linodeCents: number; domainsCents: number; otherCents: number };
  variableCents: number;
  variable: { openaiCents: number; mailCents: number; stripeFeeCents: number };
  /** mrr − fixed − variable; 0 while unavailable. */
  marginCents: number;
  inputs: {
    sendsMtd: number;
    resendCentsPerThousand: number;
    stripeFeeBps: number;
    stripeFeeFixedCents: number;
    payingActive: number;
  };
  /** False when the AI and mail ledgers could not be read this poll. */
  usageAvailable: boolean;
}

interface AdminWalletMetrics {
  /** "month:2026-09" — the current token period. */
  periodRef: string;
  /** The free plan's configured monthly grant; 0 when missing or unlimited. */
  allowance: number;
  /** Non-anonymous, non-test accounts. */
  members: number;
  /** Members who read their wallet this period; the rest never opened the app. */
  walletsClaimed: number;
  /** Members who bought anything priced this period. */
  spenders: number;
  /** Cumulative counts below each of the app's own warning lines. */
  low: number;
  critical: number;
  empty: number;
  spentTokens: number;
  spendP50: number;
  spendP90: number;
  spendMax: number;
  /** Spenders who started a paid plan this period. */
  convertedSpenders: number;
  byAction: { actionKey: string; count: number; tokens: number; profiles: number }[];
}

interface SeedState {
  status: string;
  rowCount: number;
  checksumCurrent: boolean;
  lastRunAt: string | null;
}

export type MetricsResult = { ok: true; data: AdminMetrics } | { ok: false; error: string };

/** Reject incomplete metrics before they replace the current dashboard. */
function normalizeMetrics(data: AdminMetrics | null): MetricsResult {
  if (
    !data?.users ||
    !data.billing ||
    !data.content ||
    !data.pages ||
    !data.health ||
    !Array.isArray(data.signups) ||
    typeof data.signupsAvailable !== 'boolean'
  ) {
    return { ok: false, error: 'Metrics payload incomplete' };
  }
  return { ok: true, data };
}

export async function fetchAdminMetrics(): Promise<MetricsResult> {
  const res = await platformFetchStatus<AdminMetrics>('/api/admin/metrics');
  if (!res.ok) return { ok: false, error: res.error };
  return normalizeMetrics(res.data);
}

export interface AuditRow {
  id: number;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  resource: string;
  record_id: string | null;
  summary: string | null;
  ip: string | null;
  request_id?: string | null;
  created_at: string;
}

export type AuditFeedResult = { ok: true; data: AuditRow[] } | { ok: false; error: string };

export function mrrTileCaption(revenue: AdminOpsMetrics['revenue']): {
  sub: string;
  alarm: boolean;
} {
  const unpriced = revenue.mrrUnpriced ?? 0;
  const base = `${revenue.payingActive} paying · ${revenue.comped} comped`;
  if (unpriced <= 0) return { sub: base, alarm: false };
  return {
    sub: `${base} · ${unpriced} unpriced — MRR is an undercount`,
    alarm: true,
  };
}

/**
 * Refund sums are USD only: a regional-price refund is in the customer's own
 * currency, and adding its minor units to cents would be wrong. A count of the
 * refunds left out, as a caption fragment, so a partial sum never reads as the
 * whole one; '' when nothing was left out.
 */
export function nonUsdRefundNote(count: number | undefined): string {
  return count != null && count > 0 ? ` (${count} non-USD not summed)` : '';
}

export async function fetchAuditFeed(limit = 14): Promise<AuditFeedResult> {
  const res = await platformFetchStatus<{ rows: AuditRow[] }>(
    `/api/admin/audit?_start=0&_end=${limit}`,
  );
  if (!res.ok) return { ok: false, error: res.error };
  if (!Array.isArray(res.data?.rows)) {
    return { ok: false, error: 'Audit feed response is invalid.' };
  }
  return { ok: true, data: res.data.rows };
}

/** Total audited admin actions; the list is newest-first, so one row is enough. */
export async function fetchAuditTotal(): Promise<
  { ok: true; total: number } | { ok: false; error: string }
> {
  const res = await platformFetchStatus<{ rows: AuditRow[]; total?: number }>(
    '/api/admin/audit?_start=0&_end=1',
  );
  if (!res.ok) return { ok: false, error: res.error };
  if (typeof res.data?.total !== 'number') {
    return { ok: false, error: 'Audit response is invalid.' };
  }
  return { ok: true, total: res.data.total };
}

/** Migration state as one short phrase, shared by the overview and the System teaser. */
export function migrationStatus(migration: AdminMetrics['health']['migration']): {
  label: string;
  tone: 'bad' | 'warn' | undefined;
} {
  if (!migration?.available) return { label: 'status unavailable', tone: 'warn' };
  if ((migration.driftedCount ?? 0) > 0) {
    return { label: `${migration.driftedCount} drifted`, tone: 'bad' };
  }
  if ((migration.unverifiedCount ?? 0) > 0) {
    return { label: `${migration.unverifiedCount} unverified`, tone: 'warn' };
  }
  if (migration.pendingCount > 0)
    return { label: `${migration.pendingCount} pending`, tone: 'warn' };
  return { label: 'up to date', tone: undefined };
}
