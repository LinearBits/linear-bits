import { platformFetchStatus } from '@linearbits/shared/api/client';
import type { AuditRow } from '@admin/modules/dashboard/metricsApi';

type FlagHistoryPage = { rows: AuditRow[]; total: number };
export type FlagHistoryResult = { ok: true; data: FlagHistoryPage } | { ok: false; error: string };

/**
 * Flag changes, read from the audit log.
 *
 * No dedicated endpoint: `PATCH /api/admin/feature-flags` already writes a
 * transactional `admin_audit_log` row with `resource: 'feature_flags'`, and the
 * audit list already filters on `resource`. The list projection omits
 * `before`/`after` (they are heavy JSON columns) — a row's diff is fetched on
 * demand through the generic resource endpoint instead.
 */
export async function fetchFlagHistory(start = 0, limit = 25): Promise<FlagHistoryResult> {
  const res = await platformFetchStatus<{ rows: AuditRow[]; total: number }>(
    `/api/admin/audit?resource=feature_flags&_start=${start}&_end=${start + limit}`,
  );
  if (!res.ok) return { ok: false, error: res.error };
  if (
    !Array.isArray(res.data?.rows) ||
    !Number.isSafeInteger(res.data.total) ||
    res.data.total < 0
  ) {
    return { ok: false, error: 'Feature flag history response is invalid.' };
  }
  return { ok: true, data: res.data };
}

/**
 * `record_id` is the comma-joined sorted key list of the batch, so neither an
 * equality test nor a substring test is correct — `memory_rooms` would match a
 * row that only touched `memory_rooms_beta`.
 */
export function auditRowTouchesFlag(row: AuditRow, key: string): boolean {
  return (row.record_id ?? '')
    .split(',')
    .map((part) => part.trim())
    .includes(key);
}

/** One flag as the audit row's `before` recorded it (a `featureflags.State`). */
export type FlagAuditState = { key: string; enabled: boolean; overridden: boolean };

type FlagHistoryEntry = { id: number; before: FlagAuditState[] };
export type FlagHistoryEntryResult =
  | { ok: true; data: FlagHistoryEntry }
  /** `transient`: a network or server failure another read may get past. */
  | { ok: false; error: string; transient: boolean };

/**
 * One change's `before` snapshot, which the list projection leaves out. The
 * audit detail route is gated per resource, so a Flags view grant reads it.
 */
export async function fetchFlagHistoryEntry(id: number): Promise<FlagHistoryEntryResult> {
  const res = await platformFetchStatus<{ id: number; resource: string; before?: unknown }>(
    `/api/admin/audit/${id}`,
  );
  if (!res.ok) {
    const transient =
      res.status === 0 || res.status === 408 || res.status === 429 || res.status >= 500;
    return { ok: false, error: res.error, transient };
  }
  if (res.data?.id !== id || res.data.resource !== 'feature_flags') {
    return { ok: false, error: 'Feature flag history entry is invalid.', transient: false };
  }
  const raw = Array.isArray(res.data.before) ? (res.data.before as unknown[]) : [];
  const before: FlagAuditState[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const { key, enabled, overridden } = item as Record<string, unknown>;
    if (typeof key !== 'string' || typeof enabled !== 'boolean') continue;
    before.push({ key, enabled, overridden: overridden === true });
  }
  return { ok: true, data: { id, before } };
}
