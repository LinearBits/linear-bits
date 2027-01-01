import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  CalendarXIcon,
  CheckIcon,
  GlobeIcon,
  MessagesSquareIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { decodeRoutePart, pathnameRest, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { Button } from '@linearbits/shared/ui/formControls';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { fetchPublicSlots, reserveSlot, type CalendlySlot } from '@/platform/api/calendlyApi';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import {
  bookingLinkQuery,
  bookingLinkSlotsQuery,
  isAwaitingRead,
} from '@/platform/api/queries/calendlyQueries';
import {
  addMinutesIso,
  Field,
  Select,
  TextInput,
  browserTimezone,
  dateInputOffset,
  durationLabel,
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
import {
  BOOKING_WINDOW_DAYS,
  SlotPicker,
  bookingMomentLabel,
  manageUrl,
  useSlotWindows,
} from './PublicBookingSlotPicker';
import { ManageFlow } from './PublicBookingManageFlow';

const BOOKING_INPUT_SIZE = 'h-11 text-base pointer-fine:h-9 pointer-fine:text-sm';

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
  return status === 404 || status === 409 || status === 410;
}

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
        icon={<TriangleAlertIcon />}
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
        icon={<CalendarXIcon />}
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
          <CheckIcon className="h-6 w-6" />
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
              <MessagesSquareIcon className="h-3.5 w-3.5" /> Technical Interview Studio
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
                id="booking-display-timezone"
                name="timezone"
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
          <GlobeIcon aria-hidden className="h-3 w-3" /> Times shown in {displayTz}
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
            tabIndex={0}
            type="button"
            onClick={() => setPicked(null)}
            className={cn(
              'mb-2 inline-flex items-center gap-1 rounded-md pe-2 text-xs font-medium text-ink3 transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
              BOOKING_ACTION_HEIGHT,
            )}
          >
            <ArrowLeftIcon aria-hidden className="h-3.5 w-3.5" /> Pick another time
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

/** Standalone public surface for `/book/{token}` and `/manage/{manageToken}`. */
export function PublicBookingPage() {
  const parsed = useBookingPath();
  useDocumentTitle(parsed?.mode === 'manage' ? 'Manage Booking' : 'Book Session');
  return (
    <PublicBookingFrame managing={parsed?.mode === 'manage'}>
      {!parsed ? (
        <BookingNotice
          icon={<CalendarXIcon />}
          title="Invalid link"
          body="This scheduling link doesn't look right. Double-check the URL or head back home."
          action={
            <Button variant="outline" size="md" className={BOOKING_ACTION_HEIGHT} asChild>
              <a href="/">
                <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                Back to home
              </a>
            </Button>
          }
        />
      ) : parsed.mode === 'book' ? (
        <BookFlow key={`book:${parsed.token}`} token={parsed.token} />
      ) : (
        <ManageFlow key={`manage:${parsed.token}`} token={parsed.token} />
      )}
    </PublicBookingFrame>
  );
}
