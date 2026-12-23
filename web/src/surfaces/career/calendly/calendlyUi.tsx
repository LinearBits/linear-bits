import {
  useId,
  useRef,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { MessagesSquareIcon, XIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { initialsOf } from '@/lib/utils/initials';
import { memoizePure, once } from '@/lib/utils/pureMemo';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { peerColor } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import type { CalendlyBookingStatus, CalendlySlot } from '@/platform';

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

// ─── small presentational primitives ─────────────────────────────────────────

/** One flat surface. `flush` drops the padding for lists that own their rows. */
export function CalCard({
  className,
  flush,
  children,
}: {
  className?: string;
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] shadow-theme-sm [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md',
        flush ? '' : 'p-3.5 sm:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A list of rows inside one bordered surface — the shape every owner list uses. */
export function CalList({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <ul
      className={cn(
        'divide-y divide-edge/80 overflow-hidden rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] shadow-theme-sm [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md',
        className,
      )}
    >
      {children}
    </ul>
  );
}

/** Title + quiet meta on the left, the panel's primary action on the right. */
export function CalBar({
  title,
  meta,
  children,
}: {
  title?: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        {title ? <h2 className="text-sm font-semibold text-ink">{title}</h2> : null}
        {meta ? <p className="text-xs text-ink3">{meta}</p> : null}
      </div>
      {children ? (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export type CalChipTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad';

// Token tints only: this app's Tailwind config maps colors to bare `var(--x)`, so
// slash-opacity utilities (`bg-accent/10`) generate nothing. Accent text on its own
// tint fails contrast, so `studio-accent-ink` mixes toward the body text.
const CHIP_TONE: Record<CalChipTone, string> = {
  neutral: 'bg-panel2 text-ink3',
  accent: 'bg-accentbg studio-accent-ink',
  good: 'bg-goodbg text-good',
  warn: 'bg-warnbg text-warn',
  bad: 'bg-badbg text-bad',
};

/** The one status/label pill for the scheduling surfaces. */
export function CalChip({
  tone = 'neutral',
  icon: Icon,
  className,
  children,
}: {
  tone?: CalChipTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[0.6875rem] font-semibold leading-[1.2rem]',
        CHIP_TONE[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="text-xs font-medium text-ink2">{label}</span>
      {children}
      {hint ? <span className="text-[0.6875rem] text-ink3">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-9 w-full rounded-theme border border-edge bg-bg px-3 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-9 rounded-theme border border-edge bg-bg px-3 text-sm text-ink outline-none transition focus:border-edge2 focus:ring-1 focus:ring-accent',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Pick-one control that reads as a single segmented bar. A radiogroup, so it is
 * one tab stop with arrow-key movement — not N buttons to tab through.
 */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      next = (index + 1) % options.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      next = (index - 1 + options.length) % options.length;
    if (next === null) return;
    event.preventDefault();
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex flex-wrap gap-0.5 rounded-theme bg-panel2 p-0.5', className)}
    >
      {options.map((option, index) => {
        const selected = index === active;
        return (
          <button
            key={String(option.value)}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'rounded-[calc(var(--radius)-2px)] px-2.5 py-1 text-xs font-medium tabular-nums transition',
              selected ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3 hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** The one badge that marks interview event types, wherever they appear. */
export function InterviewBadge({ label = 'Interview' }: { label?: string }) {
  return (
    <CalChip tone="accent" icon={MessagesSquareIcon}>
      {label}
    </CalChip>
  );
}

/** The two outcomes a past confirmed booking can be marked with — shared so
 * `useBookingsList` and `BookingDetailSheet` can't drift into two different
 * unions of the same two strings. */
export type AttendanceOutcome = 'completed' | 'no_show';

/** Booking-status → chip, shared by the bookings row and its detail sheet.
 * `confirmed` is deliberately absent: the list treats "no badge" as the active state. */
export const BOOKING_STATUS_META: Partial<
  Record<CalendlyBookingStatus, { label: string; tone: CalChipTone }>
> = {
  canceled: { label: 'Canceled', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'good' },
  no_show: { label: 'No-show', tone: 'warn' },
};

/**
 * Initials avatar with a color hashed from `seed`, auto-contrasting its text.
 * Reuses the collab roster's identity-color system (`peerColor` + the
 * `.peer-avatar` lch-contrast trick) rather than a second hand-synced copy —
 * `index: -1` always takes that function's hash-fallback branch.
 */
export function CalAvatar({
  name,
  seed,
  className,
}: {
  name: string;
  seed: string;
  className?: string;
}) {
  const bg = peerColor(seed || name || '?', -1);
  return (
    <span
      aria-hidden
      className={cn(
        'peer-avatar grid shrink-0 place-items-center rounded-full text-xs font-bold',
        className ?? 'h-8 w-8',
      )}
      style={{ background: bg, ['--peer-bg' as string]: bg }}
    >
      {initialsOf(name)}
    </span>
  );
}

export function CalEmpty({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto my-8 flex max-w-xs flex-col items-center gap-2.5 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-panel2 text-ink3 [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink3">{body}</p>
      </div>
      {action}
    </div>
  );
}

/** Centered spinner shared by every panel's first load. */
export function CalLoading() {
  return (
    <div className="flex items-center justify-center py-16" role="status">
      <span
        aria-hidden
        className="h-5 w-5 animate-spin rounded-full border-2 border-edge border-t-accent motion-reduce:animate-none"
      />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/**
 * Right-side slide-over sheet for browsing a single record's full detail
 * (currently: booking detail). Scrim click and Escape both dismiss; focus is
 * trapped inside while open and restored to the trigger on close.
 */
export function CalSheet({
  open,
  onClose,
  icon,
  title,
  description,
  children,
  footer,
  width = 'w-[min(96vw,30rem)]',
  restoreFocusRef,
  restoreFocusSelector,
}: {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  /** The exact element that opened this sheet, when the caller can track it
   * (e.g. the row clicked). Takes priority over `restoreFocusSelector`, but
   * falls through to it if that element is no longer in the document by
   * close time — `useFocusTrap`'s cleanup filters every candidate through
   * `document.contains`, not by whether the ref itself was nulled (a plainly
   * assigned ref, as opposed to one bound via JSX `ref=`, is never nulled by
   * React on unmount). */
  restoreFocusRef?: RefObject<HTMLElement | null>;
  /** Live selector to fall back to on close when the element that opened the
   * sheet may since have been removed (e.g. a canceled booking's row moving
   * out of the Upcoming list). */
  restoreFocusSelector?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    ...(restoreFocusRef ? { restoreFocusRef } : {}),
    ...(restoreFocusSelector ? { restoreFocusSelector } : {}),
  });

  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;
  const Icon = icon;
  return createPortal(
    <div
      className="cal-sheet-scrim fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px]"
      onPointerDown={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(description ? { 'aria-describedby': descriptionId } : {})}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          'cal-sheet cal-sheet--in absolute inset-y-0 right-0 flex flex-col border-l border-edge bg-panel shadow-theme-xl outline-none',
          width,
        )}
      >
        <header className="flex shrink-0 items-center gap-2.5 border-b border-edge px-4 py-2.5">
          {Icon ? (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink">
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-sm font-semibold text-ink">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="truncate text-[0.6875rem] text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="grid size-9 shrink-0 place-items-center rounded-full text-ink3 transition-colors hover:bg-panel2 hover:text-ink"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge bg-panel2 px-4 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
