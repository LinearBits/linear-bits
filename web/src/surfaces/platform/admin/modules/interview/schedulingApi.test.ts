import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  deleteAdminAvailabilityOverride,
  listAdminBookings,
  listAdminEventTypes,
  replaceAdminAvailability,
  runAdminBookingAction,
  upsertAdminAvailabilityOverride,
} from './schedulingApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

describe('schedulingApi', () => {
  beforeEach(() => {
    vi.mocked(platformAuthRequest).mockReset();
    vi.mocked(platformFetchStatus).mockReset();
  });

  it('uses the purpose-built booking filters', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0 },
    });
    await listAdminBookings({
      query: 'ada',
      status: 'confirmed',
      ownerProfileId: 'owner-1',
      start: 25,
      end: 50,
    });
    expect(platformFetchStatus).toHaveBeenCalledWith(
      '/api/admin/scheduling/bookings?q=ada&status=confirmed&owner_profile_id=owner-1&_start=25&_end=50',
    );
  });

  it('never sends lifecycle mutations through raw resources', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: { id: 'booking-1' } },
    });
    await runAdminBookingAction('booking-1', {
      action: 'reschedule',
      reason: 'Customer requested a new slot',
      startsAt: '2026-08-20T16:00:00.000Z',
    });
    expect(platformAuthRequest).toHaveBeenCalledWith(
      '/api/admin/scheduling/bookings/booking-1/actions',
      {
        method: 'POST',
        body: JSON.stringify({
          action: 'reschedule',
          reason: 'Customer requested a new slot',
          startsAt: '2026-08-20T16:00:00.000Z',
        }),
      },
    );
  });

  it('keeps event types and availability on scheduling endpoints', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0 },
    });
    await listAdminEventTypes({ status: 'archived', start: 0, end: 100 });
    expect(platformFetchStatus).toHaveBeenCalledWith(
      '/api/admin/scheduling/event-types?status=archived&_start=0&_end=100',
    );

    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rules: [], overrides: [] },
    });
    await replaceAdminAvailability(
      'owner-1',
      [{ dayOfWeek: 1, startMinute: 540, endMinute: 1020 }],
      'Support correction',
    );
    expect(platformAuthRequest).toHaveBeenCalledWith('/api/admin/scheduling/availability', {
      method: 'PUT',
      body: JSON.stringify({
        ownerProfileId: 'owner-1',
        rules: [{ dayOfWeek: 1, startMinute: 540, endMinute: 1020 }],
        reason: 'Support correction',
      }),
    });

    await upsertAdminAvailabilityOverride(
      'owner-1',
      { onDate: '2026-08-25', available: false },
      'Owner is away',
    );
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/scheduling/availability/overrides',
      {
        method: 'POST',
        body: JSON.stringify({
          ownerProfileId: 'owner-1',
          onDate: '2026-08-25',
          available: false,
          reason: 'Owner is away',
        }),
      },
    );

    await deleteAdminAvailabilityOverride('owner-1', 'override-1', 'Exception removed');
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/scheduling/availability/overrides/override-1',
      {
        method: 'DELETE',
        body: JSON.stringify({ ownerProfileId: 'owner-1', reason: 'Exception removed' }),
      },
    );
  });
});
