import { apiServerHttpBase } from './config';
import { platformAuthRequest, platformFetch, platformFetchResult } from './platformClient';
import type { UsageLimitDenial } from './usageLimitApi';

/**
 * Platform REST client for the calendly scheduling domain (/api/calendly/*).
 * Owner routes ride the session cookie; public booking routes use the event
 * type's `publicToken` / a booking's `manageToken` as the credential.
 */

type CalendlyEventStatus = 'active' | 'archived';
export type CalendlyBookingStatus = 'confirmed' | 'canceled' | 'completed' | 'no_show';
/** A `meeting` link is a plain booking; an `interview` link auto-provisions and
 * links an interview session when it is booked. */
export type CalendlyEventKind = 'meeting' | 'interview';

export interface CalendlyEventType {
  id: string;
  ownerProfileId: string;
  publicToken: string;
  linkEnabled: boolean;
  status: CalendlyEventStatus;
  title: string;
  description: string;
  durationMinutes: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  minNoticeMin: number;
  maxAdvanceDays: number;
  timezone: string;
  location: string;
  color: string;
  kind: CalendlyEventKind;
  jobId: string;
  applicationId: string;
  jobTitle: string;
  jobCompany: string;
  createdAt: string;
  updatedAt: string;
}

interface CalendlyRule {
  id: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
}

export interface CalendlyOverride {
  id: string;
  onDate: string;
  available: boolean;
  startMinute: number | null;
  endMinute: number | null;
}

export interface CalendlyAvailability {
  rules: CalendlyRule[];
  overrides: CalendlyOverride[];
}

export interface CalendlyBooking {
  id: string;
  eventTypeId: string;
  ownerProfileId: string;
  bookerProfileId: string;
  startsAt: string;
  endsAt: string;
  inviteeName: string;
  inviteeEmail: string;
  inviteePhone: string;
  inviteeNotes: string;
  inviteeTimezone: string;
  status: CalendlyBookingStatus;
  manageToken: string;
  jobId: string;
  applicationId: string;
  interviewSessionId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendlySlot {
  startUtc: string;
  endUtc: string;
}

/**
 * One window of open times. The server caps a response; `hasMore` says it
 * stopped there, so nothing after the last slot was looked at (it is not
 * booked). The next window, asked from the last day reached, overlaps this one.
 */
export interface CalendlySlotPage {
  slots: CalendlySlot[];
  hasMore: boolean;
}

type SlotPageBody = { slots?: CalendlySlot[]; hasMore?: boolean } | null | undefined;

function slotPage(data: SlotPageBody): CalendlySlotPage {
  return { slots: data?.slots ?? [], hasMore: data?.hasMore === true };
}

export interface CalendlyPublicEventType {
  title: string;
  description: string;
  durationMinutes: number;
  timezone: string;
  location: string;
  color: string;
  kind: CalendlyEventKind;
  ownerName: string;
}

export interface CalendlyEventTypeInput {
  title?: string;
  description?: string;
  durationMinutes?: number;
  bufferBeforeMin?: number;
  bufferAfterMin?: number;
  minNoticeMin?: number;
  maxAdvanceDays?: number;
  timezone?: string;
  location?: string;
  color?: string;
  kind?: CalendlyEventKind;
  jobId?: string;
  applicationId?: string;
  jobTitle?: string;
  jobCompany?: string;
}

export interface CalendlyEventTypePatch extends CalendlyEventTypeInput {
  linkEnabled?: boolean;
  status?: CalendlyEventStatus;
}

export interface CalendlyRuleInput {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
}

export interface CalendlyOverrideInput {
  onDate: string;
  available: boolean;
  startMinute?: number | null;
  endMinute?: number | null;
}

export interface CalendlyReserveInput {
  startsAt: string;
  name: string;
  email: string;
  phone?: string;
  notes?: string;
  timezone?: string;
}

export interface CalendlyReservedBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  manageToken: string;
  /** Revealed only after the reservation succeeds; public event previews may
   * redact a private meeting URL to its provider label. */
  location?: string;
}

export interface CalendlyManageView {
  canReschedule?: boolean;
  booking: {
    id: string;
    status: CalendlyBookingStatus;
    startsAt: string;
    endsAt: string;
    inviteeName: string;
    inviteeEmail: string;
    inviteeNotes: string;
    inviteeTimezone: string;
    manageToken: string;
  };
  eventType?: CalendlyPublicEventType;
}

export type CalendlyWriteResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number };

const BASE = '/api/calendly';

// ---------------------------------------------------------------------------
// Owner: event types
// ---------------------------------------------------------------------------

/**
 * Owner event-type list. Returns `null` on transport/auth failure so callers can
 * show an error instead of a false "no links yet" empty state.
 */
// Share only an in-flight request. A resolved list must not live forever: event
// types can also change in another tab, device, or the admin console.
let eventTypesRequest: Promise<CalendlyEventType[] | null> | null = null;

/** Drop the cached event-type list so the next `listEventTypes()` issues a fresh GET. */
export function invalidateEventTypes(): void {
  eventTypesRequest = null;
}

export function listEventTypes(): Promise<CalendlyEventType[] | null> {
  if (eventTypesRequest) return eventTypesRequest;
  const request = platformFetchResult<{ eventTypes: CalendlyEventType[] }>(`${BASE}/event-types`)
    .then((res) => (res.ok ? (res.data?.eventTypes ?? []) : null))
    .finally(() => {
      if (eventTypesRequest === request) eventTypesRequest = null;
    });
  eventTypesRequest = request;
  return request;
}

/**
 * POST /api/calendly/event-types answered 402 usage_limit_reached: the owner
 * already holds as many active links as their plan's booking_links allowance
 * (migration 300; the admin sets the number). Not retried — archiving a link
 * or upgrading is the way forward.
 */
export class BookingLinkLimitError extends Error {
  readonly status = 402;

  constructor(readonly denial: UsageLimitDenial) {
    super(bookingLinkLimitMessage(denial));
    this.name = 'BookingLinkLimitError';
  }
}

/** "Your plan keeps 1 active booking link. Archive one, or upgrade for more." */
function bookingLinkLimitMessage(denial: Pick<UsageLimitDenial, 'limit'>): string {
  if (denial.limit <= 0) return 'Booking links need an upgrade on your plan.';
  const links = denial.limit === 1 ? 'link' : 'links';
  return `Your plan keeps ${denial.limit} active booking ${links}. Archive one, or upgrade for more.`;
}

export async function createEventType(
  input: CalendlyEventTypeInput,
): Promise<CalendlyEventType | null> {
  const res = await platformFetchResult<{ eventType: CalendlyEventType }>(`${BASE}/event-types`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  invalidateEventTypes();
  if (!res.ok) {
    if (res.usageLimit) throw new BookingLinkLimitError(res.usageLimit);
    return null;
  }
  return res.data?.eventType ?? null;
}

export async function updateEventType(
  id: string,
  patch: CalendlyEventTypePatch,
): Promise<CalendlyEventType | null> {
  const res = await platformFetch<{ eventType: CalendlyEventType }>(
    `${BASE}/event-types/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  invalidateEventTypes();
  return res?.eventType ?? null;
}

export async function deleteEventType(id: string): Promise<boolean> {
  const res = await platformFetch<{ deleted: boolean }>(
    `${BASE}/event-types/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  invalidateEventTypes();
  return Boolean(res?.deleted);
}

export async function rotateEventTypeToken(id: string): Promise<CalendlyEventType | null> {
  const res = await platformFetch<{ eventType: CalendlyEventType }>(
    `${BASE}/event-types/${encodeURIComponent(id)}/rotate-token`,
    { method: 'POST' },
  );
  invalidateEventTypes();
  return res?.eventType ?? null;
}

// ---------------------------------------------------------------------------
// Owner: availability
// ---------------------------------------------------------------------------

/**
 * Owner availability. Returns `null` on failure — an empty schedule is
 * `{ rules: [], overrides: [] }` from a successful 200, not a failed fetch.
 */
export async function getAvailability(): Promise<CalendlyAvailability | null> {
  const res = await platformFetchResult<CalendlyAvailability>(`${BASE}/availability`);
  return res.ok ? (res.data ?? { rules: [], overrides: [] }) : null;
}

/**
 * The weekly rules changed (another tab, or an admin) since `expectedRules`
 * were loaded; the server refused to overwrite them.
 */
export class AvailabilityRulesChangedError extends Error {
  readonly status = 409;

  constructor() {
    super('Your weekly hours changed somewhere else since this page loaded.');
    this.name = 'AvailabilityRulesChangedError';
  }
}

/** Replace the weekly rules. `null` means the write failed — success echoes the
 * persisted availability, so callers never mistake a failed PUT for an empty
 * schedule. With `expectedRules` (the rules the editor loaded) a save over a
 * schedule changed since throws `AvailabilityRulesChangedError` instead. */
export async function replaceRules(
  rules: CalendlyRuleInput[],
  expectedRules?: CalendlyRuleInput[],
): Promise<CalendlyAvailability | null> {
  const res = await platformFetchResult<CalendlyAvailability>(`${BASE}/availability/rules`, {
    method: 'PUT',
    body: JSON.stringify(expectedRules ? { rules, expectedRules } : { rules }),
  });
  if (!res.ok) {
    if (res.status === 409) throw new AvailabilityRulesChangedError();
    return null;
  }
  return res.data;
}

export async function upsertOverride(o: CalendlyOverrideInput): Promise<CalendlyOverride | null> {
  const res = await platformFetch<{ override: CalendlyOverride }>(
    `${BASE}/availability/overrides`,
    {
      method: 'POST',
      body: JSON.stringify(o),
    },
  );
  return res?.override ?? null;
}

export async function deleteOverride(id: string): Promise<boolean> {
  const res = await platformFetch<{ deleted: boolean }>(
    `${BASE}/availability/overrides/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  return Boolean(res?.deleted);
}

// ---------------------------------------------------------------------------
// Owner: Google Calendar
// ---------------------------------------------------------------------------

/**
 * The owner's Google Calendar connection. `available` is false when the server
 * has no Google client configured; `status: 'reauth_required'` means Google
 * revoked or expired the grant and the owner must reconnect.
 */
export interface GoogleCalendarConnection {
  available: boolean;
  connected: boolean;
  accountEmail: string;
  status: '' | 'active' | 'reauth_required';
  checkConflicts: boolean;
  conflictCalendarIds: string[];
  addBookings: boolean;
  writeCalendarId: string;
  lastError: string;
  connectedAt: string | null;
}

export interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
  /** Bookings can only be written to calendars the owner owns. */
  canWrite: boolean;
  color: string;
}

export interface GoogleCalendarSettingsPatch {
  checkConflicts?: boolean;
  conflictCalendarIds?: string[];
  addBookings?: boolean;
  writeCalendarId?: string;
}

const GOOGLE_CALENDAR = `${BASE}/google-calendar`;

/** `null` on failure, so a failed read never looks like "not connected". */
export async function getGoogleCalendar(): Promise<GoogleCalendarConnection | null> {
  const res = await platformFetchResult<{ googleCalendar: GoogleCalendarConnection }>(
    GOOGLE_CALENDAR,
  );
  return res.ok ? (res.data?.googleCalendar ?? null) : null;
}

/** Starts the OAuth round trip; resolves to the Google consent URL to open.
 * `returnTo` is the app path (with #hash) Google sends the browser back to. */
export async function connectGoogleCalendar(
  returnTo: string,
): Promise<CalendlyWriteResult<string>> {
  const res = await platformFetchResult<{ authorizationUrl: string }>(
    `${GOOGLE_CALENDAR}/connect`,
    { method: 'POST', body: JSON.stringify({ returnTo }) },
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  const url = res.data?.authorizationUrl ?? '';
  return url ? { ok: true, data: url } : { ok: false, error: 'No authorization URL returned' };
}

export async function updateGoogleCalendar(
  patch: GoogleCalendarSettingsPatch,
): Promise<CalendlyWriteResult<GoogleCalendarConnection>> {
  const res = await platformFetchResult<{ googleCalendar: GoogleCalendarConnection }>(
    GOOGLE_CALENDAR,
    { method: 'PATCH', body: JSON.stringify(patch) },
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  return res.data?.googleCalendar
    ? { ok: true, data: res.data.googleCalendar }
    : { ok: false, error: 'Empty response' };
}

export async function listGoogleCalendars(): Promise<CalendlyWriteResult<GoogleCalendarOption[]>> {
  const res = await platformFetchResult<{ calendars: GoogleCalendarOption[] }>(
    `${GOOGLE_CALENDAR}/calendars`,
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  return { ok: true, data: res.data?.calendars ?? [] };
}

export async function disconnectGoogleCalendar(): Promise<boolean> {
  const res = await platformFetchResult<{ disconnected: boolean }>(GOOGLE_CALENDAR, {
    method: 'DELETE',
  });
  return res.ok;
}

// ---------------------------------------------------------------------------
// Owner: bookings
// ---------------------------------------------------------------------------

/**
 * Owner bookings list. `null` means the load failed; `[]` means none booked.
 * `hasMore`: the server returned its newest-first cap and older bookings exist.
 */
export async function listBookings(): Promise<{
  bookings: CalendlyBooking[];
  hasMore: boolean;
} | null> {
  const res = await platformFetchResult<{ bookings: CalendlyBooking[]; hasMore?: boolean }>(
    `${BASE}/bookings`,
  );
  return res.ok
    ? { bookings: res.data?.bookings ?? [], hasMore: res.data?.hasMore === true }
    : null;
}

export async function cancelBooking(id: string): Promise<boolean> {
  const res = await platformFetch<{ canceled: boolean }>(
    `${BASE}/bookings/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ action: 'cancel' }),
    },
  );
  return Boolean(res?.canceled);
}

export async function linkBookingToInterview(
  id: string,
  interviewSessionId: string,
): Promise<CalendlyBooking | null> {
  const res = await platformFetch<{ booking: CalendlyBooking }>(
    `${BASE}/bookings/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ action: 'linkInterview', interviewSessionId }),
    },
  );
  return res?.booking ?? null;
}

/** Mark a past booking's attendance outcome (feeds the insights no-show rate). */
export async function markBookingAttendance(
  id: string,
  outcome: 'completed' | 'no_show',
): Promise<boolean> {
  const res = await platformFetch<{ status: string }>(
    `${BASE}/bookings/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ action: outcome === 'no_show' ? 'noShow' : 'complete' }),
    },
  );
  return res?.status === outcome;
}

// ---------------------------------------------------------------------------
// Owner: analytics
// ---------------------------------------------------------------------------

interface CalendlyStats {
  total: number;
  confirmed: number;
  canceled: number;
  completed: number;
  noShow: number;
  upcoming: number;
  last30: number;
}

interface CalendlyDayCount {
  day: string;
  count: number;
}

export interface CalendlyAnalytics {
  stats: CalendlyStats;
  daily: CalendlyDayCount[];
}

/**
 * Owner booking analytics. Resolves `null` when the request fails, so callers
 * can distinguish "load failed" from "no bookings yet" — coalescing to zeroed
 * stats here would render a 500 as an empty account.
 */
export async function getAnalytics(): Promise<CalendlyAnalytics | null> {
  // The daily trend is bucketed in this zone so it agrees with the viewer's calendar.
  let tz = 'UTC';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    // Keep UTC.
  }
  return platformFetch<CalendlyAnalytics>(`${BASE}/analytics?tz=${encodeURIComponent(tz)}`);
}

/** Absolute URL of a booking's downloadable .ics (public, manage-token gated). */
export function bookingIcsUrl(manageToken: string): string {
  return `${apiServerHttpBase()}${BASE}/manage/${encodeURIComponent(manageToken)}/calendar.ics`;
}

// ---------------------------------------------------------------------------
// Public: booking (token is the credential)
// ---------------------------------------------------------------------------

/**
 * Load result for the invitee-facing booking surfaces. `ok: true, data: null`
 * is a genuinely dead link (404/410); `ok: false` is a transport/server failure
 * the invitee can retry — flattening the two painted network blips as dead links.
 */
export type CalendlyPublicLoad<T> = { ok: true; data: T | null } | { ok: false };

export async function fetchPublicEventType(
  token: string,
): Promise<CalendlyPublicLoad<CalendlyPublicEventType>> {
  const res = await platformFetchResult<{ eventType: CalendlyPublicEventType }>(
    `${BASE}/book/${encodeURIComponent(token)}`,
    { auth: false },
  );
  if (res.ok) return { ok: true, data: res.data?.eventType ?? null };
  if (res.status === 404 || res.status === 410) return { ok: true, data: null };
  return { ok: false };
}

/** Public free slots. `null` means the load failed; no slots means no open times. */
export async function fetchPublicSlots(
  token: string,
  from: string,
  to: string,
): Promise<CalendlySlotPage | null> {
  const qs = new URLSearchParams({ from, to }).toString();
  const res = await platformFetchResult<SlotPageBody>(
    `${BASE}/book/${encodeURIComponent(token)}/slots?${qs}`,
    { auth: false },
  );
  return res.ok ? slotPage(res.data) : null;
}

export async function reserveSlot(
  token: string,
  input: CalendlyReserveInput,
): Promise<CalendlyWriteResult<CalendlyReservedBooking>> {
  // The status says whether the time was taken (409) or the details were
  // refused (400): only the first should send the invitee back to the calendar.
  const res = await platformFetchResult<{ booking: CalendlyReservedBooking }>(
    `${BASE}/book/${encodeURIComponent(token)}/reserve`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  if (!res.data?.booking) return { ok: false, error: 'Unexpected response' };
  return { ok: true, data: res.data.booking };
}

// ---------------------------------------------------------------------------
// Public: manage an existing booking (cancel / reschedule)
// ---------------------------------------------------------------------------

export async function fetchManageBooking(
  manageToken: string,
): Promise<CalendlyPublicLoad<CalendlyManageView>> {
  const res = await platformFetchResult<CalendlyManageView>(
    `${BASE}/manage/${encodeURIComponent(manageToken)}`,
    { auth: false },
  );
  if (res.ok) return { ok: true, data: res.data };
  if (res.status === 404 || res.status === 410) return { ok: true, data: null };
  return { ok: false };
}

/** Reschedule slots. `null` means the load failed; no slots means no open times. */
export async function fetchManageSlots(
  manageToken: string,
  from: string,
  to: string,
): Promise<CalendlySlotPage | null> {
  const qs = new URLSearchParams({ from, to }).toString();
  const res = await platformFetchResult<SlotPageBody>(
    `${BASE}/manage/${encodeURIComponent(manageToken)}/slots?${qs}`,
    { auth: false },
  );
  return res.ok ? slotPage(res.data) : null;
}

export async function cancelBookingByToken(manageToken: string): Promise<boolean> {
  const res = await platformFetch<{ canceled: boolean }>(
    `${BASE}/manage/${encodeURIComponent(manageToken)}/cancel`,
    { method: 'POST', auth: false },
  );
  return Boolean(res?.canceled);
}

export async function rescheduleBookingByToken(
  manageToken: string,
  startsAt: string,
): Promise<CalendlyWriteResult<CalendlyReservedBooking>> {
  const res = await platformAuthRequest<{ booking: CalendlyReservedBooking }>(
    `${BASE}/manage/${encodeURIComponent(manageToken)}/reschedule`,
    { method: 'POST', body: JSON.stringify({ startsAt }) },
  );
  if (!res.ok) return res;
  if (!res.data?.booking) return { ok: false, error: 'Unexpected response' };
  return { ok: true, data: res.data.booking };
}
