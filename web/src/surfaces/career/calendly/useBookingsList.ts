import { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  INTERVIEW_PREP_STORAGE_KEY,
  interviewPrepDraftForBoard,
  prepNamesBoard,
} from '@/lib/interview/interviewLaunch';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { useInterviewBoardLimitPrompt } from '@/hooks/useInterviewBoardLimitPrompt';
import { createInterviewSession } from '@/platform';
import {
  cancelBooking,
  linkBookingToInterview,
  markBookingAttendance,
  type CalendlyBooking,
  type CalendlyEventType,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import {
  calendlyBookingsQuery,
  calendlyEventTypesQuery,
  isAwaitingRead,
} from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import type { AttendanceOutcome } from './calendlyUi';
import { bookingHasEnded } from './calendlyUi';

export const PAST_BOOKINGS_PER_PAGE = 8;

const NO_BOOKINGS: CalendlyBooking[] = [];
const NO_EVENT_TYPES: CalendlyEventType[] = [];

/** setTimeout's ceiling (~24.8 days); a later end re-arms when this fires. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * The next instant a confirmed booking ends after `now`, or null: the moment
 * the upcoming/past split has to be recomputed.
 */
export function nextBookingEnd(bookings: readonly CalendlyBooking[], now: number): number | null {
  let next: number | null = null;
  for (const b of bookings) {
    if (b.status !== 'confirmed') continue;
    const end = new Date(b.endsAt || b.startsAt).getTime();
    if (Number.isFinite(end) && end > now && (next === null || end < next)) next = end;
  }
  return next;
}

/**
 * Owns BookingsList's fetch state, the owner-only mutations (cancel, mark
 * attendance, prep an interview), and past-page pagination — the component
 * keeps only rendering and the confirm/busy UI local to each row.
 */
export function useBookingsList(canWrite: boolean) {
  const { enterCanvas } = useWorkspaceNavigation();
  const { promptUpgrade } = useInterviewBoardLimitPrompt('bookings-prep-board-limit');
  const identity = useAccountIdentity();
  // Owner-only endpoints — see AvailabilityEditor. Guests get 401s, not bookings.
  const bookingsRead = useAccountQuery(canWrite ? calendlyBookingsQuery : null);
  const eventTypesRead = useAccountQuery(canWrite ? calendlyEventTypesQuery : null);
  const bookings = bookingsRead.data?.bookings ?? NO_BOOKINGS;
  const hasOlderBookings = bookingsRead.data?.hasMore ?? false;
  const eventTypes = eventTypesRead.data ?? NO_EVENT_TYPES;
  const loading = canWrite && (isAwaitingRead(bookingsRead) || isAwaitingRead(eventTypesRead));
  const loadError = canWrite && (bookingsRead.isError || eventTypesRead.isError);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pastPage, setPastPage] = useState(0);
  const [query, setQuery] = useState('');
  const [linkedOnly, setLinkedOnly] = useState(false);
  // Booking id → interview session created for it whose link step failed. A
  // retry reuses it instead of minting another, orphaned interview each press.
  const unlinkedSessionsRef = useRef(new Map<string, string>());

  /** Caches a write's answer for the account that made it, past any read it superseded. */
  const setBookings = (update: (list: CalendlyBooking[]) => CalendlyBooking[]) =>
    setAccountQueryData(identity, calendlyBookingsQuery, (current) => ({
      bookings: update(current?.bookings ?? []),
      hasMore: current?.hasMore ?? false,
    }));
  const supersedeRead = () => void cancelAccountQuery(identity, calendlyBookingsQuery);

  const etMap = useMemo(() => {
    const m = new Map<string, CalendlyEventType>();
    for (const e of eventTypes) m.set(e.id, e);
    return m;
  }, [eventTypes]);

  const onCancel = async (b: CalendlyBooking) => {
    if (!canWrite) return;
    setActionError(null);
    supersedeRead();
    const ok = await cancelBooking(b.id);
    if (ok) {
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: 'canceled' } : x)));
    } else {
      setActionError('Couldn’t cancel that booking. Please try again.');
    }
  };

  const onAttendance = async (b: CalendlyBooking, outcome: AttendanceOutcome) => {
    if (!canWrite) return;
    setActionError(null);
    supersedeRead();
    const ok = await markBookingAttendance(b.id, outcome);
    if (ok) {
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: outcome } : x)));
    } else {
      setActionError('Couldn’t update that booking. Please try again.');
    }
  };

  // The prep names the booking's board, so launching it opens that board
  // (already counted against the allowance) instead of creating a second one.
  const seedBookingPrep = (b: CalendlyBooking, sessionId: string) => {
    const et = etMap.get(b.eventTypeId);
    // Blocked/full storage surfaces through the shared StorageWriteFailureNotice
    // banner instead of failing silently; the console still opens with defaults.
    writeStorageJson(
      INTERVIEW_PREP_STORAGE_KEY,
      interviewPrepDraftForBoard(sessionId, {
        role: et?.jobTitle || et?.title || 'Interview',
        company: et?.jobCompany || '',
      }),
    );
  };

  // Create an interview session for the booking, link it, seed the prep draft
  // (which launches that session), and open the interview console.
  const onPrepInterview = async (b: CalendlyBooking) => {
    if (!canWrite) return;
    setActionError(null);
    const et = etMap.get(b.eventTypeId);
    const title = et?.title
      ? `${et.title} — ${b.inviteeName || 'Candidate'}`
      : `Interview — ${b.inviteeName || 'Candidate'}`;
    let sessionId = unlinkedSessionsRef.current.get(b.id);
    if (!sessionId) {
      const created = await createInterviewSession(title);
      if (!created.ok || !created.data) {
        // A spent board allowance will not clear on retry: say so, with the
        // refill time the API message carries, instead of "try again".
        const isLimit = !created.ok && Boolean(created.usageLimit);
        const message = isLimit
          ? created.error
          : 'Couldn’t create the interview workspace. Please try again.';
        setActionError(message);
        if (isLimit) promptUpgrade(message);
        return;
      }
      sessionId = created.data.id;
    }
    supersedeRead();
    const linked = await linkBookingToInterview(b.id, sessionId);
    if (!linked) {
      unlinkedSessionsRef.current.set(b.id, sessionId);
      setActionError(
        'The interview was created, but the booking could not be linked. Try Prep interview again.',
      );
      return;
    }
    unlinkedSessionsRef.current.delete(b.id);
    setBookings((prev) => prev.map((x) => (x.id === b.id ? linked : x)));
    seedBookingPrep(b, sessionId);
    enterCanvas();
  };

  // Open a prepared booking's interview. The prep is seeded again only when it
  // names another board (a later prep replaced it), so the host's edits to this
  // booking's prep stay.
  const onOpenInterview = (b: CalendlyBooking) => {
    const sessionId = b.interviewSessionId;
    const prep = readStorageJson<unknown>(INTERVIEW_PREP_STORAGE_KEY, null);
    if (sessionId && !prepNamesBoard(prep, sessionId)) seedBookingPrep(b, sessionId);
    enterCanvas();
  };

  const filteredBookings = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length && !linkedOnly) return bookings;
    return bookings.filter((b) => {
      if (linkedOnly && !b.interviewSessionId) return false;
      if (!terms.length) return true;
      const et = etMap.get(b.eventTypeId);
      const text = [b.inviteeName, b.inviteeEmail, et?.title, et?.jobCompany, et?.jobTitle]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    });
  }, [bookings, etMap, query, linkedOnly]);

  // The clock the upcoming/past split reads. It advances when the next
  // confirmed booking ends, so a meeting that finishes while the list is open
  // moves to Past (and its attendance actions) instead of waiting for a refetch.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const next = nextBookingEnd(bookings, now);
    if (next === null) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(Math.max(0, next - Date.now()) + 50, MAX_TIMER_MS),
    );
    return () => clearTimeout(timer);
  }, [bookings, now]);

  const { upcoming, past } = useMemo(() => {
    const up: CalendlyBooking[] = [];
    const pa: CalendlyBooking[] = [];
    for (const b of filteredBookings) {
      if (b.status === 'confirmed' && !bookingHasEnded(b, now)) up.push(b);
      else pa.push(b);
    }
    up.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    pa.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    return { upcoming: up, past: pa };
  }, [filteredBookings, now]);

  const pastPageCount = Math.max(1, Math.ceil(past.length / PAST_BOOKINGS_PER_PAGE));
  const pastPageItems = useMemo(
    () => past.slice(pastPage * PAST_BOOKINGS_PER_PAGE, (pastPage + 1) * PAST_BOOKINGS_PER_PAGE),
    [past, pastPage],
  );

  useEffect(() => {
    setPastPage((current) => Math.min(current, pastPageCount - 1));
  }, [pastPageCount]);

  // A new search resets to page one — otherwise a filtered result set that's
  // shorter than the current page silently shows a blank "page N of 1".
  useEffect(() => {
    setPastPage(0);
  }, [query, linkedOnly]);

  return {
    loading,
    loadError,
    retry: () => {
      void bookingsRead.refetch();
      void eventTypesRead.refetch();
    },
    bookings,
    hasOlderBookings,
    etMap,
    actionError,
    onCancel,
    onAttendance,
    onPrepInterview,
    onOpenInterview,
    query,
    setQuery,
    linkedOnly,
    setLinkedOnly,
    filteredBookings,
    upcoming,
    past,
    pastPage,
    setPastPage,
    pastPageCount,
    pastPageItems,
  };
}
