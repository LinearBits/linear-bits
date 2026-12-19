import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';

/**
 * Read side of the crash-beacon table (POST /api/client-errors → Postgres).
 * Groups are keyed by the server-computed fingerprint; the detail call returns
 * the raw recent reports behind one fingerprint. Retention is short (7 days by
 * default), so "window" tops out at 7d.
 */
export type ClientErrorWindow = '1h' | '6h' | '24h' | '7d';

/** Triage state of one fingerprint. `all` is only a filter value. */
export type ClientErrorStatus = 'open' | 'resolved' | 'muted';
export type ClientErrorStatusFilter = ClientErrorStatus | 'all';
const CLIENT_ERROR_STATUSES: readonly ClientErrorStatus[] = ['open', 'resolved', 'muted'];

function isClientErrorStatus(value: unknown): value is ClientErrorStatus {
  return typeof value === 'string' && (CLIENT_ERROR_STATUSES as readonly string[]).includes(value);
}
export interface ClientErrorGroup {
  fingerprint: string;
  count: number;
  affectedUsers: number;
  firstSeen: string;
  lastSeen: string;
  name: string;
  message: string;
  where: string;
  app: string;
  release: string;
  /** Absent on an older server: read as `open`. */
  status?: ClientErrorStatus;
  note?: string;
}

export interface ClientErrorReport {
  id: string;
  profileId: string | null;
  name: string;
  message: string;
  stack: string;
  symbolicatedStack?: string;
  where: string;
  url: string;
  release: string;
  app: string;
  tags: Record<string, string>;
  extra: Record<string, string>;
  userAgent: string;
  occurredAt: string | null;
  receivedAt: string;
}

export type ClientErrorsResult =
  | { ok: true; rows: ClientErrorGroup[]; total: number }
  | { ok: false; error: string };

export async function fetchClientErrors(
  window: ClientErrorWindow,
  limit = 30,
  offset = 0,
  status: ClientErrorStatusFilter = 'open',
  filters?: { q: string; source: 'all' | 'browser' | 'backend' },
): Promise<ClientErrorsResult> {
  const extra = filters ? `&q=${encodeURIComponent(filters.q)}&source=${filters.source}` : '';
  const res = await platformFetchStatus<{ rows: ClientErrorGroup[]; total: number }>(
    `/api/admin/client-errors?window=${window}&_start=${offset}&_end=${offset + limit}&status=${status}${extra}`,
  );
  if (!res.ok) return { ok: false, error: res.error };
  if (
    !Array.isArray(res.data?.rows) ||
    !Number.isSafeInteger(res.data.total) ||
    res.data.total < 0
  ) {
    return { ok: false, error: 'Client error list response is invalid.' };
  }
  return { ok: true, rows: res.data.rows, total: res.data.total };
}

export type ClientErrorDetailResult =
  | { ok: true; rows: ClientErrorReport[] }
  | { ok: false; error: string };

export async function fetchClientErrorDetail(
  fingerprint: string,
  window: ClientErrorWindow,
  limit = 10,
): Promise<ClientErrorDetailResult> {
  const res = await platformFetchStatus<{ rows: ClientErrorReport[] }>(
    `/api/admin/client-errors/${encodeURIComponent(fingerprint)}?window=${window}&_start=0&_end=${limit}`,
  );
  if (!res.ok) return { ok: false, error: res.error };
  if (!Array.isArray(res.data?.rows)) {
    return { ok: false, error: 'Client error detail response is invalid.' };
  }
  return { ok: true, rows: res.data.rows };
}

export type ClientErrorTriage = { status: ClientErrorStatus; note?: string };
export type ClientErrorTriageResult =
  | { ok: true; status: ClientErrorStatus; note: string }
  | { ok: false; error: string };

/** Resolve, mute or reopen one fingerprint, with an optional operator note. */
export async function triageClientError(
  fingerprint: string,
  triage: ClientErrorTriage,
): Promise<ClientErrorTriageResult> {
  const note = triage.note?.trim() ?? '';
  // The route answers `{triage: {fingerprint, status, note, updatedBy, updatedAt}}`.
  const res = await platformAuthRequest<{ triage?: { status?: string; note?: string } }>(
    `/api/admin/client-errors/${encodeURIComponent(fingerprint)}/triage`,
    {
      method: 'POST',
      body: JSON.stringify({ status: triage.status, ...(note ? { note } : {}) }),
    },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    status: isClientErrorStatus(res.data?.triage?.status) ? res.data.triage.status : triage.status,
    note: typeof res.data?.triage?.note === 'string' ? res.data.triage.note : note,
  };
}
