import type { PlanAllowance, PlanAllowancePeriod } from '@linearbits/shared/billing/types';
import { jobsPlanAllowances } from '@linearbits/jobs-contracts/lib/billingCatalog';

/**
 * Per-plan meter allowances, read from the billing catalog.
 *
 * The admin edits them in Billing catalog → Usage limits; the catalog carries
 * them on each plan row as `allowances[meterKey] = { limit, period }`, with
 * `limit === -1` for unlimited. Copy that names a quota reads it from here so a
 * changed limit or period reaches every sentence at once.
 */
export type { PlanAllowance, PlanAllowancePeriod };

export type MeterKey =
  | 'sandbox_runs'
  | 'debug_traces'
  | 'ai_requests'
  | 'printable_pack_exports'
  | 'timed_assessment_starts'
  | 'interview_boards'
  | 'board_guests'
  | 'saved_searches'
  | 'tracked_jobs'
  | 'job_applies'
  | 'resume_slots'
  | 'hosted_resume_drafts'
  | 'semantic_matches'
  | 'booking_links'
  | 'certificate_claims'
  | 'streak_freezes';

const UNLIMITED_ALLOWANCE = -1;

/** The plan-row fields this module reads. */
interface AllowancePlanRow {
  id: string;
  allowances?: Record<string, PlanAllowance> | undefined;
}

type CatalogLike =
  | { plans?: readonly AllowancePlanRow[] | undefined }
  | readonly AllowancePlanRow[]
  | null
  | undefined;

/**
 * What the seeded catalog grants, including migration 464's hosted capacity
 * and the free daily taste of hosted runs (20261122021735_free_hosted_run_taste),
 * used only while the catalog is unread or does not describe the plan. The
 * public catalog omits Pro when its Stripe prices are not configured.
 */
export const FALLBACK_PLAN_ALLOWANCES: Readonly<
  Record<string, Partial<Record<MeterKey, PlanAllowance>>>
> = {
  free: {
    sandbox_runs: { limit: 3, period: 'day' },
    debug_traces: { limit: 0, period: 'day' },
    ai_requests: { limit: 0, period: 'day' },
    printable_pack_exports: { limit: 0, period: 'month' },
    timed_assessment_starts: { limit: 0, period: 'week' },
    interview_boards: { limit: 1, period: 'never' },
    board_guests: { limit: 1, period: 'never' },
    ...jobsPlanAllowances.free,
    booking_links: { limit: 1, period: 'never' },
    streak_freezes: { limit: 1, period: 'month' },
  },
  starter: {
    debug_traces: { limit: 0, period: 'day' },
    printable_pack_exports: { limit: 0, period: 'month' },
    timed_assessment_starts: { limit: 0, period: 'week' },
    ...jobsPlanAllowances.starter,
  },
  pro: {
    sandbox_runs: { limit: 100, period: 'day' },
    debug_traces: { limit: 200, period: 'day' },
    ai_requests: { limit: 20, period: 'day' },
    printable_pack_exports: { limit: 100, period: 'month' },
    timed_assessment_starts: { limit: 50, period: 'week' },
    interview_boards: { limit: 10, period: 'never' },
    board_guests: { limit: 9, period: 'never' },
    ...jobsPlanAllowances.pro,
    booking_links: { limit: 25, period: 'never' },
    certificate_claims: { limit: UNLIMITED_ALLOWANCE, period: 'never' },
    streak_freezes: { limit: 4, period: 'month' },
  },
};

function planRows(catalog: CatalogLike): readonly AllowancePlanRow[] {
  if (!catalog) return [];
  if (Array.isArray(catalog)) return catalog;
  return (catalog as { plans?: readonly AllowancePlanRow[] }).plans ?? [];
}

const PERIODS: readonly PlanAllowancePeriod[] = ['day', 'week', 'month', 'never', 'billing_cycle'];

function asAllowance(raw: unknown): PlanAllowance | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { limit?: unknown; period?: unknown };
  if (typeof value.limit !== 'number' || !Number.isFinite(value.limit)) return null;
  const period = PERIODS.includes(value.period as PlanAllowancePeriod)
    ? (value.period as PlanAllowancePeriod)
    : 'day';
  return { limit: value.limit < 0 ? UNLIMITED_ALLOWANCE : Math.floor(value.limit), period };
}

/** The catalog's allowance for one plan and meter, or null when it names none. */
export function planAllowance(
  catalog: CatalogLike,
  planId: string,
  meterKey: MeterKey | string,
): PlanAllowance | null {
  const row = planRows(catalog).find((plan) => plan.id === planId);
  return asAllowance(row?.allowances?.[meterKey]);
}

/**
 * The allowance copy should state. A plan row that carries `allowances` is the
 * answer, including "no rule for this meter" (null). A catalog that is unread,
 * lacks the plan, or predates allowances falls back to the seeded value.
 */
export function resolvePlanAllowance(
  catalog: CatalogLike,
  planId: string,
  meterKey: MeterKey | string,
  fallback: PlanAllowance | null = FALLBACK_PLAN_ALLOWANCES[planId]?.[meterKey as MeterKey] ?? null,
): PlanAllowance | null {
  const row = planRows(catalog).find((plan) => plan.id === planId);
  if (!row || !row.allowances) return fallback;
  return asAllowance(row.allowances[meterKey]);
}

const PERIOD_PHRASE: Record<PlanAllowancePeriod, string> = {
  day: 'a day',
  week: 'a week',
  month: 'a month',
  never: 'in total',
  billing_cycle: 'per billing period',
};

/** "a day" / "a week" / "a month" / "in total" / "per billing period". */
export function allowancePeriodPhrase(period: PlanAllowancePeriod | undefined): string {
  return PERIOD_PHRASE[period ?? 'day'] ?? PERIOD_PHRASE.day;
}

type Noun = string | readonly [singular: string, plural: string];

function nounFor(noun: Noun | undefined, count: number): string {
  if (!noun) return '';
  if (typeof noun === 'string') return noun;
  return count === 1 ? noun[0] : noun[1];
}

/**
 * "500 a day", "3 a week", "unlimited" — or with a noun, "500 runs a day",
 * "1 timed assessment a week", "unlimited runs". Never "daily" unless the
 * period is a day.
 */
export function describeAllowance(allowance: PlanAllowance, noun?: Noun): string {
  if (allowance.limit < 0) {
    const plural = nounFor(noun, 2);
    return plural ? `unlimited ${plural}` : 'unlimited';
  }
  const word = nounFor(noun, allowance.limit);
  return `${allowance.limit}${word ? ` ${word}` : ''} ${allowancePeriodPhrase(allowance.period)}`;
}

/**
 * "500 runs and 200 debug traces a day" when both share a period, otherwise
 * each with its own ("500 runs a day and 20 debug traces a week"). Null when
 * neither is known, so the caller can fall back to wording without numbers.
 */
export function runsAndTracesPhrase(
  runs: PlanAllowance | null,
  traces: PlanAllowance | null,
): string | null {
  const RUNS: Noun = ['hosted run', 'hosted runs'];
  const TRACES: Noun = ['debug trace', 'debug traces'];
  if (runs && traces) {
    if (runs.limit >= 0 && traces.limit >= 0 && runs.period === traces.period) {
      return `${runs.limit} ${nounFor(RUNS, runs.limit)} and ${traces.limit} ${nounFor(
        TRACES,
        traces.limit,
      )} ${allowancePeriodPhrase(runs.period)}`;
    }
    return `${describeAllowance(runs, RUNS)} and ${describeAllowance(traces, TRACES)}`;
  }
  if (runs) return describeAllowance(runs, RUNS);
  if (traces) return describeAllowance(traces, TRACES);
  return null;
}

/** The run-related allowances upgrade copy names, for Free and the paid plan. */
export interface RunAllowances {
  freeRuns: PlanAllowance | null;
  freeTraces: PlanAllowance | null;
  paidRuns: PlanAllowance | null;
  paidTraces: PlanAllowance | null;
}

export function resolveRunAllowances(catalog: CatalogLike, paidPlanId = 'pro'): RunAllowances {
  return {
    freeRuns: resolvePlanAllowance(catalog, 'free', 'sandbox_runs'),
    freeTraces: resolvePlanAllowance(catalog, 'free', 'debug_traces'),
    paidRuns: resolvePlanAllowance(catalog, paidPlanId, 'sandbox_runs'),
    paidTraces: resolvePlanAllowance(catalog, paidPlanId, 'debug_traces'),
  };
}

/**
 * What the paid plan's run and trace allowances come to ("500 runs and 200
 * debug traces a day"), or a phrase without numbers when none is on record.
 */
export function paidRunLimitsPhrase(
  allowances: Pick<RunAllowances, 'paidRuns' | 'paidTraces'>,
): string {
  return (
    runsAndTracesPhrase(allowances.paidRuns, allowances.paidTraces) ??
    'higher run and debug-trace limits'
  );
}
