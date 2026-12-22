import { useSyncExternalStore } from 'react';
import { dayLongLabel, dayShortLabel, isIsoDay, fieldDayOf } from './days';
import { formatAge, formatDate, formatDateTime, formatTime, relativeTime } from './format';

const TICK_MS = 30_000;
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;

function readClock(): number {
  const current = Date.now();
  if (Math.abs(current - now) >= TICK_MS) now = current;
  return now;
}

function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(() => {
    now = Date.now();
    for (const notify of listeners) notify();
  }, TICK_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const subscribeNever = () => () => undefined;

function machineValue(value: unknown): string | null {
  if (isIsoDay(value)) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && fieldDayOf(value) === null) {
    return null;
  }
  const date =
    value instanceof Date
      ? value
      : typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
        ? new Date(value)
        : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

type TimestampShow = 'datetime' | 'date' | 'short' | 'day' | 'time' | 'relative' | 'age';

function visibleText(
  value: unknown,
  machine: string,
  show: TimestampShow,
  full: string,
  clock: number,
  options: {
    readonly seconds?: boolean | undefined;
    readonly timeZone?: string | undefined;
    readonly locale?: string | undefined;
  },
): string {
  if (isIsoDay(value)) return show === 'short' ? dayShortLabel(value) : formatDate(value);
  switch (show) {
    case 'date':
    case 'day':
      return formatDate(value, { timeZone: options.timeZone });
    case 'short':
      return formatDate(value, { year: false, timeZone: options.timeZone });
    case 'time':
      return formatTime(value, options);
    case 'relative':
      return relativeTime(machine, clock, options.locale) ?? full;
    case 'age':
      return formatAge(machine, clock);
    default:
      return full;
  }
}

/**
 * A date or instant as a `<time>` element: the machine value in `dateTime` and
 * the full date (and time) as its tooltip. `show` picks the visible text:
 * `datetime` (default), `date`, `short` (no year: "Nov 18"), `day` (a date
 * field's calendar day: `2026-11-30T00:00:00Z` stays Nov 30 in every zone, any
 * other instant is the company's day),
 * `time`, `relative` ("5 min. ago"; the date and time beyond a week), or `age`
 * ("12 days", no cutoff). Relative times and ages re-render on one shared
 * 30-second clock. `seconds` adds seconds to the time and tooltip; `timeZone`
 * reads the instant on that zone's clock; `locale` words a relative time in a
 * surface's own language. A calendar day (`YYYY-MM-DD`) never shifts zone and
 * has no time of day. Renders nothing when `value` is not a date. It renders on
 * the server too (`renderToStaticMarkup`), reading the clock once.
 */
export function Timestamp({
  value,
  show = 'datetime',
  seconds,
  timeZone,
  locale,
  className,
}: {
  readonly value: unknown;
  readonly show?: TimestampShow | undefined;
  readonly seconds?: boolean | undefined;
  readonly timeZone?: string | undefined;
  /** The language of a `relative` time ("قبل 3 دقائق"); the viewer's when absent. */
  readonly locale?: string | undefined;
  readonly className?: string | undefined;
}) {
  const live = show === 'relative' || show === 'age';
  const clock = useSyncExternalStore(live ? subscribeClock : subscribeNever, readClock, readClock);
  const shown = show === 'day' ? (fieldDayOf(value) ?? value) : value;
  const machine = machineValue(shown);
  if (machine === null) return null;
  const options = { seconds, timeZone, locale };
  const full = isIsoDay(shown) ? dayLongLabel(machine) : formatDateTime(shown, options);
  const text = visibleText(shown, machine, show, full, clock, options);
  return (
    <time dateTime={machine} title={full} className={className}>
      {text}
    </time>
  );
}
