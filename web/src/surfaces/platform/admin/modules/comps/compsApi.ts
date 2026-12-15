import { platformAuthRequest } from '@linearbits/shared/api/client';

/** A comp is never charged, so this is a length, not a cycle. */
export type CompDuration = 'week' | 'two_week' | 'month' | 'year';

export const COMP_DURATIONS: readonly { id: CompDuration; label: string; hint: string }[] = [
  { id: 'week', label: 'One week', hint: 'A taste — good for a reviewer or a trial run.' },
  {
    id: 'two_week',
    label: 'Two weeks',
    hint: 'An interview window — the first-50 complimentary offer.',
  },
  { id: 'month', label: 'One month', hint: 'Long enough to finish a track.' },
  { id: 'year', label: 'One year', hint: 'The full course of study.' },
];

export function compDurationPhrase(duration: CompDuration): string {
  switch (duration) {
    case 'week':
      return 'one week';
    case 'two_week':
      return 'two weeks';
    case 'month':
      return 'one month';
    case 'year':
      return 'one year';
  }
}

export function compDurationShort(duration: CompDuration): string {
  switch (duration) {
    case 'week':
      return '1 week';
    case 'two_week':
      return '2 weeks';
    case 'month':
      return '1 month';
    case 'year':
      return '1 year';
  }
}

/**
 * `pending` — invited, link not claimed yet. `active` — access is live.
 * `expired` — the granted period has passed. `lapsed` — the invitation was
 * never claimed and is now too old. `revoked` — withdrawn by an owner.
 */
export type CompStatus = 'pending' | 'active' | 'expired' | 'lapsed' | 'revoked';

/** Who created the gift: an owner in this console, or the referral programme. */
export type CompSource = 'admin' | 'referral';

export type CompRecord = {
  id: string;
  email: string;
  plan_id: string;
  duration: CompDuration;
  note?: string;
  status: CompStatus;
  created_at: string;
  expires_at: string;
  redeemed_at?: string;
  granted_until?: string;
  revoked_at?: string;
  granted_by?: string;
  /** Absent on an older server: read as `admin`. */
  source?: CompSource | string;
  /** The referring account, for a referral gift. Either spelling is accepted. */
  referrer_profile_id?: string;
  referrerProfileId?: string;
};

export function compSource(comp: Pick<CompRecord, 'source'>): CompSource {
  return comp.source === 'referral' ? 'referral' : 'admin';
}

export function compReferrerId(
  comp: Pick<CompRecord, 'referrer_profile_id' | 'referrerProfileId'>,
): string {
  return (comp.referrer_profile_id ?? comp.referrerProfileId ?? '').trim();
}

export type CompCreated = {
  ok: boolean;
  id: string;
  status: CompStatus;
  /** True when the address already had an account and access is live now. */
  applied: boolean;
  granted_until?: string;
  message: string;
  /** True when this key had already been applied: the first result, not a second gift. */
  replayed?: boolean;
};

/** One page of the ledger, newest first, plus counts over every gift. */
export type CompPage = {
  comps: CompRecord[];
  /** Every gift ever given, not just this page. */
  total: number;
  /** Active or still-claimable gifts across the whole ledger. */
  live: number;
};

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export type CompStatusFilter = CompStatus | 'all';

/**
 * Paged like the other console lists: `_start`/`_end`, at most 200 a page.
 * `q` matches the recipient address; `status` narrows to one derived state.
 * `total` then counts the filtered gifts, while `live` stays ledger-wide.
 */
export async function listComps(
  params: { start?: number; end?: number; q?: string; status?: CompStatusFilter } = {},
) {
  const qs = new URLSearchParams();
  if (typeof params.start === 'number' && Number.isFinite(params.start) && params.start >= 0) {
    qs.set('_start', String(Math.floor(params.start)));
  }
  if (typeof params.end === 'number' && Number.isFinite(params.end) && params.end >= 0) {
    qs.set('_end', String(Math.floor(params.end)));
  }
  const q = params.q?.trim();
  if (q) qs.set('q', q);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  const query = qs.toString();
  const res = await platformAuthRequest<CompPage>(
    query ? `/api/admin/comps?${query}` : '/api/admin/comps',
    { method: 'GET' },
  );
  if (!res.ok) return res;
  if (res.data && res.data.comps === null) res.data.comps = [];
  if (!Array.isArray(res.data?.comps) || !isCount(res.data.total) || !isCount(res.data.live)) {
    return { ok: false as const, status: res.status, error: 'Could not read the gifts list' };
  }
  return res;
}

const COMP_EXPORT_PAGE = 200;
export const COMP_EXPORT_CAP = 5000;

/** Every gift matching the filter, walked in server-sized pages and capped. */
export async function fetchCompExport(
  filter: { q?: string; status?: CompStatusFilter },
  cap = COMP_EXPORT_CAP,
) {
  const rows: CompRecord[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += COMP_EXPORT_PAGE) {
    const page = await listComps({
      ...filter,
      start,
      end: start + Math.min(COMP_EXPORT_PAGE, cap - start),
    });
    if (!page.ok) return page;
    total = page.data.total;
    rows.push(...page.data.comps);
    if (page.data.comps.length === 0 || rows.length >= total) break;
  }
  return {
    ok: true as const,
    status: 200,
    data: { rows, total, capped: total > rows.length },
  };
}

/**
 * The key names the operator's intent. Gifts stack by design, so without one a
 * retry after a lost response is a second gift: another period, another ledger
 * row and another email. With one, the server answers the retry with the first
 * result (`replayed`).
 */
export function createComp(
  input: {
    email: string;
    duration: CompDuration;
    plan_id?: string;
    note?: string;
  },
  idempotencyKey: string,
) {
  return platformAuthRequest<CompCreated>('/api/admin/comps', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function revokeComp(id: string) {
  return platformAuthRequest<{ ok: boolean; message: string; revoked_count: number }>(
    `/api/admin/comps/${encodeURIComponent(id)}/revoke`,
    {
      method: 'POST',
    },
  );
}

export type CompResent = {
  ok: boolean;
  id: string;
  status: CompStatus;
  expires_at?: string;
  message: string;
  /** True when this key had already resent the invitation: no second email. */
  replayed?: boolean;
};

/**
 * Mails a pending invitation again with a fresh link (the old one stops
 * working). The key makes a retried click one email, not two.
 */
export function resendComp(id: string, idempotencyKey: string) {
  return platformAuthRequest<CompResent>(`/api/admin/comps/${encodeURIComponent(id)}/resend`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}
