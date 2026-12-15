import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';
import { listAdminUsers, type AdminUserListParams } from '@linearbits/shared/api/adminUsersApi';
import { type Profile } from '@linearbits/shared/api/types';

/** Cross-customer Revenue ledgers (`/api/admin/billing/{refunds,events,past-due,mrr-series}`). */

export type RefundLedgerRow = {
  id: string;
  profile_id: string;
  email: string;
  display_name: string;
  amount_cents: number;
  currency: string;
  reason: string;
  note: string;
  status: string;
  actor_email: string;
  stripe_refund_id: string;
  stripe_charge_id: string;
  created_at: string;
};

export type RefundCurrencyTotal = { currency: string; count: number; amount_cents: number };

export type RefundLedgerPage = {
  rows: RefundLedgerRow[];
  total: number;
  totals: RefundCurrencyTotal[];
};

export type SubscriptionEventRow = {
  id: number;
  profile_id: string;
  email: string;
  display_name: string;
  status: string;
  previous_status: string;
  plan_id: string;
  previous_plan: string;
  stripe_subscription_id: string;
  cancel_reason: string;
  cancel_note: string;
  save_offer: string;
  created_at: string;
};

export type SubscriptionEventPage = {
  rows: SubscriptionEventRow[];
  total: number;
  types: string[];
};

export type PastDueRow = {
  profile_id: string;
  email: string;
  display_name: string;
  plan_id: string;
  billing_interval: string;
  current_period_end: string | null;
  past_due_since: string | null;
  days_overdue: number;
  grace_days_remaining?: number;
  has_stripe_customer: boolean;
};

export type PastDuePage = { rows: PastDueRow[]; total: number };

export type PayingSeries = {
  points: { day: string; paying: number }[];
  current: number;
  days: number;
};

export type UnifiedRevenueRow = {
  source: 'pad_stripe' | 'erp_saas' | string;
  external_id: string;
  entry_kind: string;
  tenant_id: string;
  tenant_name?: string;
  amount_minor: number;
  currency: string;
  erp_invoice_id?: string | null;
  erp_invoice_number?: string | null;
  status: string;
  occurred_at: string;
  posted_at?: string | null;
};

export type UnifiedRevenueTotal = {
  source: string;
  currency: string;
  count: number;
  amount_minor: number;
};

export type UnifiedRevenuePage = {
  rows: UnifiedRevenueRow[];
  total: number;
  totals: UnifiedRevenueTotal[];
};

const LEDGER_SHAPE_ERROR = 'The server sent an unexpected ledger response';

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function pageQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    qs.set(key, String(value));
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

/**
 * The picker's `YYYY-MM-DD` as the instant that day starts here. The server
 * reads a bare date as a UTC day, so west of UTC the list and its totals took
 * in the evening before (and east of UTC dropped the morning of) the day
 * picked, against rows shown in local time. Anything else passes through.
 */
export function ledgerSinceParam(since: string | undefined): string | undefined {
  const day = since?.trim();
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  if (!match) return day;
  const [year, month, date] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const start = new Date(year, month, date);
  // An impossible day (Feb 31) rolls over in `Date`; leave it for the server to refuse.
  if (start.getFullYear() !== year || start.getMonth() !== month || start.getDate() !== date) {
    return day;
  }
  return start.toISOString();
}

/** Go encodes an empty slice as `null`; the console only ever sees arrays. */
function normalisePage<T extends { rows: unknown; total: unknown }>(
  res: FetchResult<T>,
): FetchResult<T> {
  if (!res.ok) return res;
  const data = res.data as T | null;
  if (!data || !isCount(data.total) || (data.rows !== null && !Array.isArray(data.rows))) {
    return { ok: false, status: res.status, error: LEDGER_SHAPE_ERROR };
  }
  return { ...res, data: { ...data, rows: data.rows ?? [] } };
}

export type LedgerPaging = { start?: number; end?: number };

export async function fetchRefundLedger(
  params: { since?: string; q?: string } & LedgerPaging = {},
): Promise<FetchResult<RefundLedgerPage>> {
  const res = normalisePage(
    await platformFetchStatus<RefundLedgerPage>(
      `/api/admin/billing/refunds${pageQuery({
        since: ledgerSinceParam(params.since),
        q: params.q?.trim(),
        _start: params.start ?? 0,
        _end: params.end ?? 50,
      })}`,
    ),
  );
  if (!res.ok) return res;
  return { ...res, data: { ...res.data, totals: res.data.totals ?? [] } };
}

export async function fetchSubscriptionEvents(
  params: { type?: string; q?: string } & LedgerPaging = {},
): Promise<FetchResult<SubscriptionEventPage>> {
  const res = normalisePage(
    await platformFetchStatus<SubscriptionEventPage>(
      `/api/admin/billing/events${pageQuery({
        type: params.type && params.type !== 'all' ? params.type : undefined,
        q: params.q?.trim(),
        _start: params.start ?? 0,
        _end: params.end ?? 50,
      })}`,
    ),
  );
  if (!res.ok) return res;
  return { ...res, data: { ...res.data, types: res.data.types ?? [] } };
}

export async function fetchPastDueQueue(
  params: LedgerPaging = {},
): Promise<FetchResult<PastDuePage>> {
  return normalisePage(
    await platformFetchStatus<PastDuePage>(
      `/api/admin/billing/past-due${pageQuery({
        _start: params.start ?? 0,
        _end: params.end ?? 50,
      })}`,
    ),
  );
}

export async function fetchPayingSeries(days = 90): Promise<FetchResult<PayingSeries>> {
  const res = await platformFetchStatus<PayingSeries>(
    `/api/admin/billing/mrr-series?days=${encodeURIComponent(String(days))}`,
  );
  if (!res.ok) return res;
  if (!res.data || !isCount(res.data.current)) {
    return { ok: false, status: res.status, error: LEDGER_SHAPE_ERROR };
  }
  return { ...res, data: { ...res.data, points: res.data.points ?? [] } };
}

export async function fetchUnifiedRevenueLedger(
  params: { source?: string; since?: string; q?: string } & LedgerPaging = {},
): Promise<FetchResult<UnifiedRevenuePage>> {
  const res = normalisePage(
    await platformFetchStatus<UnifiedRevenuePage>(
      `/api/admin/billing/unified-ledger${pageQuery({
        source: params.source && params.source !== 'all' ? params.source : undefined,
        since: ledgerSinceParam(params.since),
        q: params.q?.trim(),
        _start: params.start ?? 0,
        _end: params.end ?? 50,
      })}`,
    ),
  );
  if (!res.ok) return res;
  return { ...res, data: { ...res.data, totals: res.data.totals ?? [] } };
}

const SUBSCRIBER_EXPORT_PAGE = 200;
export const SUBSCRIBER_EXPORT_CAP = 5000;

/**
 * Every subscriber matching the list's filter, walked in server-sized pages of
 * `/api/admin/users` and stopped at {@link SUBSCRIBER_EXPORT_CAP}. `capped` says
 * the file is not the whole set.
 */
export async function fetchSubscriberExport(
  filters: Omit<AdminUserListParams, 'start' | 'end'>,
  cap = SUBSCRIBER_EXPORT_CAP,
): Promise<{ rows: Profile[]; total: number; capped: boolean }> {
  const rows: Profile[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += SUBSCRIBER_EXPORT_PAGE) {
    const page = await listAdminUsers({
      ...filters,
      start,
      end: start + Math.min(SUBSCRIBER_EXPORT_PAGE, cap - start),
    });
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length === 0 || rows.length >= total) break;
  }
  return { rows, total, capped: total > rows.length };
}

export const LEDGER_EXPORT_CAP = 5000;

/**
 * Walks a paged ledger for a CSV: server-sized pages, stopped at `cap`.
 * `capped` says the file is not the whole filtered set.
 */
export async function walkLedger<Row>(
  fetchPage: (paging: {
    start: number;
    end: number;
  }) => Promise<FetchResult<{ rows: Row[]; total: number }>>,
  cap = LEDGER_EXPORT_CAP,
): Promise<FetchResult<{ rows: Row[]; total: number; capped: boolean }>> {
  const rows: Row[] = [];
  let total = 0;
  let status = 200;
  for (let start = 0; start < cap; start += SUBSCRIBER_EXPORT_PAGE) {
    const page = await fetchPage({
      start,
      end: start + Math.min(SUBSCRIBER_EXPORT_PAGE, cap - start),
    });
    if (!page.ok) return page;
    status = page.status;
    total = page.data.total;
    rows.push(...page.data.rows);
    if (page.data.rows.length === 0 || rows.length >= total) break;
  }
  return { ok: true, status, data: { rows, total, capped: total > rows.length } };
}
