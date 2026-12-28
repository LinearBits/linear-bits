import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { Button } from '@linearbits/shared/ui/formControls';
import { type CalendlySlot, type CalendlySlotPage } from '@/platform/api/calendlyApi';
import {
  dateInputOffset,
  formatFullInZone,
  formatTimeInZone,
  groupSlotsByDay,
  zoneAbbrev,
} from './calendlyUi';
import { BookingLoading } from './PublicBookingLayout';

export function bookingMomentLabel(iso: string, timeZone: string): string {
  return `${formatFullInZone(iso, timeZone)} ${zoneAbbrev(iso, timeZone)}`;
}

/**
 * The server clamps slot requests to each event's own configured booking
 * window (maxAdvanceDays, capped at 365), so asking for the full year honors
 * whatever window the owner sold instead of silently clamping it to 30 days.
 */
export const BOOKING_WINDOW_DAYS = 365;
const NO_SLOTS: CalendlySlot[] = [];

export function manageUrl(manageToken: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${getAppBasePath()}/manage/${encodeURIComponent(manageToken)}`;
}

// ─── Date + time picker ──────────────────────────────────────────────────────

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** `yyyy-mm` month key shifted by `delta` months. */
function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function monthTitle(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function dayAriaLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** Joins the next window onto the slots so far. The windows overlap; where they do, the newer read wins. */
function appendSlotWindow(prev: CalendlySlot[], next: CalendlySlot[]): CalendlySlot[] {
  const first = next[0];
  if (!first) return prev;
  const cut = Date.parse(first.startUtc);
  return [...prev.filter((s) => Date.parse(s.startUtc) < cut), ...next];
}

interface SlotWindows {
  /** The first window the rest extend; a new first window starts over. */
  first: CalendlySlotPage;
  slots: CalendlySlot[];
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
}

function startWindows(first: CalendlySlotPage): SlotWindows {
  return {
    first,
    slots: first.slots,
    hasMore: first.hasMore,
    loadingMore: false,
    moreFailed: false,
  };
}

/**
 * Open times read a window at a time: one response stops at the server's cap,
 * so a year of short slots arrives in several. `first` is the first window;
 * `loadMore` reads on from a date. A new `first` starts over (and is the
 * `generation` that resets the picker); a reply overtaken by a newer load, or
 * for an older first window, is dropped.
 */
export function useSlotWindows(
  first: CalendlySlotPage | null | undefined,
  fetchWindow: (from: string, to: string) => Promise<CalendlySlotPage | null>,
) {
  const [extended, setExtended] = useState<SlotWindows | null>(null);
  const requestRef = useRef(0);
  const current = first ? (extended?.first === first ? extended : startWindows(first)) : null;

  const loadMore = useCallback(
    (from: string) => {
      if (!first) return;
      const request = ++requestRef.current;
      const extend = (update: (prev: SlotWindows) => SlotWindows) =>
        setExtended((prev) => update(prev?.first === first ? prev : startWindows(first)));
      extend((prev) => ({ ...prev, loadingMore: true, moreFailed: false }));
      void (async () => {
        const page = await fetchWindow(from, dateInputOffset(BOOKING_WINDOW_DAYS));
        setExtended((prev) => {
          if (request !== requestRef.current || prev?.first !== first) return prev;
          if (!page) return { ...prev, loadingMore: false, moreFailed: true };
          const slots = appendSlotWindow(prev.slots, page.slots);
          // A window that reaches no further would be asked for again forever.
          const advanced =
            slots.length > 0 &&
            slots[slots.length - 1]!.startUtc !== prev.slots[prev.slots.length - 1]?.startUtc;
          return { ...prev, slots, hasMore: page.hasMore && advanced, loadingMore: false };
        });
      })();
    },
    [first, fetchWindow],
  );

  return {
    slots: current?.slots ?? NO_SLOTS,
    hasMore: current?.hasMore ?? false,
    loadingMore: current?.loadingMore ?? false,
    moreFailed: current?.moreFailed ?? false,
    generation: first ?? null,
    loadMore,
  };
}

/**
 * Month calendar (days with open times are the only buttons) beside the chosen
 * day's times. Calls `onPick` with the chosen slot; the parent owns what happens next.
 * With `hasMore`, the slots stop at the server's cap: paging up to that edge
 * calls `onLoadMore` with the day to read on from.
 */
export const SlotPicker = memo(function SlotPicker({
  slots,
  loading,
  viewerTz,
  onPick,
  selectedStart,
  generation = null,
  hasMore = false,
  loadingMore = false,
  moreFailed = false,
  onLoadMore,
}: {
  slots: CalendlySlot[];
  loading: boolean;
  viewerTz: string;
  onPick: (slot: CalendlySlot, button: HTMLButtonElement) => void;
  selectedStart?: string | undefined;
  /** Changes when the slots are replaced rather than extended; resets the view. */
  generation?: unknown;
  hasMore?: boolean;
  loadingMore?: boolean;
  moreFailed?: boolean;
  onLoadMore?: (from: string) => void;
}) {
  const allGroups = useMemo(() => groupSlotsByDay(slots, viewerTz), [slots, viewerTz]);
  // At the cap the last day reached is only partly listed: hold it back for
  // the next window instead of offering half its times.
  const edgeKey = hasMore && allGroups.length > 1 ? allGroups[allGroups.length - 1]!.key : null;
  const groups = useMemo(
    () => (edgeKey ? allGroups.slice(0, -1) : allGroups),
    [allGroups, edgeKey],
  );
  const byKey = useMemo(() => new Map(groups.map((g) => [g.key, g])), [groups]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  useEffect(() => {
    setDayKey(null);
    setMonth(null);
  }, [generation, viewerTz]);

  const firstKey = groups[0]?.key ?? '';
  const activeKey = dayKey && byKey.has(dayKey) ? dayKey : firstKey;
  const visibleMonth = month ?? activeKey.slice(0, 7);
  const edgeMonth = edgeKey?.slice(0, 7) ?? null;
  const atEdge = edgeMonth !== null && firstKey !== '' && visibleMonth >= edgeMonth;
  useEffect(() => {
    if (atEdge && edgeKey && !loadingMore && !moreFailed) onLoadMore?.(edgeKey);
  }, [atEdge, edgeKey, loadingMore, moreFailed, onLoadMore]);

  if (loading) return <BookingLoading />;
  if (groups.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-ink3">
        No open times right now. Please check back later.
      </p>
    );
  }

  const lastKey = groups[groups.length - 1]!.key;
  const active = byKey.get(activeKey)!;
  const minMonth = firstKey.slice(0, 7);
  const maxMonth = edgeMonth ?? lastKey.slice(0, 7);
  const times = active.slots.map((slot) => ({
    slot,
    label: formatTimeInZone(slot.startUtc, viewerTz),
  }));
  const labelCounts = new Map<string, number>();
  for (const { label } of times) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);

  const [y, m] = visibleMonth.split('-').map(Number) as [number, number];
  const leading = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${visibleMonth}-${pad2(i + 1)}`),
  ];

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink" aria-live="polite">
            {monthTitle(visibleMonth)}
          </h2>
          <div className="flex items-center gap-0.5">
            <Button
              variant="quiet"
              size="icon"
              aria-label="Previous month"
              className="size-11 pointer-fine:size-9"
              disabled={visibleMonth <= minMonth}
              onClick={() => setMonth(shiftMonth(visibleMonth, -1))}
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="quiet"
              size="icon"
              aria-label="Next month"
              className="size-11 pointer-fine:size-9"
              disabled={visibleMonth >= maxMonth}
              onClick={() => setMonth(shiftMonth(visibleMonth, 1))}
            >
              <ChevronRightIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div aria-hidden className="grid grid-cols-7 text-center text-[0.6875rem] text-ink3">
          {WEEKDAY_INITIALS.map((d, i) => (
            <span key={i} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1" role="group" aria-label="Available dates">
          {cells.map((key, i) => {
            if (!key) return <span key={`pad-${i}`} aria-hidden />;
            const day = Number(key.slice(8));
            if (!byKey.has(key)) {
              return (
                <span
                  key={key}
                  aria-hidden
                  className="grid h-11 place-items-center text-sm tabular-nums text-ink3 opacity-50 pointer-fine:h-9"
                >
                  {day}
                </span>
              );
            }
            const selected = key === activeKey;
            return (
              <button
                tabIndex={0}
                key={key}
                type="button"
                onClick={() => setDayKey(key)}
                aria-pressed={selected}
                aria-label={dayAriaLabel(key)}
                className={cn(
                  'mx-auto grid h-11 w-full max-w-11 place-items-center rounded-lg text-sm font-semibold tabular-nums transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink2 pointer-fine:h-9 pointer-fine:max-w-9',
                  selected
                    ? 'bg-accent text-[var(--accent-contrast)]'
                    : 'bg-accentbg text-ink hover:bg-panel2',
                )}
              >
                {day}
              </button>
            );
          })}
        </div>
        {atEdge && edgeKey ? (
          moreFailed ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-ink3">
              <span>Couldn’t load later dates.</span>
              <Button variant="ghost" size="sm" onClick={() => onLoadMore?.(edgeKey)}>
                Try again
              </Button>
            </div>
          ) : (
            <p aria-live="polite" className="mt-2 text-xs text-ink3">
              Loading more dates…
            </p>
          )
        ) : null}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-ink" aria-live="polite">
          {active.label}
        </p>
        <div
          role="group"
          aria-label={`Times on ${active.label}`}
          className="grid grid-cols-2 gap-1.5 sm:max-h-72 sm:grid-cols-1 sm:overflow-y-auto sm:pe-0.5"
        >
          {times.map(({ slot, label }) => (
            <button
              tabIndex={0}
              key={slot.startUtc}
              type="button"
              onClick={(event) => onPick(slot, event.currentTarget)}
              aria-pressed={slot.startUtc === selectedStart}
              className={cn(
                'min-h-11 min-w-0 rounded-theme border px-2 py-2 text-sm font-medium tabular-nums transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-fine:min-h-9 sm:px-3',
                slot.startUtc === selectedStart
                  ? 'border-accent bg-accent text-[var(--accent-contrast)]'
                  : 'border-edge text-ink hover:border-edge2 hover:bg-panel2',
              )}
            >
              {label}
              {(labelCounts.get(label) ?? 0) > 1 ? ` ${zoneAbbrev(slot.startUtc, viewerTz)}` : ''}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});
