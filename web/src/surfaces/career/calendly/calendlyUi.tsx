import { memoizePure, once } from '@/lib/utils/pureMemo';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import type { CalendlySlot } from '@/platform';

export {
  BOOKING_STATUS_META,
  CalAvatar,
  CalBar,
  CalCard,
  CalChip,
  CalEmpty,
  CalList,
  CalLoading,
  CalSheet,
  Field,
  InterviewBadge,
  Segmented,
  Select,
  TextInput,
  type AttendanceOutcome,
  type CalChipTone,
} from './calendlyPrimitives';

/** Absolute URL of an event type's public booking page (`/book/{token}`). */
export function publicBookingUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${getAppBasePath()}/book/${token}`;
}

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Minutes past midnight → "HH:MM" (24h) for native time inputs. HTML does
 * not accept 24:00, so an end-of-day sentinel renders as the latest valid time
 * while the untouched model still preserves its 1440-minute value. */
export function minutesToHHMM(minutes: number): string {
  const m = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** "HH:MM" → minutes past midnight; NaN-safe. */
export function hhmmToMinutes(value: string): number {
  const parts = value.split(':');
  const h = Number.parseInt(parts[0] ?? '', 10);
  const m = Number.parseInt(parts[1] ?? '', 10);
  if (Number.isNaN(h)) return 0;
  return Math.max(0, Math.min(1440, h * 60 + (Number.isNaN(m) ? 0 : m)));
}

/**
 * A booking is past once it has ENDED, not started: a meeting in progress is
 * still live (cancel/prep, not attendance outcomes). The list, the detail sheet
 * and the invitee's manage page all read this one rule.
 */
export function bookingHasEnded(
  booking: { startsAt: string; endsAt?: string | null },
  now: number = Date.now(),
): boolean {
  return new Date(booking.endsAt || booking.startsAt).getTime() <= now;
}

/** The viewer's zone cannot change mid-session, so it is resolved once. */
export const browserTimezone: () => string = once(() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
});

const isFormattableZone = memoizePure((tz: string) => {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz }).format(0);
    return true;
  } catch {
    return false;
  }
}, 128);

/** True when `value` is a valid IANA timezone the runtime can format against. */
export function isValidIanaTimezone(value: string): boolean {
  const tz = value.trim();
  if (!tz || tz.length > 128) return false;
  return isFormattableZone(tz);
}

const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
const DAY_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
};
const FULL_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};
const ZONE_NAME_OPTIONS: Intl.DateTimeFormatOptions = { timeZoneName: 'short' };
const DATE_KEY_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
};
const DAY_YEAR_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};

type FormatterKind = 'time' | 'day' | 'dayYear' | 'full' | 'zone' | 'dateKey';

/** Each preset's options, and its locale where that is not the viewer's (en-CA renders ISO). */
const FORMATTER_PRESETS: Record<
  FormatterKind,
  { options: Intl.DateTimeFormatOptions; locale?: string }
> = {
  time: { options: TIME_OPTIONS },
  day: { options: DAY_OPTIONS },
  dayYear: { options: DAY_YEAR_OPTIONS },
  full: { options: FULL_OPTIONS },
  zone: { options: ZONE_NAME_OPTIONS },
  dateKey: { options: DATE_KEY_OPTIONS, locale: 'en-CA' },
};

/**
 * Building a zoned formatter costs ~50x a format call, and grouping a year of
 * slots formats thousands of instants. Only a successful construction is
 * cached, so an invalid zone still throws into each caller's own fallback.
 * The key is the preset and the zone (`kind|zone`, or `kind` for the viewer's
 * own), so the hot path is one string concat and one Map lookup.
 */
const presetFormatter = memoizePure((key: string) => {
  const split = key.indexOf('|');
  const kind = (split < 0 ? key : key.slice(0, split)) as FormatterKind;
  const timeZone = split < 0 ? undefined : key.slice(split + 1);
  const { options, locale } = FORMATTER_PRESETS[kind];
  return new Intl.DateTimeFormat(
    locale,
    timeZone === undefined ? options : { ...options, timeZone },
  );
}, 64);

function zonedFormatter(kind: FormatterKind, timeZone?: string): Intl.DateTimeFormat {
  return presetFormatter(timeZone === undefined ? kind : `${kind}|${timeZone}`);
}

export function formatTimeInZone(iso: string, timeZone: string): string {
  const ts = Date.parse(iso);
  try {
    return zonedFormatter('time', timeZone).format(ts);
  } catch {
    return zonedFormatter('time').format(ts);
  }
}

export function formatDayInZone(iso: string, timeZone: string): string {
  try {
    return zonedFormatter('day', timeZone).format(Date.parse(iso));
  } catch {
    return new Date(iso).toDateString();
  }
}

export function formatFullInZone(iso: string, timeZone: string): string {
  try {
    return zonedFormatter('full', timeZone).format(Date.parse(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

/** "4:00 – 4:30 PM" for a start/end instant pair in the given timezone. */
export function formatTimeRangeInZone(startIso: string, endIso: string, timeZone: string): string {
  return `${formatTimeInZone(startIso, timeZone)} – ${formatTimeInZone(endIso, timeZone)}`;
}

/** Short zone label ("EDT", "GMT+2") for an instant in a timezone, for dual-timezone displays. */
export function zoneAbbrev(iso: string, timeZone: string): string {
  try {
    const part = zonedFormatter('zone', timeZone)
      .formatToParts(Date.parse(iso))
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/** yyyy-mm-dd for the given instant in the given timezone (en-CA renders ISO). */
function dateKeyInZone(iso: string, timeZone: string): string {
  try {
    return zonedFormatter('dateKey', timeZone).format(Date.parse(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** yyyy-mm-dd for a Date offset by `days` from today, in the viewer's local
 * calendar (so date pickers and the booking window track the user's day). */
export function dateInputOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** "Mon, Oct 5" (+ year when it is not this year) for a yyyy-mm-dd date key. Parsed
 * as a local calendar date so the weekday never shifts with the viewer's UTC offset. */
export function formatDateKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return key;
  const date = new Date(y, m - 1, d);
  const currentYear = new Date().getFullYear();
  try {
    return zonedFormatter(y === currentYear ? 'day' : 'dayYear').format(date);
  } catch {
    return date.toDateString();
  }
}

export interface SlotGroup {
  key: string;
  label: string;
  slots: CalendlySlot[];
}

/** Group free slots into per-day buckets in the viewer's timezone. */
export function groupSlotsByDay(slots: CalendlySlot[], timeZone: string): SlotGroup[] {
  const result: SlotGroup[] = [];
  const map = new Map<string, SlotGroup>();
  for (const s of slots) {
    const key = dateKeyInZone(s.startUtc, timeZone);
    let group = map.get(key);
    if (!group) {
      group = { key, label: formatDayInZone(s.startUtc, timeZone), slots: [] };
      map.set(key, group);
      result.push(group);
    }
    group.slots.push(s);
  }
  return result;
}

/** Calendly's copy buttons keep their confirmation up a little longer than the app default. */
export const CALENDLY_COPY_FEEDBACK_MS = 1800;

export function durationLabel(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} hr`;
  if (minutes > 60) return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
  return `${minutes} min`;
}

// ─── add-to-calendar deep links ──────────────────────────────────────────────

export interface CalendarEventInput {
  title: string;
  startUtc: string;
  endUtc: string;
  details?: string | undefined;
  location?: string | undefined;
}

/** ISO end time for a start + duration (minutes). */
export function addMinutesIso(startIso: string, minutes: number): string {
  return new Date(new Date(startIso).getTime() + minutes * 60_000).toISOString();
}

/** UTC basic-format timestamp for calendar deep-links: YYYYMMDDTHHMMSSZ. */
function calStamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export function googleCalendarUrl(e: CalendarEventInput): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${calStamp(e.startUtc)}/${calStamp(e.endUtc)}`,
  });
  if (e.details) params.set('details', e.details);
  if (e.location) params.set('location', e.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function outlookCalendarUrl(e: CalendarEventInput): string {
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.title,
    startdt: new Date(e.startUtc).toISOString(),
    enddt: new Date(e.endUtc).toISOString(),
  });
  if (e.details) params.set('body', e.details);
  if (e.location) params.set('location', e.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}
