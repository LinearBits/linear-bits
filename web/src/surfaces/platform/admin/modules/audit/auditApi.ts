import { platformFetchStatus } from '@linearbits/shared/api/client';
import type { AuditRow } from '@admin/modules/dashboard/metricsApi';

export type AuditListRow = AuditRow & {
  actor_profile_id?: string | null;
  source_domain?: string | null;
  tenant_id?: string | null;
};

export type AuditEntry = AuditListRow & {
  user_agent: string | null;
  before: unknown;
  after: unknown;
};

type AuditFacet = { value: string; count: number };
export type AuditFacets = {
  actions: AuditFacet[];
  resources: AuditFacet[];
  sources?: AuditFacet[];
};

/** The audit browser's filter, exactly as it lives in the URL (all strings). */
export type AuditFilters = {
  q: string;
  source: string;
  action: string;
  resource: string;
  actorEmail: string;
  since: string;
  until: string;
  recordId: string;
};

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  q: '',
  source: '',
  action: '',
  resource: '',
  actorEmail: '',
  since: '',
  until: '',
  recordId: '',
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const SERVER_PARAM: Record<keyof AuditFilters, string> = {
  q: 'q',
  source: 'source',
  action: 'action',
  resource: 'resource',
  actorEmail: 'actor_email',
  since: 'since',
  until: 'until',
  recordId: 'record_id',
};

/**
 * The instant a `YYYY-MM-DD` day starts in the viewer's timezone, `offsetDays`
 * later. The server reads a bare date as a UTC day, which shifted the range by
 * the operator's offset against the local times every row is shown in.
 */
function localDayStart(day: string, offsetDays = 0): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [year, month, date] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  // `Date` rolls an impossible day (Feb 31) into the next month; pass those
  // through untouched so the server's "invalid since" still reports them.
  const day0 = new Date(year, month, date);
  if (day0.getFullYear() !== year || day0.getMonth() !== month || day0.getDate() !== date) {
    return null;
  }
  const start = new Date(year, month, date + offsetDays);
  return Number.isNaN(start.getTime()) ? null : start.toISOString();
}

/** `GET /api/admin/audit` query for a filter and an offset window. */
export function auditListQuery(filters: AuditFilters, start: number, limit: number): string {
  const qs = new URLSearchParams();
  for (const key of Object.keys(SERVER_PARAM) as (keyof AuditFilters)[]) {
    let value = filters[key].trim();
    // `until` is inclusive in the picker and exclusive on the server.
    if (key === 'since') value = localDayStart(value) ?? value;
    if (key === 'until') value = localDayStart(value, 1) ?? value;
    if (value) qs.set(SERVER_PARAM[key], value);
  }
  qs.set('_start', String(start));
  qs.set('_end', String(start + limit));
  return qs.toString();
}

function validPage(data: unknown): data is { rows: AuditListRow[]; total: number } {
  const page = data as { rows?: unknown; total?: unknown } | null;
  return (
    Array.isArray(page?.rows) &&
    typeof page.total === 'number' &&
    Number.isSafeInteger(page.total) &&
    page.total >= 0
  );
}

export async function fetchAuditPage(
  filters: AuditFilters,
  start: number,
  limit: number,
): Promise<Result<{ rows: AuditListRow[]; total: number }>> {
  const res = await platformFetchStatus<{ rows: AuditListRow[] | null; total: number }>(
    `/api/admin/audit?${auditListQuery(filters, start, limit)}`,
  );
  if (!res.ok) return { ok: false, error: res.error };
  const data = { ...res.data, rows: res.data?.rows ?? [] };
  if (!validPage(data)) return { ok: false, error: 'Audit log response is invalid.' };
  return { ok: true, data };
}

export async function fetchAuditEntry(id: string | number): Promise<Result<AuditEntry>> {
  const res = await platformFetchStatus<AuditEntry>(
    `/api/admin/audit/${encodeURIComponent(String(id))}`,
  );
  if (!res.ok) {
    return { ok: false, error: res.status === 404 ? 'Audit entry not found.' : res.error };
  }
  if (typeof res.data?.id !== 'number' || typeof res.data.action !== 'string') {
    return { ok: false, error: 'Audit entry response is invalid.' };
  }
  return {
    ok: true,
    data: { ...res.data, before: res.data.before ?? null, after: res.data.after ?? null },
  };
}

export async function fetchAuditFacets(): Promise<Result<AuditFacets>> {
  const res = await platformFetchStatus<{
    actions: AuditFacet[] | null;
    resources: AuditFacet[] | null;
    sources?: AuditFacet[] | null;
  }>('/api/admin/audit/facets');
  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    data: {
      actions: res.data?.actions ?? [],
      resources: res.data?.resources ?? [],
      sources: res.data?.sources ?? [],
    },
  };
}

const AUDIT_EXPORT_PAGE = 200;
export const AUDIT_EXPORT_CAP = 5000;

/**
 * Every row of the current filter for a CSV, walked in server-sized pages and
 * stopped at {@link AUDIT_EXPORT_CAP}; `capped` says the file is not the whole set.
 */
export async function fetchAuditExport(
  filters: AuditFilters,
  cap = AUDIT_EXPORT_CAP,
): Promise<Result<{ rows: AuditListRow[]; total: number; capped: boolean }>> {
  const rows: AuditListRow[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += AUDIT_EXPORT_PAGE) {
    const page = await fetchAuditPage(filters, start, Math.min(AUDIT_EXPORT_PAGE, cap - start));
    if (!page.ok) return page;
    total = page.data.total;
    rows.push(...page.data.rows);
    if (page.data.rows.length === 0 || rows.length >= total) break;
  }
  return { ok: true, data: { rows, total, capped: total > rows.length } };
}
