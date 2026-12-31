import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarXIcon, TriangleAlertIcon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import {
  cancelBookingByToken,
  fetchManageSlots,
  rescheduleBookingByToken,
  type CalendlyManageView,
  type CalendlySlot,
  type CalendlySlotPage,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { isAwaitingRead, managedBookingQuery } from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { bookingHasEnded, browserTimezone, dateInputOffset } from './calendlyUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import {
  AddToCalendar,
  BOOKING_ACTION_HEIGHT,
  BookingCard,
  BookingEventInfo,
  BookingLoading,
  BookingNotice,
} from './PublicBookingLayout';
import {
  BOOKING_WINDOW_DAYS,
  SlotPicker,
  bookingMomentLabel,
  manageUrl,
  useSlotWindows,
} from './PublicBookingSlotPicker';

export function ManageFlow({ token }: { token: string }) {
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
      if (list !== null) {
        setFirstWindow(list);
      } else {
        setFirstWindow(null);
        setError(
          'That time is no longer available, and available times could not be reloaded. Please try again.',
        );
      }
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
        icon={<TriangleAlertIcon />}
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
        icon={<CalendarXIcon />}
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
            <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-bad">
              <span>{error}</span>
              {!slotsLoading && firstWindow === null ? (
                <Button variant="ghost" size="sm" onClick={() => void startReschedule()}>
                  Reload times
                </Button>
              ) : null}
            </div>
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
