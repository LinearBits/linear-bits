import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarX,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  MessagesSquare,
  TriangleAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  decodeRoutePart,
  getAppBasePath,
  pathnameRest,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { Button } from '@/components/shared/formControls';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  cancelBookingByToken,
  fetchManageSlots,
  fetchPublicSlots,
  rescheduleBookingByToken,
  reserveSlot,
  type CalendlyManageView,
  type CalendlySlot,
  type CalendlySlotPage,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import {
  bookingLinkQuery,
  bookingLinkSlotsQuery,
  isAwaitingRead,
  managedBookingQuery,
} from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  addMinutesIso,
  Field,
  Select,
  TextInput,
  browserTimezone,
  dateInputOffset,
  durationLabel,
  formatFullInZone,
  formatTimeInZone,
  groupSlotsByDay,
  bookingHasEnded,
  zoneAbbrev,
} from './calendlyUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  AddToCalendar,
  BOOKING_ACTION_HEIGHT,
  BookingCard,
  BookingEventInfo,
  BookingLoading,
  BookingNotice,
  PublicBookingFrame,
} from './PublicBookingLayout';

function bookingMomentLabel(iso: string, timeZone: string): string {
  return `${formatFullInZone(iso, timeZone)} ${zoneAbbrev(iso, timeZone)}`;
}

const BOOKING_INPUT_SIZE = 'h-11 text-base pointer-fine:h-9 pointer-fine:text-sm';

/**
 * The server clamps slot requests to each event's own configured booking
 * window (maxAdvanceDays, capped at 365), so asking for the full year honors
 * whatever window the owner sold instead of silently clamping it to 30 days.
 */
const BOOKING_WINDOW_DAYS = 365;
const NO_SLOTS: CalendlySlot[] = [];

function parseBookingPath(): { mode: 'book' | 'manage'; token: string } | null {
  if (typeof window === 'undefined') return null;
  const parts = pathnameRest(window.location.pathname).split('/');
  if (parts.length === 2 && (parts[0] === 'book' || parts[0] === 'manage') && parts[1]) {
    const token = decodeRoutePart(parts[1]);
    return token ? { mode: parts[0], token } : null;
  }
  return null;
}

function useBookingPath() {
  const [parsed, setParsed] = useState(parseBookingPath);
  useEffect(() => {
    const sync = () => setParsed(parseBookingPath());
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);
  return parsed;
}

function manageUrl(manageToken: string): string {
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

/**
 * The scheduler's phone rule (calendly.validInviteePhone): digits with common
 * separators and extension marks, at least three digits. Blank is allowed.
 */
function validInviteePhone(phone: string): boolean {
  const value = phone.trim();
  if (!value) return true;
  let digits = 0;
  for (const ch of value) {
    if (ch >= '0' && ch <= '9') digits += 1;
    else if (!/[\s+\-().\/,#*xXeEtT]/.test(ch)) return false;
  }
  return digits >= 3;
}

/**
 * A reserve refused because the time itself is gone (taken, or the link
 * vanished). Anything else — a detail the server refused, a dropped
 * connection — keeps the invitee on the form with the time they picked.
 */
function reserveLostSlot(status: number | undefined): boolean {
  return status === undefined || status === 404 || status === 409 || status === 410;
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
function useSlotWindows(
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
const SlotPicker = memo(function SlotPicker({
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
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="quiet"
              size="icon"
              aria-label="Next month"
              className="size-11 pointer-fine:size-9"
              disabled={visibleMonth >= maxMonth}
              onClick={() => setMonth(shiftMonth(visibleMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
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

// ─── Book flow ───────────────────────────────────────────────────────────────

function BookFlow({ token }: { token: string }) {
  const viewerTz = browserTimezone();
  const [displayTz, setDisplayTz] = useState(viewerTz);
  // The first window is fixed when the page opens, so a midnight passing under
  // an open form does not start the slots over.
  const [firstRange] = useState(() => ({
    from: dateInputOffset(0),
    to: dateInputOffset(BOOKING_WINDOW_DAYS),
  }));
  // Event type + slots only need the public token — read in parallel.
  const eventRead = useAccountQuery(bookingLinkQuery(token));
  const slotsRead = useAccountQuery(bookingLinkSlotsQuery(token, firstRange.from, firstRange.to));
  // Both answers land together; a transport failure is a retryable state,
  // never the dead-link screen.
  const event =
    isAwaitingRead(eventRead) || slotsRead.isPending
      ? 'loading'
      : eventRead.isError
        ? 'error'
        : (eventRead.data ?? null);
  const fetchWindow = useCallback(
    (from: string, to: string) => fetchPublicSlots(token, from, to),
    [token],
  );
  const slotWindows = useSlotWindows(slotsRead.data, fetchWindow);
  const slotsLoading = slotsRead.isFetching;
  const slotsFailed = slotsRead.isError && !slotsRead.isFetching;
  const [picked, setPicked] = useState<CalendlySlot | null>(null);
  const [name, setName] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return new URLSearchParams(window.location.search).get('name') ?? '';
    } catch {
      return '';
    }
  });
  const [email, setEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return new URLSearchParams(window.location.search).get('email') ?? '';
    } catch {
      return '';
    }
  });
  const [phone, setPhone] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return new URLSearchParams(window.location.search).get('phone') ?? '';
    } catch {
      return '';
    }
  });
  const [notes, setNotes] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return new URLSearchParams(window.location.search).get('notes') ?? '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    startsAt: string;
    endsAt: string;
    manageToken: string;
    location?: string;
  } | null>(null);
  const submittingRef = useRef(false);
  const pickerHeadingRef = useRef<HTMLHeadingElement>(null);
  const detailsHeadingRef = useRef<HTMLHeadingElement>(null);
  const confirmationHeadingRef = useRef<HTMLHeadingElement>(null);
  const chosenTimeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (confirmed) {
      confirmationHeadingRef.current?.focus();
    } else if (picked) {
      detailsHeadingRef.current?.focus();
    } else if (chosenTimeRef.current) {
      const chosenTime = chosenTimeRef.current;
      chosenTimeRef.current = null;
      if (chosenTime.isConnected) chosenTime.focus();
      else pickerHeadingRef.current?.focus();
    }
  }, [confirmed, picked]);

  const reload = () => void slotsRead.refetch();

  const pickSlot = useCallback((s: CalendlySlot, button: HTMLButtonElement) => {
    chosenTimeRef.current = button;
    setError(null);
    setPicked(s);
  }, []);

  const nameValid = name.trim().length > 0;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const phoneValid = validInviteePhone(phone);
  const canSubmit = Boolean(picked) && nameValid && emailValid && phoneValid;

  const submit = async () => {
    if (!picked || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await reserveSlot(token, {
        startsAt: picked.startUtc,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        timezone: viewerTz,
      });
      if (res.ok) {
        setConfirmed({
          startsAt: res.data.startsAt,
          endsAt: res.data.endsAt,
          manageToken: res.data.manageToken,
          ...(res.data.location ? { location: res.data.location } : {}),
        });
      } else {
        setError(
          humanizeRequestError(res, 'Could not reserve that time. It may have just been taken.'),
        );
        if (reserveLostSlot(res.status)) {
          setPicked(null);
          void reload();
        }
      }
    } catch {
      setError('Could not reserve that time. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (event === 'loading') return <BookingLoading />;
  if (event === 'error') {
    return (
      <BookingNotice
        icon={<TriangleAlert />}
        title="Couldn’t load this booking page"
        body="Something went wrong loading this link. Check your connection and try again."
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void eventRead.refetch();
              void slotsRead.refetch();
            }}
          >
            Try again
          </Button>
        }
      />
    );
  }
  if (!event) {
    return (
      <BookingNotice
        icon={<CalendarX />}
        title="This link is unavailable"
        body="The scheduling link may have been disabled or no longer exists."
      />
    );
  }
  if (confirmed) {
    const endUtc = confirmed.endsAt || addMinutesIso(confirmed.startsAt, event.durationMinutes);
    const details = `Reschedule or cancel: ${manageUrl(confirmed.manageToken)}`;
    const hostTzDiffers = Boolean(event.timezone) && event.timezone !== displayTz;
    return (
      <div
        className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-theme border border-edge bg-panel p-6 text-center shadow-theme-sm"
        role="status"
        aria-live="polite"
      >
        <span className="grid h-12 w-12 place-items-center rounded-full bg-good text-good-foreground">
          <Check className="h-6 w-6" />
        </span>
        <h1
          ref={confirmationHeadingRef}
          tabIndex={-1}
          className="text-lg font-semibold text-ink outline-none"
        >
          You're booked!
        </h1>
        <div>
          <p className="text-sm font-medium text-ink">
            {event.title} · {bookingMomentLabel(confirmed.startsAt, displayTz)}
          </p>
          {hostTzDiffers ? (
            <p className="mt-0.5 text-xs text-ink3">
              Host time: {bookingMomentLabel(confirmed.startsAt, event.timezone)} ({event.timezone})
            </p>
          ) : null}
        </div>
        <p className="text-sm text-ink3">Booked for {email}.</p>
        {event.kind === 'interview' ? (
          <div className="rounded-lg border border-accent/20 bg-accentbg/30 p-3 text-left text-xs">
            <p className="flex items-center gap-1.5 font-semibold studio-accent-ink">
              <MessagesSquare className="h-3.5 w-3.5" /> Technical Interview Studio
            </p>
            <p className="mt-1 text-ink2">
              Your session includes an interactive coding canvas and memory room. A direct launch
              link will be sent in your invite.
            </p>
          </div>
        ) : null}
        <div className="mt-1 w-full border-t border-edge pt-4">
          <AddToCalendar
            center
            title={event.title}
            startUtc={confirmed.startsAt}
            endUtc={endUtc}
            location={confirmed.location || event.location}
            details={details}
            manageToken={confirmed.manageToken}
          />
        </div>
        <Button variant="quiet" size="sm" asChild>
          <a href={manageUrl(confirmed.manageToken)}>Reschedule or cancel</a>
        </Button>
      </div>
    );
  }

  return (
    <BookingCard
      info={
        <BookingEventInfo
          title={event.title}
          ownerName={event.ownerName}
          durationMinutes={event.durationMinutes}
          timezone={event.timezone}
          location={event.location}
          description={event.description}
          kind={event.kind}
        />
      }
    >
      {/* The picker stays mounted while the form is open so "Pick another time"
          returns to the same month and day instead of resetting. */}
      <div hidden={Boolean(picked)}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            ref={pickerHeadingRef}
            tabIndex={-1}
            className="text-sm font-semibold text-ink outline-none"
          >
            Select a date &amp; time
          </h2>
          {event.timezone && event.timezone !== viewerTz ? (
            <label className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-ink3">
              <span>View in</span>
              <Select
                value={displayTz}
                onChange={(e) => setDisplayTz(e.target.value)}
                aria-label="Time zone"
                className="h-11 w-auto max-w-full py-0 text-base pointer-fine:h-9 pointer-fine:text-xs"
              >
                <option value={viewerTz}>My time · {viewerTz}</option>
                <option value={event.timezone}>Host time · {event.timezone}</option>
              </Select>
            </label>
          ) : null}
        </div>
        {error && !picked ? (
          <p
            role="alert"
            className="mb-3 rounded-theme border border-edge bg-badbg px-3 py-2 text-sm text-bad"
          >
            {error}
          </p>
        ) : null}
        {slotsFailed ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <p className="text-sm text-ink3">
              Couldn’t load open times. Check your connection and try again.
            </p>
            <Button variant="ghost" size="sm" onClick={() => void reload()}>
              Try again
            </Button>
          </div>
        ) : (
          <SlotPicker
            slots={slotWindows.slots}
            loading={slotsLoading}
            viewerTz={displayTz}
            onPick={pickSlot}
            selectedStart={picked?.startUtc}
            generation={slotWindows.generation}
            hasMore={slotWindows.hasMore}
            loadingMore={slotWindows.loadingMore}
            moreFailed={slotWindows.moreFailed}
            onLoadMore={slotWindows.loadMore}
          />
        )}
        <p className="mt-4 flex items-center gap-1.5 text-xs text-ink3">
          <Globe aria-hidden className="h-3 w-3" /> Times shown in {displayTz}
        </p>
      </div>

      {picked ? (
        <form
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            void submit();
          }}
        >
          <button
            type="button"
            onClick={() => setPicked(null)}
            className={cn(
              'mb-2 inline-flex items-center gap-1 rounded-md pe-2 text-xs font-medium text-ink3 transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
              BOOKING_ACTION_HEIGHT,
            )}
          >
            <ArrowLeft aria-hidden className="h-3.5 w-3.5" /> Pick another time
          </button>
          <h2
            ref={detailsHeadingRef}
            tabIndex={-1}
            className="text-sm font-semibold text-ink outline-none"
          >
            {bookingMomentLabel(picked.startUtc, displayTz)}
          </h2>
          <p className="mb-4 text-xs text-ink3">
            {durationLabel(event.durationMinutes)} · {displayTz}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <TextInput
                className={BOOKING_INPUT_SIZE}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                maxLength={200}
                required
              />
            </Field>
            <div className="flex flex-col gap-1">
              <Field label="Email">
                <TextInput
                  className={BOOKING_INPUT_SIZE}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={320}
                  aria-invalid={email.length > 0 && !emailValid}
                  required
                />
              </Field>
              {email.length > 0 && !emailValid ? (
                <p className="text-xs text-bad">Enter a complete email address.</p>
              ) : null}
            </div>
            <Field label="Phone (optional, for SMS reminders)" className="sm:col-span-2">
              <TextInput
                className={BOOKING_INPUT_SIZE}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1…"
                autoComplete="tel"
                inputMode="tel"
                maxLength={40}
                aria-invalid={!phoneValid}
              />
            </Field>
            {!phoneValid ? (
              <p className="-mt-2 text-xs text-bad sm:col-span-2">
                Enter at least 3 digits (spaces and + - ( ) are fine), or leave it blank.
              </p>
            ) : null}
            <Field label="Notes (optional)" className="sm:col-span-2">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                maxLength={5000}
                className="w-full rounded-theme border border-edge bg-bg px-3 py-2 text-base text-ink outline-none transition placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent pointer-fine:text-sm"
                placeholder="Anything to share before the meeting?"
              />
            </Field>
          </div>
          {error ? (
            <p role="alert" className="mt-3 text-sm text-bad">
              {error}
            </p>
          ) : null}
          <Button
            variant="primary"
            size="md"
            type="submit"
            loading={submitting}
            disabled={!canSubmit}
            className={cn('mt-4 w-full sm:w-auto', BOOKING_ACTION_HEIGHT)}
          >
            Confirm booking
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-ink3">
            Your details are shared with the host for this booking and its reminders. You can
            reschedule or cancel from the private link in your confirmation.
          </p>
        </form>
      ) : null}
    </BookingCard>
  );
}

// ─── Manage flow ─────────────────────────────────────────────────────────────

function ManageFlow({ token }: { token: string }) {
  const viewerTz = browserTimezone();
  const identity = useAccountIdentity();
  const bookingRead = useAccountQuery(managedBookingQuery(token));
  const data = isAwaitingRead(bookingRead)
    ? 'loading'
    : bookingRead.isError
      ? 'error'
      : (bookingRead.data ?? null);
  const [rescheduling, setRescheduling] = useState(false);
  const fetchWindow = useCallback(
    (from: string, to: string) => fetchManageSlots(token, from, to),
    [token],
  );
  const [firstWindow, setFirstWindow] = useState<CalendlySlotPage | null>(null);
  const slotWindows = useSlotWindows(firstWindow, fetchWindow);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [picked, setPicked] = useState<CalendlySlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const slotsRequestRef = useRef(0);
  const mutationRef = useRef(false);
  const manageStageRef = useRef<'booking' | 'reschedule' | 'cancel'>('booking');
  const bookingHeadingRef = useRef<HTMLHeadingElement>(null);
  const rescheduleHeadingRef = useRef<HTMLHeadingElement>(null);
  const rescheduleTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const keepBookingRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const next = rescheduling ? 'reschedule' : confirmingCancel ? 'cancel' : 'booking';
    const previous = manageStageRef.current;
    if (next === previous) return;
    manageStageRef.current = next;

    if (next === 'reschedule') {
      rescheduleHeadingRef.current?.focus();
    } else if (next === 'cancel') {
      keepBookingRef.current?.focus();
    } else {
      const trigger =
        previous === 'reschedule' ? rescheduleTriggerRef.current : cancelTriggerRef.current;
      (busy || status
        ? bookingHeadingRef.current
        : (trigger ?? bookingHeadingRef.current)
      )?.focus();
    }
  }, [busy, confirmingCancel, rescheduling, status]);

  /**
   * Caches a change the invitee made for the identity viewing it, past any
   * re-read of the booking it superseded.
   */
  const updateBooking = (
    view: CalendlyManageView,
    update: (booking: CalendlyManageView['booking']) => CalendlyManageView['booking'],
  ) =>
    setAccountQueryData(identity, managedBookingQuery(token), (current) => {
      const latest = current ?? view;
      return { ...latest, booking: update(latest.booking) };
    });
  const supersedeRead = () => void cancelAccountQuery(identity, managedBookingQuery(token));

  const startReschedule = async () => {
    if (slotsLoading || mutationRef.current) return;
    const requestId = ++slotsRequestRef.current;
    setSlotsLoading(true);
    setError(null);
    setStatus(null);
    const list = await fetchManageSlots(
      token,
      dateInputOffset(0),
      dateInputOffset(BOOKING_WINDOW_DAYS),
    );
    if (requestId !== slotsRequestRef.current) return;
    setSlotsLoading(false);
    // Only enter the picker with real availability — the Reschedule button
    // doubles as the retry affordance on a failed fetch.
    if (list === null) {
      setError('Could not load available times. Please try again.');
      return;
    }
    setFirstWindow(list);
    setRescheduling(true);
  };

  const doReschedule = async (view: CalendlyManageView) => {
    if (!picked || mutationRef.current) return;
    mutationRef.current = true;
    setBusy(true);
    setError(null);
    setStatus(null);
    supersedeRead();
    try {
      const res = await rescheduleBookingByToken(token, picked.startUtc);
      if (res.ok) {
        updateBooking(view, (booking) => ({
          ...booking,
          startsAt: res.data.startsAt,
          endsAt: res.data.endsAt,
        }));
        setRescheduling(false);
        setPicked(null);
        setStatus(`Booking moved to ${bookingMomentLabel(res.data.startsAt, viewerTz)}.`);
        return;
      }
      setError(humanizeRequestError(res, 'That time is no longer available.'));
      setPicked(null);
      const requestId = ++slotsRequestRef.current;
      setSlotsLoading(true);
      const list = await fetchManageSlots(
        token,
        dateInputOffset(0),
        dateInputOffset(BOOKING_WINDOW_DAYS),
      );
      if (requestId !== slotsRequestRef.current) return;
      if (list !== null) setFirstWindow(list);
      setSlotsLoading(false);
    } catch {
      setError('Could not reschedule this booking. Please try again.');
      setSlotsLoading(false);
    } finally {
      mutationRef.current = false;
      setBusy(false);
    }
  };

  const doCancel = async (view: CalendlyManageView) => {
    if (mutationRef.current) return;
    mutationRef.current = true;
    setConfirmingCancel(false);
    setBusy(true);
    setError(null);
    setStatus(null);
    supersedeRead();
    try {
      const ok = await cancelBookingByToken(token);
      if (ok) {
        updateBooking(view, (booking) => ({ ...booking, status: 'canceled' }));
        setStatus('Booking canceled.');
      } else {
        setError('Couldn’t cancel this booking. Please try again.');
      }
    } catch {
      setError('Couldn’t cancel this booking. Please try again.');
    } finally {
      mutationRef.current = false;
      setBusy(false);
    }
  };

  if (data === 'loading') return <BookingLoading />;
  if (data === 'error') {
    return (
      <BookingNotice
        icon={<TriangleAlert />}
        title="Couldn’t load this booking"
        body="Something went wrong loading this link. Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void bookingRead.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (!data) {
    return (
      <BookingNotice
        icon={<CalendarX />}
        title="Booking not found"
        body="This link doesn’t match a booking. It may have been mistyped, or the booking may have been removed."
      />
    );
  }

  const { booking, eventType } = data;
  const canceled = booking.status === 'canceled';
  // A meeting that already happened cannot be rescheduled or cancelled — the
  // scheduler rejects both — yet the invitee was still shown the buttons, and
  // clicking one produced a bare API error with no explanation.
  const past = bookingHasEnded(booking);
  const canReschedule = !past && (data.canReschedule ?? true);
  const title = eventType?.title ?? 'Your booking';

  const notice = (text: string) => (
    <p className="rounded-theme border border-edge bg-panel2 px-3 py-2 text-sm text-ink3">{text}</p>
  );

  return (
    <BookingCard
      info={
        <BookingEventInfo
          title={title}
          ownerName={eventType?.ownerName}
          durationMinutes={eventType?.durationMinutes}
          timezone={eventType?.timezone}
          location={eventType?.location}
          description={eventType?.description}
          kind={eventType?.kind}
        />
      }
    >
      <h2
        ref={bookingHeadingRef}
        tabIndex={-1}
        className="text-xs font-medium text-ink3 outline-none"
      >
        Your booking
      </h2>
      <p className="mt-0.5 text-base font-semibold text-ink">
        {bookingMomentLabel(booking.startsAt, viewerTz)}
      </p>
      {status ? (
        <p role="status" aria-live="polite" className="mt-3 text-sm text-good">
          {status}
        </p>
      ) : null}
      {canceled ? (
        <div className="mt-4">{notice('This booking has been canceled.')}</div>
      ) : past ? (
        <div className="mt-4 flex flex-col gap-4">
          {notice(
            'This meeting has already taken place. Rescheduling and cancellation are no longer available.',
          )}
          <AddToCalendar
            title={title}
            startUtc={booking.startsAt}
            endUtc={booking.endsAt}
            location={eventType?.location}
            details={`Booking details: ${manageUrl(token)}`}
            manageToken={token}
          />
        </div>
      ) : rescheduling && canReschedule ? (
        <div className="mt-4">
          <h3
            ref={rescheduleHeadingRef}
            tabIndex={-1}
            className="mb-3 text-sm font-semibold text-ink outline-none"
          >
            Pick a new time
          </h3>
          <SlotPicker
            slots={slotWindows.slots}
            loading={slotsLoading}
            viewerTz={viewerTz}
            onPick={setPicked}
            selectedStart={picked?.startUtc}
            generation={slotWindows.generation}
            hasMore={slotWindows.hasMore}
            loadingMore={slotWindows.loadingMore}
            moreFailed={slotWindows.moreFailed}
            onLoadMore={slotWindows.loadMore}
          />
          {error ? (
            <p role="alert" className="mt-3 text-sm text-bad">
              {error}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => void doReschedule(data)}
              loading={busy}
              disabled={!picked}
              className={BOOKING_ACTION_HEIGHT}
            >
              Confirm new time
            </Button>
            <Button
              variant="quiet"
              size="md"
              onClick={() => {
                // A pick left behind kept "Confirm new time" armed on the next
                // Reschedule, against a list fetched since that may not hold it.
                setPicked(null);
                setError(null);
                setRescheduling(false);
              }}
              disabled={busy}
              className={BOOKING_ACTION_HEIGHT}
            >
              Keep current time
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {!canReschedule
            ? notice(
                'Rescheduling is unavailable because this booking page is no longer active. You can still cancel the booking or add it to your calendar.',
              )
            : null}
          <AddToCalendar
            title={title}
            startUtc={booking.startsAt}
            endUtc={booking.endsAt}
            location={eventType?.location}
            details={`${canReschedule ? 'Reschedule or cancel' : 'Cancel booking'}: ${manageUrl(token)}`}
            manageToken={token}
          />
          <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-4">
            {canReschedule ? (
              <Button
                ref={rescheduleTriggerRef}
                variant="ghost"
                size="md"
                onClick={() => void startReschedule()}
                loading={slotsLoading}
                disabled={busy}
                className={BOOKING_ACTION_HEIGHT}
              >
                Reschedule
              </Button>
            ) : null}
            {confirmingCancel ? (
              <>
                <span className="text-xs font-medium text-bad">Cancel this booking?</span>
                <Button
                  ref={keepBookingRef}
                  variant="quiet"
                  size="md"
                  onClick={() => setConfirmingCancel(false)}
                  disabled={busy}
                  className={BOOKING_ACTION_HEIGHT}
                >
                  Keep
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  onClick={() => void doCancel(data)}
                  loading={busy}
                  className={BOOKING_ACTION_HEIGHT}
                >
                  Cancel booking
                </Button>
              </>
            ) : (
              <Button
                ref={cancelTriggerRef}
                variant="danger"
                size="md"
                onClick={() => {
                  setStatus(null);
                  setConfirmingCancel(true);
                }}
                disabled={busy}
                className={BOOKING_ACTION_HEIGHT}
              >
                Cancel booking
              </Button>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </BookingCard>
  );
}

/** Standalone public surface for `/book/{token}` and `/manage/{manageToken}`. */
export function PublicBookingPage() {
  const parsed = useBookingPath();
  useDocumentTitle(parsed?.mode === 'manage' ? 'Manage Booking' : 'Book Session');
  return (
    <PublicBookingFrame managing={parsed?.mode === 'manage'}>
      {!parsed ? (
        <BookingNotice
          icon={<CalendarX />}
          title="Invalid link"
          body="This scheduling link doesn't look right."
        />
      ) : parsed.mode === 'book' ? (
        <BookFlow key={`book:${parsed.token}`} token={parsed.token} />
      ) : (
        <ManageFlow key={`manage:${parsed.token}`} token={parsed.token} />
      )}
    </PublicBookingFrame>
  );
}
