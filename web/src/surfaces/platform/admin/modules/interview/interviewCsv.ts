import type { CsvColumn } from '@admin/lib/csv';
import type { ResourceRow } from '@admin/modules/data/resourceApi';
import type { AdminBooking } from './schedulingApi';
import { cell } from './sessionFormat';

/** Rows an Interview Ops CSV may hold; past this the file says it was cut short. */
export const INTERVIEW_CSV_CAP = 5_000;

/** Both list routes cap a page at 200 rows. */
const CSV_CHUNK = 200;

export type CsvWalk<Row> = { rows: Row[]; total: number; truncated: boolean };

/**
 * Reads every page of the current filter, up to {@link INTERVIEW_CSV_CAP} rows.
 * Stops early on a short page so a total that moved mid-walk cannot loop.
 */
export async function walkPages<Row>(
  fetchPage: (start: number, end: number) => Promise<{ rows: Row[]; total: number }>,
  cap = INTERVIEW_CSV_CAP,
  chunk = CSV_CHUNK,
): Promise<CsvWalk<Row>> {
  const rows: Row[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += chunk) {
    const end = Math.min(start + chunk, cap);
    const page = await fetchPage(start, end);
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < end - start || rows.length >= total) break;
  }
  return { rows: rows.slice(0, cap), total, truncated: total > cap };
}

export const SESSION_CSV_COLUMNS: readonly CsvColumn<ResourceRow>[] = [
  { header: 'id', value: (row) => cell(row, 'id') },
  { header: 'title', value: (row) => row.title ?? '' },
  { header: 'status', value: (row) => row.status ?? '' },
  { header: 'room_code', value: (row) => row.room_code ?? '' },
  { header: 'owner_profile_id', value: (row) => row.owner_profile_id ?? '' },
  { header: 'recommendation', value: (row) => row.recommendation ?? '' },
  { header: 'guest_link_enabled', value: (row) => row.guest_link_enabled ?? '' },
  { header: 'canvas_locked', value: (row) => row.canvas_locked ?? '' },
  { header: 'created_at', value: (row) => row.created_at ?? '' },
  { header: 'updated_at', value: (row) => row.updated_at ?? '' },
  { header: 'ended_at', value: (row) => row.ended_at ?? '' },
];

export const BOOKING_CSV_COLUMNS: readonly CsvColumn<AdminBooking>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'event', value: (row) => row.eventTitle },
  { header: 'owner_name', value: (row) => row.ownerName },
  { header: 'owner_email', value: (row) => row.ownerEmail },
  { header: 'invitee_name', value: (row) => row.inviteeName },
  { header: 'invitee_email', value: (row) => row.inviteeEmail },
  { header: 'invitee_timezone', value: (row) => row.inviteeTimezone },
  { header: 'starts_at', value: (row) => row.startsAt },
  { header: 'ends_at', value: (row) => row.endsAt },
  { header: 'status', value: (row) => row.status },
  { header: 'interview_session_id', value: (row) => row.interviewSessionId },
  { header: 'created_at', value: (row) => row.createdAt },
];
