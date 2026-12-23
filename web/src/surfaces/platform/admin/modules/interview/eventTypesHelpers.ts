import type { CsvColumn } from '@admin/lib/csv';
import {
  listAdminEventTypes,
  type AdminEventType,
  type AdminEventTypeInput,
  type AdminEventTypePatch,
} from './schedulingApi';

export const EVENT_PAGE_SIZE = 50;
/**
 * The scheduling list route caps a page at 100 (`adminPageLimit`): asking for
 * 200 came back with 100, read as a short last page, and ended the walk there.
 */
const EXPORT_PAGE = 100;
export const EVENT_TYPE_EXPORT_CAP = 5000;

export const EVENT_TYPE_CSV_COLUMNS: readonly CsvColumn<AdminEventType>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'title', value: (row) => row.title },
  { header: 'kind', value: (row) => row.kind },
  { header: 'status', value: (row) => row.status },
  { header: 'owner_profile_id', value: (row) => row.ownerProfileId },
  { header: 'owner_name', value: (row) => row.ownerName },
  { header: 'owner_email', value: (row) => row.ownerEmail },
  { header: 'duration_minutes', value: (row) => row.durationMinutes },
  { header: 'buffer_before_min', value: (row) => row.bufferBeforeMin },
  { header: 'buffer_after_min', value: (row) => row.bufferAfterMin },
  { header: 'min_notice_min', value: (row) => row.minNoticeMin },
  { header: 'max_advance_days', value: (row) => row.maxAdvanceDays },
  { header: 'timezone', value: (row) => row.timezone },
  { header: 'location', value: (row) => row.location },
  { header: 'link_enabled', value: (row) => row.linkEnabled },
  { header: 'created_at', value: (row) => row.createdAt },
  { header: 'updated_at', value: (row) => row.updatedAt },
];

/** Every event type matching the filter, in server-sized pages, stopped at the cap. */
export async function collectEventTypesForExport(
  filter: { query?: string; status?: 'active' | 'archived' },
  cap = EVENT_TYPE_EXPORT_CAP,
  list: typeof listAdminEventTypes = listAdminEventTypes,
): Promise<{ rows: AdminEventType[]; total: number; capped: boolean }> {
  const rows: AdminEventType[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += EXPORT_PAGE) {
    const end = Math.min(start + EXPORT_PAGE, cap);
    const page = await list({ ...filter, start, end });
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < end - start || rows.length >= total) break;
  }
  const kept = rows.slice(0, cap);
  return { rows: kept, total, capped: total > kept.length };
}

export const EMPTY_EVENT: AdminEventTypeInput = {
  ownerProfileId: '',
  reason: '',
  title: 'Interview',
  description: '',
  durationMinutes: 30,
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  minNoticeMin: 240,
  maxAdvanceDays: 60,
  timezone: 'UTC',
  location: '',
  color: '',
  kind: 'interview',
  linkEnabled: true,
  status: 'active',
};

/** The editable columns, in the order a PATCH lists them. */
const PATCHABLE_KEYS = [
  'title',
  'description',
  'durationMinutes',
  'bufferBeforeMin',
  'bufferAfterMin',
  'minNoticeMin',
  'maxAdvanceDays',
  'timezone',
  'location',
  'color',
  'kind',
  'linkEnabled',
  'status',
] as const satisfies readonly (keyof AdminEventTypeInput)[];

export function eventDraft(row: AdminEventType): AdminEventTypeInput {
  return {
    ownerProfileId: row.ownerProfileId,
    reason: '',
    title: row.title,
    description: row.description,
    durationMinutes: row.durationMinutes,
    bufferBeforeMin: row.bufferBeforeMin,
    bufferAfterMin: row.bufferAfterMin,
    minNoticeMin: row.minNoticeMin,
    maxAdvanceDays: row.maxAdvanceDays,
    timezone: row.timezone,
    location: row.location,
    color: row.color,
    kind: row.kind,
    linkEnabled: row.linkEnabled,
    status: row.status,
  };
}

/**
 * Only the fields the operator changed. Sending the whole form made every save
 * an "escalation" to the server's freeze gate, so archiving a link during an
 * Interview freeze 503'd, and it rewrote columns another operator had changed
 * since this form loaded.
 */
export function eventTypePatch(
  draft: AdminEventTypeInput,
  baseline: AdminEventTypeInput,
): AdminEventTypePatch {
  const patch: Record<string, unknown> = { reason: draft.reason.trim() };
  for (const key of PATCHABLE_KEYS) {
    if (draft[key] !== baseline[key]) patch[key] = draft[key];
  }
  return patch as AdminEventTypePatch;
}

export type NumberKey =
  'durationMinutes' | 'bufferBeforeMin' | 'bufferAfterMin' | 'minNoticeMin' | 'maxAdvanceDays';

/** The server's clamps (calendly api.go), which it applies without saying so. */
export const NUMBER_BOUNDS: Record<NumberKey, { min: number; max: number }> = {
  durationMinutes: { min: 5, max: 1440 },
  bufferBeforeMin: { min: 0, max: 1440 },
  bufferAfterMin: { min: 0, max: 1440 },
  minNoticeMin: { min: 0, max: 100000 },
  maxAdvanceDays: { min: 1, max: 365 },
};
export const NUMBER_KEYS = Object.keys(NUMBER_BOUNDS) as NumberKey[];

export function numberError(value: number, key: NumberKey): string {
  const { min, max } = NUMBER_BOUNDS[key];
  if (!Number.isFinite(value)) return 'Required.';
  if (!Number.isInteger(value)) return 'Use a whole number.';
  if (value < min || value > max) return `Use ${min} to ${max.toLocaleString()}.`;
  return '';
}

export const TIMEZONE_LIST_ID = 'scheduling-timezones';

/**
 * The zone's canonical spelling when the input differs from it only by case.
 * Intl matches "america/chicago" case-insensitively, but the server's
 * `time.LoadLocation` does not on Linux, and stores a miss as UTC.
 */
export function canonicalTimezoneCase(timezone: string): string {
  try {
    const canonical = new Intl.DateTimeFormat('en-US', { timeZone: timezone }).resolvedOptions()
      .timeZone;
    return canonical.toLowerCase() === timezone.toLowerCase() ? canonical : timezone;
  } catch {
    return timezone;
  }
}

export function timeZoneOptions(): readonly string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

export type EventTypeStatusFilter = '' | 'active' | 'archived';
export type EventTypeDraftAction =
  | { kind: 'select'; row: AdminEventType }
  | { kind: 'create' }
  | { kind: 'search'; query: string }
  | { kind: 'status'; status: EventTypeStatusFilter }
  | { kind: 'page'; page: number };
