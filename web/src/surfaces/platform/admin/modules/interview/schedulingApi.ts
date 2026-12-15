import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';

export type AdminBookingStatus = 'confirmed' | 'canceled' | 'completed' | 'no_show';

export type AdminBooking = {
  id: string;
  eventTypeId: string;
  eventTitle: string;
  ownerProfileId: string;
  ownerName: string;
  ownerEmail: string;
  startsAt: string;
  endsAt: string;
  inviteeName: string;
  inviteeEmail: string;
  inviteeTimezone: string;
  status: AdminBookingStatus;
  interviewSessionId: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminEventType = {
  id: string;
  ownerProfileId: string;
  ownerName: string;
  ownerEmail: string;
  linkEnabled: boolean;
  status: 'active' | 'archived';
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
  kind: 'meeting' | 'interview';
  createdAt: string;
  updatedAt: string;
};

export type AvailabilityRule = {
  id?: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
};

type AvailabilityOverride = {
  id: string;
  onDate: string;
  available: boolean;
  startMinute: number | null;
  endMinute: number | null;
};

export type AdminAvailability = {
  rules: AvailabilityRule[];
  overrides: AvailabilityOverride[];
};

function searchParams(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query;
}

export async function listAdminBookings(params: {
  query?: string;
  status?: AdminBookingStatus;
  ownerProfileId?: string;
  eventTypeId?: string;
  from?: string;
  to?: string;
  start: number;
  end: number;
}): Promise<{ rows: AdminBooking[]; total: number }> {
  const query = searchParams({
    q: params.query,
    status: params.status,
    owner_profile_id: params.ownerProfileId,
    event_type_id: params.eventTypeId,
    from: params.from,
    to: params.to,
    _start: params.start,
    _end: params.end,
  });
  const result = await platformFetchStatus<{ rows: AdminBooking[]; total: number }>(
    `/api/admin/scheduling/bookings?${query}`,
  );
  if (!result.ok) throw new Error(result.error);
  return { rows: result.data.rows ?? [], total: result.data.total ?? 0 };
}

export function runAdminBookingAction(
  id: string,
  body: {
    action: 'cancel' | 'complete' | 'no_show' | 'reschedule';
    reason: string;
    startsAt?: string;
  },
) {
  return platformAuthRequest<{ booking: AdminBooking }>(
    `/api/admin/scheduling/bookings/${encodeURIComponent(id)}/actions`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}

export async function listAdminEventTypes(params: {
  query?: string;
  status?: 'active' | 'archived';
  ownerProfileId?: string;
  start: number;
  end: number;
}): Promise<{ rows: AdminEventType[]; total: number }> {
  const query = searchParams({
    q: params.query,
    status: params.status,
    owner_profile_id: params.ownerProfileId,
    _start: params.start,
    _end: params.end,
  });
  const result = await platformFetchStatus<{ rows: AdminEventType[]; total: number }>(
    `/api/admin/scheduling/event-types?${query}`,
  );
  if (!result.ok) throw new Error(result.error);
  return { rows: result.data.rows ?? [], total: result.data.total ?? 0 };
}

export type AdminEventTypeInput = {
  ownerProfileId?: string;
  reason: string;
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
  kind: 'meeting' | 'interview';
  linkEnabled: boolean;
  status: 'active' | 'archived';
};

export function createAdminEventType(input: AdminEventTypeInput) {
  return platformAuthRequest<{ eventType: AdminEventType }>('/api/admin/scheduling/event-types', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * A field-level PATCH: only the keys present are written. The server reads the
 * patch's shape — one that only disables the link and/or archives the event
 * type stays open during an Interview freeze — so callers send what changed,
 * never the whole form.
 */
export type AdminEventTypePatch = Partial<
  Omit<AdminEventTypeInput, 'ownerProfileId' | 'reason'>
> & {
  reason: string;
};

export function updateAdminEventType(id: string, input: AdminEventTypePatch) {
  return platformAuthRequest<{ eventType: AdminEventType }>(
    `/api/admin/scheduling/event-types/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export async function getAdminAvailability(ownerProfileId: string): Promise<AdminAvailability> {
  const query = searchParams({ owner_profile_id: ownerProfileId });
  const result = await platformFetchStatus<AdminAvailability>(
    `/api/admin/scheduling/availability?${query}`,
  );
  if (!result.ok) throw new Error(result.error);
  return { rules: result.data.rules ?? [], overrides: result.data.overrides ?? [] };
}

/**
 * `expectedRules` are the rules the panel loaded; the server refuses (409) a
 * save over rules the host or another admin changed since, rather than
 * silently erasing their slots.
 */
export function replaceAdminAvailability(
  ownerProfileId: string,
  rules: AvailabilityRule[],
  reason: string,
  expectedRules?: AvailabilityRule[],
) {
  return platformAuthRequest<AdminAvailability>('/api/admin/scheduling/availability', {
    method: 'PUT',
    body: JSON.stringify({
      ownerProfileId,
      rules,
      reason,
      ...(expectedRules ? { expectedRules } : {}),
    }),
  });
}

export function upsertAdminAvailabilityOverride(
  ownerProfileId: string,
  override: {
    onDate: string;
    available: boolean;
    startMinute?: number;
    endMinute?: number;
  },
  reason: string,
) {
  return platformAuthRequest<AdminAvailability>('/api/admin/scheduling/availability/overrides', {
    method: 'POST',
    body: JSON.stringify({ ownerProfileId, ...override, reason }),
  });
}

export function deleteAdminAvailabilityOverride(
  ownerProfileId: string,
  overrideId: string,
  reason: string,
) {
  return platformAuthRequest<AdminAvailability>(
    `/api/admin/scheduling/availability/overrides/${encodeURIComponent(overrideId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ ownerProfileId, reason }),
    },
  );
}
