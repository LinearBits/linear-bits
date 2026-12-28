import { cn } from '@linearbits/shared/ui/cn';
import type { AdminColumn } from '@admin/shell/AdminTable';
import type { AdminBooking, AdminBookingStatus } from './schedulingApi';
import { dateTimeLabel, statusTone } from './schedulingShared';

export const bookingKey = (row: AdminBooking) => row.id;

export function bookingColumns(
  onSelect: (id: string) => void,
): readonly AdminColumn<AdminBooking>[] {
  return [
    {
      id: 'event',
      header: 'Event',
      className: 'max-w-48',
      // The table leaves a click on a control inside the row to that control,
      // so the title selects on its own (mouse, Enter or Space).
      cell: (row) => (
        <>
          <button
            tabIndex={0}
            type="button"
            className="w-full truncate text-left font-semibold text-ink"
            onClick={() => onSelect(row.id)}
          >
            {row.eventTitle}
          </button>
          <span className="block truncate text-[10px] text-ink3">
            {row.ownerName || row.ownerEmail || row.ownerProfileId}
          </span>
        </>
      ),
    },
    {
      id: 'invitee',
      header: 'Invitee',
      className: 'max-w-40 truncate',
      cell: (row) => <span title={row.inviteeEmail}>{row.inviteeName || row.inviteeEmail}</span>,
    },
    {
      id: 'starts',
      header: 'Starts',
      className: 'whitespace-nowrap',
      cell: (row) => dateTimeLabel(row.startsAt),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <span className={cn('rounded border px-1.5 py-0.5 text-[10px]', statusTone(row.status))}>
          {row.status.replace('_', ' ')}
        </span>
      ),
    },
  ];
}

export type BookingLifecycleAction = 'cancel' | 'complete' | 'no_show' | 'reschedule';

export type PendingBookingAction = {
  booking: AdminBooking;
  action: BookingLifecycleAction;
};

export type BookingStartDraft = {
  bookingId: string;
  baseline: string;
  value: string;
};

/**
 * Confirm copy per lifecycle action.
 *
 * The dialog used to interpolate the raw enum, so cancelling a customer's
 * interview rendered the title "cancel booking?" and a confirm button labelled
 * "cancel" — directly beside `ConfirmDialog`'s own dismiss button, which is
 * always labelled "Cancel". Typed on the full union so a new action cannot fall
 * back to its raw token.
 */
export const BOOKING_ACTION_COPY: Record<
  BookingLifecycleAction,
  { title: string; confirm: string; description: string }
> = {
  cancel: {
    title: 'Cancel this booking?',
    confirm: 'Cancel booking',
    description:
      'The invitee is emailed a cancellation notice and the slot is released. The booking is locked during the transition and the operation is audited.',
  },
  reschedule: {
    title: 'Reschedule this booking?',
    confirm: 'Reschedule booking',
    description:
      'The invitee is emailed the new time. The booking is locked during the transition and the operation is audited.',
  },
  complete: {
    title: 'Mark this booking completed?',
    confirm: 'Mark completed',
    description:
      'Completed is a terminal attendance outcome. The booking is locked during the transition and the operation is audited.',
  },
  no_show: {
    title: 'Mark this booking a no show?',
    confirm: 'Mark no show',
    description:
      'No show is a terminal attendance outcome. The booking is locked during the transition and the operation is audited.',
  },
};

export const LIFECYCLE_LOCKED_NOTE = 'Only confirmed bookings can change.';

export type BookingListAction =
  | { kind: 'search'; query: string }
  | { kind: 'status'; status: '' | AdminBookingStatus }
  | { kind: 'page'; page: number }
  | { kind: 'refresh' };

export type BookingStatusFilter = {
  status: '' | AdminBookingStatus;
};

export type BookingActionFloor = {
  saved: AdminBooking;
};

function bookingMatchesStatusFilter(booking: AdminBooking, filter: BookingStatusFilter) {
  return !filter.status || booking.status === filter.status;
}

function hasGenuinelyNewerBooking(candidate: AdminBooking, saved: AdminBooking) {
  const candidateUpdatedAt = Date.parse(candidate.updatedAt);
  const savedUpdatedAt = Date.parse(saved.updatedAt);
  if (!Number.isFinite(candidateUpdatedAt)) return false;
  return !Number.isFinite(savedUpdatedAt) || candidateUpdatedAt > savedUpdatedAt;
}

function mergeBookingActionLifecycle(fetched: AdminBooking, saved: AdminBooking): AdminBooking {
  return {
    ...fetched,
    startsAt: saved.startsAt,
    endsAt: saved.endsAt,
    status: saved.status,
    updatedAt: saved.updatedAt,
  };
}

export function applyBookingToVisibleList(
  rows: AdminBooking[],
  total: number,
  booking: AdminBooking,
  filter: BookingStatusFilter,
) {
  const index = rows.findIndex((row) => row.id === booking.id);
  if (index < 0) return { rows, total };
  if (!bookingMatchesStatusFilter(booking, filter)) {
    return {
      rows: rows.filter((row) => row.id !== booking.id),
      total: Math.max(0, total - 1),
    };
  }
  const nextRows = [...rows];
  nextRows[index] = booking;
  return { rows: nextRows, total };
}

/**
 * A reload that raced an action can still carry the pre-action row. Each saved
 * action leaves a floor; a fetched row only replaces it when the server stamps
 * it genuinely newer.
 */
export function reconcileFetchedBookingFloors(
  rows: AdminBooking[],
  total: number,
  floors: ReadonlyMap<string, BookingActionFloor>,
  filter: BookingStatusFilter,
) {
  let next = { rows, total };
  const advancedFloors = new Map<string, BookingActionFloor>();
  for (const [bookingId, floor] of floors) {
    const fetched = next.rows.find((row) => row.id === bookingId);
    if (!fetched) continue;
    if (hasGenuinelyNewerBooking(fetched, floor.saved)) {
      advancedFloors.set(bookingId, { saved: fetched });
      continue;
    }
    const merged = mergeBookingActionLifecycle(fetched, floor.saved);
    next = applyBookingToVisibleList(next.rows, next.total, merged, filter);
    advancedFloors.set(bookingId, { saved: merged });
  }
  return { ...next, advancedFloors };
}
