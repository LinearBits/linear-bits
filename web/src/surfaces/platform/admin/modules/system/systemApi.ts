import { platformAuthRequest, type FetchResult } from '@linearbits/shared/api/client';

/**
 * Owner-only, read-only views over what the platform's background machinery
 * records: the mail outbox, webhook receipts, worker state, operator alerts
 * and AI spend. Every list answers `{rows,total,available}`; `available:false`
 * means the table does not exist in this database, which is a calm empty
 * state, not an error.
 */

export const SYSTEM_PAGE_SIZE = 50;

export type SystemTone = 'good' | 'bad' | 'warn' | 'neutral';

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

export const SYSTEM_TONE_CLASS: Record<SystemTone, string> = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  neutral: '',
};

export type MailStatus = 'pending' | 'retrying' | 'sent' | 'failed' | 'suppressed';
export const MAIL_STATUSES: readonly MailStatus[] = [
  'pending',
  'retrying',
  'sent',
  'failed',
  'suppressed',
];

export type MailRow = {
  id: number;
  event: string;
  workspace: string;
  cadence: string;
  to: string;
  subject: string;
  status: string;
  attempts: number;
  last_error: string;
  created_at: string;
  scheduled_for: string | null;
  next_attempt_at: string | null;
  delivered_at: string | null;
  dead_lettered_at: string | null;
  suppressed_at: string | null;
};

type MailSummary = {
  statuses: Record<string, number>;
  sendsByDay: { day: string; count: number }[];
  lifecycle: Record<string, number>;
  kinds: string[];
};

export type WebhookProvider = 'stripe' | 'resend';
export const WEBHOOK_STATUSES: Record<WebhookProvider, readonly string[]> = {
  stripe: ['processed', 'processing', 'failed'],
  resend: ['processed'],
};

export type WebhookRow = {
  event_id: string;
  provider: string;
  event_type: string;
  status: string;
  error: string;
  processed_at: string | null;
  /**
   * When an owner dismissed this failed Stripe event so it stops paging, and
   * who (their email). Null and '' until someone does, and again once the
   * event fails anew.
   */
  dismissed_at: string | null;
  dismissed_by: string;
};

export type AlertRow = {
  key: string;
  last_fired_at: string;
  last_message: string;
  fire_count: number;
  updated_at: string;
  /**
   * When an owner last acknowledged the alert. The stamp is never cleared, so
   * an alert that fired again after it reads as open: see `alertAcknowledged`.
   */
  acknowledged_at: string | null;
  /** The acknowledging profile's id (a UUID), not an email. */
  acknowledged_by: string;
};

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

export type SpendRow = {
  day: string;
  source: string;
  model: string;
  kind: string;
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_cents: number;
};

export type SpendTotal = {
  key: string;
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_cents: number;
};

type SpendSummary = {
  total: SpendTotal;
  by_source: SpendTotal[];
  by_model: SpendTotal[];
  by_day: SpendTotal[];
};

export type SystemPage<Row, Extra = object> = {
  rows: Row[];
  total: number;
  available: boolean;
} & Extra;

export type MailPage = SystemPage<MailRow, { summary: MailSummary }>;
export type WebhookPage = SystemPage<
  WebhookRow,
  { provider: WebhookProvider; summary: Record<string, number> }
>;
/**
 * `acknowledgements` is false before migration 308: the route still lists
 * alerts but cannot record who saw them, so the console hides the column.
 */
export type AlertPage = SystemPage<AlertRow, { acknowledgements: boolean }>;
export type SpendPage = SystemPage<SpendRow, { days: number; summary: SpendSummary }>;

export type OutboxBacklog = {
  available: boolean;
  pending: number;
  retrying: number;
  dead_lettered_7d: number;
  delivered_24h: number;
  oldest_pending_at: string | null;
  last_error: string;
};

export type ReportRun = {
  id: number;
  kind: string;
  scheduled_date: string | null;
  status: string;
  recipient_count: number;
  delivered_count: number;
  last_error: string;
  created_at: string;
  completed_at: string | null;
};

export type SeedRow = {
  name: string;
  status: string;
  row_count: number;
  checksum_current: boolean;
  last_run_at: string | null;
};

export type JobsSnapshot = {
  generatedAt: string;
  migrations: {
    available: boolean;
    appliedVersion: string;
    latestVersion: string;
    appliedCount: number;
    totalCount: number;
    pendingCount: number;
    driftedCount: number;
    upToDate: boolean;
  };
  seeds: SeedRow[];
  problemStats: { available: boolean; watermark: string | null; refreshed_at: string | null };
  platformReports: { available: boolean; runs: ReportRun[]; deliveries: Record<string, number> };
  mailOutbox: OutboxBacklog;
  calendlyOutbox: OutboxBacklog;
};

// ---- normalisers -----------------------------------------------------------

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function counts(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(value)) return out;
  for (const [key, n] of Object.entries(value)) {
    if (typeof n === 'number' && Number.isFinite(n)) out[key] = n;
  }
  return out;
}

function list<T>(value: unknown, map: (raw: Raw) => T): T[] {
  return Array.isArray(value) ? value.filter(isRecord).map(map) : [];
}

export function normalizeMailRow(raw: Raw): MailRow {
  return {
    id: num(raw.id),
    event: str(raw.event),
    workspace: str(raw.workspace),
    cadence: str(raw.cadence),
    to: str(raw.to),
    subject: str(raw.subject),
    status: str(raw.status) || 'pending',
    attempts: num(raw.attempts),
    last_error: str(raw.last_error),
    created_at: str(raw.created_at),
    scheduled_for: strOrNull(raw.scheduled_for),
    next_attempt_at: strOrNull(raw.next_attempt_at),
    delivered_at: strOrNull(raw.delivered_at),
    dead_lettered_at: strOrNull(raw.dead_lettered_at),
    suppressed_at: strOrNull(raw.suppressed_at),
  };
}

function normalizeMailSummary(raw: unknown): MailSummary {
  const s = isRecord(raw) ? raw : {};
  return {
    statuses: counts(s.statuses),
    sendsByDay: list(s.sendsByDay, (d) => ({ day: str(d.day), count: num(d.count) })),
    lifecycle: counts(s.lifecycle),
    kinds: Array.isArray(s.kinds) ? s.kinds.filter((k): k is string => typeof k === 'string') : [],
  };
}

function normalizeWebhookRow(raw: Raw): WebhookRow {
  return {
    event_id: str(raw.event_id),
    provider: str(raw.provider),
    event_type: str(raw.event_type),
    status: str(raw.status) || 'processed',
    error: str(raw.error),
    processed_at: strOrNull(raw.processed_at),
    dismissed_at: strOrNull(raw.dismissed_at),
    dismissed_by: str(raw.dismissed_by),
  };
}

function normalizeAlertRow(raw: Raw): AlertRow {
  return {
    key: str(raw.key),
    last_fired_at: str(raw.last_fired_at),
    last_message: str(raw.last_message),
    fire_count: num(raw.fire_count),
    updated_at: str(raw.updated_at),
    // Both spellings: the route is being extended and the console must not
    // read a freshly acknowledged alert as open because of a key style.
    acknowledged_at: strOrNull(raw.acknowledged_at ?? raw.acknowledgedAt),
    acknowledged_by: str(raw.acknowledged_by ?? raw.acknowledgedBy),
  };
}

function normalizeSpendTotal(raw: Raw): SpendTotal {
  return {
    key: str(raw.key),
    calls: num(raw.calls),
    prompt_tokens: num(raw.prompt_tokens),
    completion_tokens: num(raw.completion_tokens),
    cost_cents: num(raw.cost_cents),
  };
}

function normalizeSpendRow(raw: Raw): SpendRow {
  return {
    day: str(raw.day),
    source: str(raw.source),
    model: str(raw.model),
    kind: str(raw.kind),
    calls: num(raw.calls),
    prompt_tokens: num(raw.prompt_tokens),
    completion_tokens: num(raw.completion_tokens),
    cost_cents: num(raw.cost_cents),
  };
}

function normalizeSpendSummary(raw: unknown): SpendSummary {
  const s = isRecord(raw) ? raw : {};
  return {
    total: normalizeSpendTotal(isRecord(s.total) ? s.total : {}),
    by_source: list(s.by_source, normalizeSpendTotal),
    by_model: list(s.by_model, normalizeSpendTotal),
    by_day: list(s.by_day, normalizeSpendTotal),
  };
}

function normalizeBacklog(raw: unknown): OutboxBacklog {
  const b = isRecord(raw) ? raw : {};
  return {
    available: b.available === true,
    pending: num(b.pending),
    retrying: num(b.retrying),
    dead_lettered_7d: num(b.dead_lettered_7d),
    delivered_24h: num(b.delivered_24h),
    oldest_pending_at: strOrNull(b.oldest_pending_at),
    last_error: str(b.last_error),
  };
}

function normalizeJobs(raw: unknown): JobsSnapshot | null {
  if (!isRecord(raw) || !isRecord(raw.migrations)) return null;
  const m = raw.migrations;
  const ps = isRecord(raw.problemStats) ? raw.problemStats : {};
  const pr = isRecord(raw.platformReports) ? raw.platformReports : {};
  return {
    generatedAt: str(raw.generatedAt),
    migrations: {
      available: m.available === true,
      appliedVersion: str(m.appliedVersion),
      latestVersion: str(m.latestVersion),
      appliedCount: num(m.appliedCount),
      totalCount: num(m.totalCount),
      pendingCount: num(m.pendingCount),
      driftedCount: num(m.driftedCount),
      upToDate: m.upToDate === true,
    },
    seeds: list(raw.seeds, (s) => ({
      name: str(s.name),
      status: str(s.status),
      row_count: num(s.row_count),
      checksum_current: s.checksum_current === true,
      last_run_at: strOrNull(s.last_run_at),
    })),
    problemStats: {
      available: ps.available === true,
      watermark: strOrNull(ps.watermark),
      refreshed_at: strOrNull(ps.refreshed_at),
    },
    platformReports: {
      available: pr.available === true,
      runs: list(pr.runs, (r) => ({
        id: num(r.id),
        kind: str(r.kind),
        scheduled_date: strOrNull(r.scheduled_date),
        status: str(r.status),
        recipient_count: num(r.recipient_count),
        delivered_count: num(r.delivered_count),
        last_error: str(r.last_error),
        created_at: str(r.created_at),
        completed_at: strOrNull(r.completed_at),
      })),
      deliveries: counts(pr.deliveries),
    },
    mailOutbox: normalizeBacklog(raw.mailOutbox),
    calendlyOutbox: normalizeBacklog(raw.calendlyOutbox),
  };
}

/**
 * The shared page shape. A body without a `rows` array or a numeric `total`
 * is malformed; a Go `null` slice inside an otherwise good body is `[]`.
 */
export function normalizePage<Row>(
  raw: unknown,
  mapRow: (raw: Raw) => Row,
): { rows: Row[]; total: number; available: boolean } | null {
  if (!isRecord(raw)) return null;
  if (raw.rows !== null && !Array.isArray(raw.rows)) return null;
  if (typeof raw.total !== 'number' || !Number.isFinite(raw.total) || raw.total < 0) return null;
  return {
    rows: list(raw.rows, mapRow),
    total: raw.total,
    available: raw.available !== false,
  };
}

// ---- requests --------------------------------------------------------------

export type SystemListParams = {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: string;
  kind?: string;
};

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
