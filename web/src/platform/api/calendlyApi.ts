import { apiServerHttpBase } from '@/lib/network/apiServer';
import { platformAuthRequest, platformFetch, platformFetchResult } from './platformClient';
import type { UsageLimitDenial } from './usageLimitApi';
import type {
  CalendarConnection,
  CalendarOption,
  CalendarSettingsPatch,
  CalendlyAnalytics,
  CalendlyAvailability,
  CalendlyBooking,
  CalendlyEventType,
  CalendlyEventTypeInput,
  CalendlyEventTypePatch,
  CalendlyManageView,
  CalendlyOverride,
  CalendlyOverrideInput,
  CalendlyPublicEventType,
  CalendlyPublicLoad,
  CalendlyReservedBooking,
  CalendlyReserveInput,
  CalendlyRuleInput,
  CalendlySlotPage,
  CalendlyWriteResult,
  SlotPageBody,
} from './calendlyTypes';

export type {
  CalendarConnection,
  CalendarOption,
  CalendarSettingsPatch,
  CalendlyAnalytics,
  CalendlyAvailability,
  CalendlyBooking,
  CalendlyBookingStatus,
  CalendlyEventKind,
  CalendlyEventType,
  CalendlyEventTypeInput,
  CalendlyEventTypePatch,
  CalendlyManageView,
  CalendlyOverride,
  CalendlyOverrideInput,
  CalendlyPublicEventType,
  CalendlyPublicLoad,
  CalendlyReservedBooking,
  CalendlyReserveInput,
  CalendlyRuleInput,
  CalendlySlot,
  CalendlySlotPage,
  CalendlyWriteResult,
} from './calendlyTypes';

/**
 * Platform REST client for the calendly scheduling domain (/api/calendly/*).
 * Owner routes ride the session cookie; public booking routes use the event
 * type's `publicToken` / a booking's `manageToken` as the credential.
 */

function slotPage(data: SlotPageBody): CalendlySlotPage {
  return { slots: data?.slots ?? [], hasMore: data?.hasMore === true };
}

const BASE = '/api/calendly';

// ---------------------------------------------------------------------------
// Owner: event types
// ---------------------------------------------------------------------------

/**
 * Owner event-type list. Returns `null` on transport/auth failure so callers can
 * show an error instead of a false "no links yet" empty state.
 */
export async function listEventTypes(): Promise<CalendlyEventType[] | null> {
  const res = await platformFetchResult<{ eventTypes: CalendlyEventType[] }>(`${BASE}/event-types`);
  return res.ok ? (res.data?.eventTypes ?? []) : null;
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
function bookingLinkLimitMessage(denial: Pick<UsageLimitDenial, 'limit' | 'minPlan'>): string {
  if (denial.limit <= 0) return 'Booking links need an upgrade on your plan.';
  const links = denial.limit === 1 ? 'link' : 'links';
  return `Your plan keeps ${denial.limit} active booking ${links}. Archive one${denial.minPlan ? ', or upgrade for more' : ' to add another'}.`;
}

export async function createEventType(
  input: CalendlyEventTypeInput,
): Promise<CalendlyEventType | null> {
  const res = await platformFetchResult<{ eventType: CalendlyEventType }>(`${BASE}/event-types`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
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
  return res?.eventType ?? null;
}

export async function deleteEventType(id: string): Promise<boolean> {
  const res = await platformFetch<{ deleted: boolean }>(
    `${BASE}/event-types/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  return Boolean(res?.deleted);
}

export async function rotateEventTypeToken(id: string): Promise<CalendlyEventType | null> {
  const res = await platformFetch<{ eventType: CalendlyEventType }>(
    `${BASE}/event-types/${encodeURIComponent(id)}/rotate-token`,
    { method: 'POST' },
  );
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
// Owner: calendar connections
// ---------------------------------------------------------------------------

const CONNECTIONS = `${BASE}/connections`;
const connectionPath = (provider: string) => `${CONNECTIONS}/${encodeURIComponent(provider)}`;

/** `null` when the read failed. */
export async function listCalendarConnections(): Promise<CalendarConnection[] | null> {
  const res = await platformFetchResult<{ connections: CalendarConnection[] }>(CONNECTIONS);
  return res.ok ? (res.data?.connections ?? null) : null;
}

/** Starts the provider's consent round trip and returns the address to send the owner to. */
export async function connectCalendar(
  provider: string,
  returnTo: string,
): Promise<CalendlyWriteResult<string>> {
  const res = await platformFetchResult<{ authorizationUrl: string }>(
    `${connectionPath(provider)}/connect`,
    { method: 'POST', body: JSON.stringify({ returnTo }) },
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  const url = res.data?.authorizationUrl ?? '';
  return url ? { ok: true, data: url } : { ok: false, error: 'No authorization URL returned' };
}

export async function updateCalendarConnection(
  provider: string,
  patch: CalendarSettingsPatch,
): Promise<CalendlyWriteResult<CalendarConnection>> {
  const res = await platformFetchResult<{ connection: CalendarConnection }>(
    connectionPath(provider),
    { method: 'PATCH', body: JSON.stringify(patch) },
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  return res.data?.connection
    ? { ok: true, data: res.data.connection }
    : { ok: false, error: 'Empty response' };
}

export async function listCalendarOptions(
  provider: string,
): Promise<CalendlyWriteResult<CalendarOption[]>> {
  const res = await platformFetchResult<{ calendars: CalendarOption[] }>(
    `${connectionPath(provider)}/calendars`,
  );
  if (!res.ok) return { ok: false, error: res.error, status: res.status };
  return { ok: true, data: res.data?.calendars ?? [] };
}

export async function disconnectCalendar(provider: string): Promise<boolean> {
  const res = await platformFetchResult<{ connection: CalendarConnection }>(
    connectionPath(provider),
    { method: 'DELETE' },
  );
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
