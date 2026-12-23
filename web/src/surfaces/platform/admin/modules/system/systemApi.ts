import { platformAuthRequest, type FetchResult } from '@linearbits/shared/api/client';
import {
  type Raw,
  counts,
  isRecord,
  normalizeAlertRow,
  normalizeJobs,
  normalizeMailRow,
  normalizeMailSummary,
  normalizePage,
  normalizeSpendRow,
  normalizeSpendSummary,
  normalizeWebhookRow,
  num,
} from './systemApiNormalize';
import {
  MAIL_STATUSES,
  SYSTEM_PAGE_SIZE,
  SYSTEM_TONE_CLASS,
  WEBHOOK_STATUSES,
  type AlertPage,
  type AlertRow,
  type JobsSnapshot,
  type MailPage,
  type MailRow,
  type MailStatus,
  type OutboxBacklog,
  type ReportRun,
  type SeedRow,
  type SpendPage,
  type SpendRow,
  type SpendTotal,
  type SystemListParams,
  type SystemPage,
  type SystemTone,
  type WebhookPage,
  type WebhookProvider,
  type WebhookRow,
} from './systemApiTypes';

export {
  MAIL_STATUSES,
  SYSTEM_PAGE_SIZE,
  SYSTEM_TONE_CLASS,
  WEBHOOK_STATUSES,
  type AlertPage,
  type AlertRow,
  type JobsSnapshot,
  type MailPage,
  type MailRow,
  type MailStatus,
  type OutboxBacklog,
  type ReportRun,
  type SeedRow,
  type SpendPage,
  type SpendRow,
  type SpendTotal,
  type SystemListParams,
  type SystemPage,
  type SystemTone,
  type WebhookPage,
  type WebhookProvider,
  type WebhookRow,
  normalizeMailRow,
  normalizePage,
};

const GOOD = new Set(['sent', 'processed', 'applied', 'delivered']);
const BAD = new Set(['failed', 'dead_lettered']);
const WARN = new Set(['pending', 'retrying', 'processing', 'queued', 'sending', 'partial']);

export function systemStatusTone(status: string): SystemTone {
  const s = status.trim().toLowerCase();
  if (GOOD.has(s)) return 'good';
  if (BAD.has(s)) return 'bad';
  if (WARN.has(s)) return 'warn';
  return 'neutral';
}

/**
 * An alert counts as acknowledged only when the acknowledgement is at least as
 * new as the last firing, exactly as the server's `unacknowledged` filter
 * decides it. Stamps compare as instants, not strings: the server writes
 * fractional seconds of varying width, so "…00.5Z" must read after "…00.42Z".
 * An unparsable stamp reads as not acknowledged.
 */
export function alertAcknowledged(
  row: Pick<AlertRow, 'acknowledged_at' | 'last_fired_at'>,
): boolean {
  if (!row.acknowledged_at) return false;
  const acknowledged = Date.parse(row.acknowledged_at);
  const fired = Date.parse(row.last_fired_at);
  return !Number.isNaN(acknowledged) && !Number.isNaN(fired) && acknowledged >= fired;
}

/** "3f2a…9c1d" for a profile UUID; short ids pass through. */
export function shortProfileId(id: string): string {
  const trimmed = id.trim();
  return trimmed.length > 12 ? `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}` : trimmed;
}

// ---- requests --------------------------------------------------------------

function pageQuery(params: SystemListParams, extra: Record<string, string> = {}): string {
  const qs = new URLSearchParams();
  const size = Math.min(200, Math.max(1, Math.floor(params.pageSize ?? SYSTEM_PAGE_SIZE)));
  const page =
    typeof params.page === 'number' && Number.isFinite(params.page) && params.page > 0
      ? Math.floor(params.page)
      : 0;
  qs.set('_start', String(page * size));
  qs.set('_end', String(page * size + size));
  for (const [key, value] of Object.entries({
    q: params.q,
    status: params.status,
    kind: params.kind,
    ...extra,
  })) {
    const v = value?.trim();
    if (v) qs.set(key, v);
  }
  return qs.toString();
}

function malformed<T>(status: number, what: string): FetchResult<T> {
  return { ok: false, status, error: `Could not read the ${what}` };
}

async function getJson(path: string): Promise<FetchResult<unknown>> {
  return platformAuthRequest<unknown>(path, { method: 'GET' });
}

export async function fetchSystemMail(
  params: SystemListParams = {},
): Promise<FetchResult<MailPage>> {
  const res = await getJson(`/api/admin/system/mail?${pageQuery(params)}`);
  if (!res.ok) return res;
  const page = normalizePage(res.data, normalizeMailRow);
  if (!page) return malformed(res.status, 'mail outbox');
  const summary = normalizeMailSummary((res.data as Raw).summary);
  return { ok: true, status: res.status, data: { ...page, summary } };
}

export async function fetchSystemWebhooks(
  params: SystemListParams & { provider?: WebhookProvider } = {},
): Promise<FetchResult<WebhookPage>> {
  const provider: WebhookProvider = params.provider === 'resend' ? 'resend' : 'stripe';
  const res = await getJson(`/api/admin/system/webhooks?${pageQuery(params, { provider })}`);
  if (!res.ok) return res;
  const page = normalizePage(res.data, normalizeWebhookRow);
  if (!page) return malformed(res.status, 'webhook events');
  const data = res.data as Raw;
  return {
    ok: true,
    status: res.status,
    data: { ...page, provider, summary: counts(data.summary) },
  };
}

export async function fetchSystemAlerts(
  params: SystemListParams & { unacknowledged?: boolean } = {},
): Promise<FetchResult<AlertPage>> {
  const res = await getJson(
    `/api/admin/system/alerts?${pageQuery(
      { ...params, status: '' },
      params.unacknowledged ? { unacknowledged: '1' } : {},
    )}`,
  );
  if (!res.ok) return res;
  const page = normalizePage(res.data, normalizeAlertRow);
  if (!page) return malformed(res.status, 'ops alerts');
  const acknowledgements = (res.data as Raw).acknowledgements !== false;
  return { ok: true, status: res.status, data: { ...page, acknowledgements } };
}

/**
 * Marks one alert key as seen. Owner-only, like every System route. The
 * server answers `{row}`, the stored row, so a caller merges its
 * acknowledgement stamps.
 */
export async function acknowledgeSystemAlert(key: string): Promise<FetchResult<AlertRow>> {
  const res = await platformAuthRequest<unknown>(
    `/api/admin/system/alerts/${encodeURIComponent(key)}/acknowledge`,
    { method: 'POST' },
  );
  if (!res.ok) return res;
  const row = normalizeAlertRow(isRecord(res.data) && isRecord(res.data.row) ? res.data.row : {});
  return {
    ok: true,
    status: res.status,
    data: {
      ...row,
      key: row.key || key,
      acknowledged_at: row.acknowledged_at ?? new Date().toISOString(),
    },
  };
}

/**
 * Dismisses one failed Stripe webhook so the backlog alert stops paging for
 * it. Owner-only. The row stays listed; the event failing again clears the
 * dismissal on the server.
 */
export async function dismissSystemWebhook(eventId: string): Promise<FetchResult<WebhookRow>> {
  const res = await platformAuthRequest<unknown>(
    `/api/admin/system/webhooks/${encodeURIComponent(eventId)}/dismiss`,
    { method: 'POST' },
  );
  if (!res.ok) return res;
  const raw = isRecord(res.data) ? res.data : {};
  const row = normalizeWebhookRow(isRecord(raw.row) ? raw.row : raw);
  return {
    ok: true,
    status: res.status,
    data: {
      ...row,
      event_id: row.event_id || eventId,
      dismissed_at: row.dismissed_at ?? new Date().toISOString(),
    },
  };
}

/** Most rows one System export walks; the routes cap a page at 200. */
export const SYSTEM_EXPORT_CAP = 5000;
const SYSTEM_EXPORT_PAGE = 200;

/**
 * Walks a paged System list for a CSV: server-sized pages, stopped at `cap`.
 * `capped` says the file is not the whole filtered set.
 */
export async function collectSystemRows<Row>(
  fetchPage: (paging: { page: number; pageSize: number }) => Promise<FetchResult<SystemPage<Row>>>,
  cap = SYSTEM_EXPORT_CAP,
): Promise<FetchResult<{ rows: Row[]; total: number; capped: boolean }>> {
  const rows: Row[] = [];
  let total = 0;
  let status = 200;
  for (let page = 0; page * SYSTEM_EXPORT_PAGE < cap; page += 1) {
    const res = await fetchPage({ page, pageSize: SYSTEM_EXPORT_PAGE });
    if (!res.ok) return res;
    status = res.status;
    total = res.data.total;
    rows.push(...res.data.rows);
    if (res.data.rows.length < SYSTEM_EXPORT_PAGE || rows.length >= total) break;
  }
  const kept = rows.slice(0, cap);
  return { ok: true, status, data: { rows: kept, total, capped: total > kept.length } };
}

export const SPEND_WINDOWS = [7, 30, 90] as const;

export async function fetchSystemAISpend(days = 30): Promise<FetchResult<SpendPage>> {
  const window = Number.isFinite(days) && days > 0 ? Math.min(90, Math.floor(days)) : 30;
  const res = await getJson(`/api/admin/system/ai-spend?days=${window}`);
  if (!res.ok) return res;
  const page = normalizePage(res.data, normalizeSpendRow);
  if (!page) return malformed(res.status, 'AI spend');
  const data = res.data as Raw;
  return {
    ok: true,
    status: res.status,
    data: { ...page, days: num(data.days) || window, summary: normalizeSpendSummary(data.summary) },
  };
}

export async function fetchSystemJobs(): Promise<FetchResult<JobsSnapshot>> {
  const res = await getJson('/api/admin/system/jobs');
  if (!res.ok) return res;
  const jobs = normalizeJobs(res.data);
  if (!jobs) return malformed(res.status, 'background job state');
  return { ok: true, status: res.status, data: jobs };
}

/** "$1.23" from fractional cents; sub-cent spend shows four places. */
export function formatSpendCents(cents: number): string {
  const dollars = cents / 100;
  if (dollars !== 0 && Math.abs(dollars) < 0.01) return `$${dollars.toFixed(4)}`;
  return `$${dollars.toFixed(2)}`;
}

/** Whole-unit age ("3m", "5h", "2d") between an ISO time and now. */
export function ageLabel(iso: string | null, now = Date.now()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const seconds = Math.max(0, Math.round((now - t) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}
