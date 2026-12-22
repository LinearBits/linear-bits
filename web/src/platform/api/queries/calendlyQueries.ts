/**
 * Scheduling reads: the owner's booking links, weekly hours, bookings,
 * insights and calendar connections, and the invitee's booking and
 * manage pages, whose token (not the session) is the credential.
 *
 * The calendly client answers a failed read with `null` (or `{ ok: false }`),
 * never an empty one. These reads throw instead, so the query lands in its
 * error state and the next mount retries it rather than caching the failure.
 */
import type { UseQueryResult } from '@tanstack/react-query';
import {
  fetchManageBooking,
  fetchPublicEventType,
  fetchPublicSlots,
  getAnalytics,
  getAvailability,
  listBookings,
  listCalendarConnections,
  listCalendarOptions,
  listEventTypes,
  type CalendarConnection,
  type CalendarOption,
  type CalendlyAnalytics,
  type CalendlyAvailability,
  type CalendlyBooking,
  type CalendlyEventType,
  type CalendlyManageView,
  type CalendlyPublicEventType,
  type CalendlySlotPage,
} from '../calendlyApi';
import { accountQuery, type AccountQuery } from '../query/accountQuery';

/** A scheduling read the server or the network refused. */
class CalendlyReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendlyReadError';
  }
}

async function required<T>(request: Promise<T | null>, what: string): Promise<T> {
  const data = await request;
  if (data === null) throw new CalendlyReadError(`Couldn’t load ${what}`);
  return data;
}

/**
 * No answer to show yet: the first read is running, or a retry of one that
 * failed is (a failed read stays in `error` until its retry lands).
 */
export function isAwaitingRead(
  read: Pick<UseQueryResult<unknown, Error>, 'isPending' | 'isError' | 'isFetching'>,
): boolean {
  return read.isPending || (read.isError && read.isFetching);
}

// ─── Owner ───────────────────────────────────────────────────────────────────

export const calendlyEventTypesQuery: AccountQuery<CalendlyEventType[]> = accountQuery(
  ['career', 'calendly-event-types'],
  () => required(listEventTypes(), 'your event types'),
);

export const calendlyAvailabilityQuery: AccountQuery<CalendlyAvailability> = accountQuery(
  ['career', 'calendly-availability'],
  () => required(getAvailability(), 'your availability'),
);

/** `hasMore`: the server stopped at its newest-first cap and older bookings exist. */
export const calendlyBookingsQuery: AccountQuery<{
  bookings: CalendlyBooking[];
  hasMore: boolean;
}> = accountQuery(['career', 'calendly-bookings'], () => required(listBookings(), 'your bookings'));

export const calendlyAnalyticsQuery: AccountQuery<CalendlyAnalytics> = accountQuery(
  ['career', 'calendly-analytics'],
  () => required(getAnalytics(), 'your insights'),
);

/** Every calendar provider the server knows, connected or not. */
export const calendarConnectionsQuery: AccountQuery<CalendarConnection[]> = accountQuery(
  ['career', 'calendly-connections'],
  () => required(listCalendarConnections(), 'your calendar connections'),
);

/** The connected account's calendars; the error carries the server's reason. */
export function calendarOptionsQuery(provider: string): AccountQuery<CalendarOption[]> {
  return accountQuery(['career', 'calendly-connection-calendars', provider], async () => {
    const res = await listCalendarOptions(provider);
    if (!res.ok) throw new CalendlyReadError(res.error || 'Could not load your calendars.');
    return res.data;
  });
}

// ─── Invitee (the token is the credential) ───────────────────────────────────

/** A booking link's public event: `null` is a dead link (404/410), a throw a retryable failure. */
export function bookingLinkQuery(token: string): AccountQuery<CalendlyPublicEventType | null> {
  return accountQuery(['career', 'calendly-book', token], async () => {
    const res = await fetchPublicEventType(token);
    if (!res.ok) throw new CalendlyReadError('Couldn’t load this booking page');
    return res.data;
  });
}

/** One window of a booking link's open times. Times go as others book, so every visit re-reads. */
export function bookingLinkSlotsQuery(
  token: string,
  from: string,
  to: string,
): AccountQuery<CalendlySlotPage> {
  return accountQuery(
    ['career', 'calendly-book-slots', token, from, to],
    () => required(fetchPublicSlots(token, from, to), 'open times'),
    { staleTime: 0 },
  );
}

/** A booking seen through its manage token: `null` is a dead link, a throw a retryable failure. */
export function managedBookingQuery(manageToken: string): AccountQuery<CalendlyManageView | null> {
  return accountQuery(['career', 'calendly-manage', manageToken], async () => {
    const res = await fetchManageBooking(manageToken);
    if (!res.ok) throw new CalendlyReadError('Couldn’t load this booking');
    return res.data;
  });
}
