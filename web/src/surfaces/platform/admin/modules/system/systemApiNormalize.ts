import type {
  AlertRow,
  JobsSnapshot,
  MailRow,
  MailSummary,
  OutboxBacklog,
  SpendRow,
  SpendSummary,
  SpendTotal,
  WebhookRow,
} from './systemApiTypes';

// ---- normalisers -----------------------------------------------------------

export type Raw = Record<string, unknown>;

export function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function counts(value: unknown): Record<string, number> {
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

export function normalizeMailSummary(raw: unknown): MailSummary {
  const s = isRecord(raw) ? raw : {};
  return {
    statuses: counts(s.statuses),
    sendsByDay: list(s.sendsByDay, (d) => ({ day: str(d.day), count: num(d.count) })),
    lifecycle: counts(s.lifecycle),
    kinds: Array.isArray(s.kinds) ? s.kinds.filter((k): k is string => typeof k === 'string') : [],
  };
}

export function normalizeWebhookRow(raw: Raw): WebhookRow {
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

export function normalizeAlertRow(raw: Raw): AlertRow {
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

export function normalizeSpendRow(raw: Raw): SpendRow {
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

export function normalizeSpendSummary(raw: unknown): SpendSummary {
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

export function normalizeJobs(raw: unknown): JobsSnapshot | null {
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
