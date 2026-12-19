import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

/**
 * One plan's (or add-on offer's) allowance for a metered entitlement. `none`
 * is no grant rule at all — the plan gets no allowance, and the surface falls
 * back to its plan gate — `unlimited` is a NULL amount, `limit` the number.
 */
export type UsageLimitCell =
  | { mode: 'none' }
  | { mode: 'unlimited' }
  | { mode: 'limit'; limit: number };

export type UsageLimitPeriod = 'day' | 'week' | 'month' | 'never' | 'billing_cycle';

/** A meter entitlement as the Usage limits matrix edits it. */
export type UsageLimitRow = {
  key: string;
  service_id: string;
  display_name: string;
  description: string;
  unit: string;
  period: UsageLimitPeriod;
  active: boolean;
  /** What the limit actually gates, in operator words. */
  surface?: string;
  /** False when nothing in this service reads the meter (e.g. Jobs meters). */
  enforced: boolean;
  /** A standing count of things owned; it never resets. */
  countable: boolean;
  plans: Record<string, UsageLimitCell>;
  offers: Record<string, UsageLimitCell>;
};

export type UsageLimitsSnapshot = {
  plans: { id: string; name: string; active: boolean }[];
  offers: { id: string; title: string; kind: string; active: boolean }[];
  limits: UsageLimitRow[];
  periods: UsageLimitPeriod[];
};

export type UsageLimitUpdate = {
  period?: UsageLimitPeriod;
  active?: boolean;
  plans?: Record<string, UsageLimitCell>;
  offers?: Record<string, UsageLimitCell>;
  reason?: string;
};

/** Go marshals an absent limit as an omitted field; normalize to the union. */
function normalizeCell(raw: unknown): UsageLimitCell {
  const cell = (raw ?? {}) as { mode?: string; limit?: number };
  if (cell.mode === 'unlimited') return { mode: 'unlimited' };
  if (cell.mode === 'limit') return { mode: 'limit', limit: Number(cell.limit ?? 0) };
  return { mode: 'none' };
}

function normalizeCells(raw: unknown): Record<string, UsageLimitCell> {
  const out: Record<string, UsageLimitCell> = {};
  for (const [id, cell] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    out[id] = normalizeCell(cell);
  }
  return out;
}

export async function fetchUsageLimits(): Promise<FetchResult<UsageLimitsSnapshot>> {
  const res = await platformFetchStatus<UsageLimitsSnapshot>('/api/admin/billing/usage-limits');
  if (!res.ok) return res;
  if (!Array.isArray(res.data?.limits)) {
    return { ok: false, status: res.status, error: 'Usage limits response was incomplete' };
  }
  return {
    ...res,
    data: {
      plans: res.data.plans ?? [],
      offers: res.data.offers ?? [],
      periods: res.data.periods ?? ['day', 'week', 'month', 'never'],
      limits: res.data.limits.map((row) => ({
        ...row,
        plans: normalizeCells(row.plans),
        offers: normalizeCells(row.offers),
      })),
    },
  };
}

export function updateUsageLimit(key: string, update: UsageLimitUpdate) {
  return platformAuthRequest<{ ok: boolean; key: string }>(
    `/api/admin/billing/usage-limits/${encodeURIComponent(key)}`,
    { method: 'PUT', body: JSON.stringify(update) },
  );
}

const PERIOD_WORDS: Record<UsageLimitPeriod, string> = {
  day: 'a day',
  week: 'a week',
  month: 'a month',
  never: 'in total',
  billing_cycle: 'a billing cycle',
};

/** "5 a day", "Unlimited", "No allowance". */
export function describeCell(cell: UsageLimitCell, period: UsageLimitPeriod): string {
  if (cell.mode === 'none') return 'No allowance';
  if (cell.mode === 'unlimited') return 'Unlimited';
  return `${cell.limit} ${PERIOD_WORDS[period] ?? ''}`.trim();
}

export function sameCell(a: UsageLimitCell, b: UsageLimitCell): boolean {
  if (a.mode !== b.mode) return false;
  return a.mode !== 'limit' || a.limit === (b as { limit: number }).limit;
}
