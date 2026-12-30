/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const {
  mockBookings,
  mockEventTypes,
  mockCreateInterview,
  mockLinkInterview,
  mockEnterCanvas,
  mockCancelBooking,
  mockAttendance,
  mockOpenUpgrade,
} = vi.hoisted(() => ({
  mockBookings: vi.fn(),
  mockEventTypes: vi.fn(),
  mockCreateInterview: vi.fn(),
  mockLinkInterview: vi.fn(),
  mockEnterCanvas: vi.fn(),
  mockCancelBooking: vi.fn(),
  mockAttendance: vi.fn(),
  mockOpenUpgrade: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({ enterCanvas: mockEnterCanvas }),
  useWorkspaceNavigation: () => ({ enterCanvas: mockEnterCanvas }),
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: mockOpenUpgrade }),
}));
vi.mock('@/platform', () => ({
  createInterviewSession: mockCreateInterview,
  bookingIcsUrl: (token: string) => `https://example.com/ics/${token}`,
}));
vi.mock('@/platform/api/calendlyApi', () => ({
  listBookings: mockBookings,
  listEventTypes: mockEventTypes,
  cancelBooking: mockCancelBooking,
  markBookingAttendance: mockAttendance,
  linkBookingToInterview: mockLinkInterview,
  bookingIcsUrl: (token: string) => `https://example.com/ics/${token}`,
}));

import { BookingsList } from './BookingsList';
import { nextBookingEnd } from './useBookingsList';
import { browserTimezone } from './calendlyUi';

function bookingPage(bookings: unknown[], hasMore = false) {
  return { bookings, hasMore };
}

function booking(index: number, startsAt = `2020-01-${String(index).padStart(2, '0')}T12:00:00Z`) {
  return {
    id: `booking-${index}`,
    eventTypeId: 'event-1',
    ownerProfileId: 'owner-1',
    bookerProfileId: '',
    startsAt,
    endsAt: startsAt,
    inviteeName: `Student ${index}`,
    inviteeEmail: `student${index}@example.com`,
    inviteePhone: '',
    inviteeNotes: '',
    inviteeTimezone: 'UTC',
    status: 'completed',
    manageToken: `manage-${index}`,
    jobId: '',
    applicationId: '',
    interviewSessionId: '',
    createdAt: startsAt,
    updatedAt: startsAt,
  };
}

const eventType = {
  id: 'event-1',
  title: 'Student interview',
  jobTitle: '',
  jobCompany: '',
};

describe('BookingsList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventTypes.mockResolvedValue([eventType]);
  });

  it('says when older bookings fall outside the listed set', async () => {
    mockBookings.mockResolvedValue(bookingPage([booking(1)], true));
    render(<BookingsList />);
    expect(await screen.findByText(/Showing your 500 most recent bookings/)).toBeTruthy();
  });

  it('keeps Completed and No-show mutually exclusive while one is in flight', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2020-01-01T12:00:00Z'), // already in the past
          status: 'confirmed',
        },
      ]),
    );
    let resolveAttendance!: (ok: boolean) => void;
    mockAttendance.mockReturnValue(new Promise((resolve) => (resolveAttendance = resolve)));
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(await screen.findByRole('button', { name: /Completed/ }));

    // The in-flight "Completed" call must not leave "No-show" clickable —
    // a stray click used to fire a second, conflicting mutation.
    expect(screen.getByRole('button', { name: /No-show/ }).hasAttribute('disabled')).toBe(true);

    resolveAttendance(true);
    // The "Completed" button's own text is present even while it's merely
    // loading, so this checks the actual state transition instead: once the
    // booking's status truly flips, the confirmed-and-past footer (Completed/
    // No-show buttons) disappears in favor of just the status badge.
    await waitFor(() => expect(screen.queryByRole('button', { name: /No-show/ })).toBeNull());
    expect(screen.getAllByText('Completed').length).toBeGreaterThan(0);
    expect(mockAttendance).toHaveBeenCalledTimes(1);
    expect(mockAttendance).toHaveBeenCalledWith('booking-1', 'completed');
  });

  it('sends only one attendance outcome when two actions fire before rerender', async () => {
    mockBookings.mockResolvedValue(bookingPage([{ ...booking(1), status: 'confirmed' }]));
    mockAttendance.mockImplementation(() => new Promise(() => {}));
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    const completed = screen.getByRole('button', { name: /Completed/ });
    const noShow = screen.getByRole('button', { name: /No-show/ });
    act(() => {
      fireEvent.click(completed);
      fireEvent.click(noShow);
    });

    expect(mockAttendance).toHaveBeenCalledTimes(1);
    expect(mockAttendance).toHaveBeenCalledWith('booking-1', 'completed');
  });

  it('waits until the meeting ends before offering attendance outcomes', async () => {
    const startsAt = new Date(Date.now() - 5 * 60_000).toISOString();
    const endsAt = new Date(Date.now() + 25 * 60_000).toISOString();
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, startsAt), endsAt, status: 'confirmed', inviteeName: 'In progress' },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));

    expect(screen.queryByRole('button', { name: /Completed/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /No-show/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Cancel booking/ })).toBeTruthy();
  });

  it('does not let a slow mutation on one booking freeze another booking once reopened', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2020-01-01T12:00:00Z'), status: 'confirmed', inviteeName: 'Booking A' },
        { ...booking(2, '2020-01-02T12:00:00Z'), status: 'confirmed', inviteeName: 'Booking B' },
      ]),
    );
    let resolveA!: (ok: boolean) => void;
    mockAttendance.mockReturnValueOnce(new Promise((resolve) => (resolveA = resolve)));
    render(<BookingsList />);

    // Start a slow "Completed" mutation on booking A, then close the sheet
    // and open a different booking (B) before A's request resolves.
    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(await screen.findByRole('button', { name: /Completed/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(await screen.findByTestId('booking-row-booking-2'));
    // A's still-pending request must not leave B's buttons stuck loading —
    // a shared (rather than per-booking) `pendingAction.kind` check used to
    // do exactly that.
    expect(screen.getByRole('button', { name: /Completed/ }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: /No-show/ }).hasAttribute('disabled')).toBe(false);

    resolveA(true);
    await waitFor(() => expect(mockAttendance).toHaveBeenCalledWith('booking-1', 'completed'));
  });

  it('keeps each booking visibly busy when two mutations are in flight', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1), status: 'confirmed', inviteeName: 'Booking A' },
        { ...booking(2), status: 'confirmed', inviteeName: 'Booking B' },
      ]),
    );
    let resolveA!: (ok: boolean) => void;
    let resolveB!: (ok: boolean) => void;
    mockAttendance
      .mockReturnValueOnce(new Promise((resolve) => (resolveA = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (resolveB = resolve)));
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(screen.getByRole('button', { name: /Completed/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByTestId('booking-row-booking-2'));
    fireEvent.click(screen.getByRole('button', { name: /No-show/ }));
    expect(screen.getByRole('button', { name: /Completed/ }).hasAttribute('disabled')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByTestId('booking-row-booking-1'));
    expect(screen.getByRole('button', { name: /Completed/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /No-show/ }).hasAttribute('disabled')).toBe(true);
    expect(mockAttendance).toHaveBeenCalledTimes(2);

    resolveA(true);
    resolveB(true);
  });

  it('paginates booking history with synchronized controls', async () => {
    mockBookings.mockResolvedValue(
      bookingPage(Array.from({ length: 10 }, (_, index) => booking(index + 1))),
    );
    render(<BookingsList />);

    expect(await screen.findByText('Student 10')).toBeTruthy();
    expect(screen.queryByText('Student 2')).toBeNull();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next past bookings page' }));
    expect(await screen.findByText('Student 2')).toBeTruthy();
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Next past bookings page' }).hasAttribute('disabled'),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Previous past bookings page' }));
    expect(await screen.findByText('Student 10')).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Previous past bookings page' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('confirms before cancelling an invitee’s meeting', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    mockCancelBooking.mockResolvedValue(true);
    render(<BookingsList />);

    // Opening the row's detail sheet is how every mutation is reached now.
    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));

    // One stray click used to cancel a confirmed meeting with no undo path.
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    expect(mockCancelBooking).not.toHaveBeenCalled();
    expect(screen.getByText('The invitee will be notified.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(mockCancelBooking).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancel Student 1' }));
    await waitFor(() => expect(mockCancelBooking).toHaveBeenCalledWith('booking-1'));
    // Appears twice — the row's badge and the still-open detail sheet's badge —
    // so an exact count still catches a badge leaking onto the wrong row.
    expect(await screen.findAllByText('Canceled')).toHaveLength(2);
  });

  it('does not claim a booking is linked when the linking request fails', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    mockCreateInterview.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'interview-1' },
    });
    mockLinkInterview.mockResolvedValue(null);
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(await screen.findByRole('button', { name: /Prep interview/ }));
    await waitFor(() =>
      expect(
        screen.getByText(
          'The interview was created, but the booking could not be linked. Try Prep interview again.',
        ),
      ).toBeTruthy(),
    );
    expect(screen.queryByText('Interview ready')).toBeNull();
    expect(mockEnterCanvas).not.toHaveBeenCalled();

    // Retrying links the interview already created instead of minting another.
    mockLinkInterview.mockResolvedValue({
      ...booking(1, '2099-01-01T12:00:00Z'),
      status: 'confirmed',
      interviewSessionId: 'interview-1',
    });
    fireEvent.click(screen.getByRole('button', { name: /Prep interview/ }));
    await waitFor(() => expect(mockEnterCanvas).toHaveBeenCalledTimes(1));
    expect(mockCreateInterview).toHaveBeenCalledTimes(1);
    expect(mockLinkInterview).toHaveBeenLastCalledWith('booking-1', 'interview-1');
    // The prep names the booking's board: launching it opens that board
    // instead of creating a second one the allowance refuses.
    expect(JSON.parse(localStorage.getItem('interview-studio-prep-v2') ?? '{}')).toMatchObject({
      sessionId: 'interview-1',
    });
  });

  it("opens a prepared booking's board, re-seeding the prep only when it names another", async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2099-01-01T12:00:00Z'),
          status: 'confirmed',
          interviewSessionId: 'interview-1',
        },
      ]),
    );
    localStorage.setItem(
      'interview-studio-prep-v2',
      JSON.stringify({ candidate: 'Someone else', sessionId: 'interview-9' }),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(await screen.findByRole('button', { name: /Open Studio/ }));
    expect(mockEnterCanvas).toHaveBeenCalledTimes(1);
    const prep = JSON.parse(localStorage.getItem('interview-studio-prep-v2') ?? '{}');
    expect(prep.sessionId).toBe('interview-1');
    expect(prep.candidate).toBe('');
    expect(mockCreateInterview).not.toHaveBeenCalled();
  });

  it('names a spent board allowance and prompts to upgrade instead of asking to retry', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    mockCreateInterview.mockResolvedValue({
      ok: false,
      status: 402,
      error: 'You have used 1 of 1 new boards.',
      usageLimit: { meter: 'interview_boards', limit: 1, used: 1 },
    });
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    fireEvent.click(await screen.findByRole('button', { name: /Prep interview/ }));
    expect(await screen.findByText('You have used 1 of 1 new boards.')).toBeTruthy();
    expect(mockOpenUpgrade).toHaveBeenCalledWith({
      source: 'bookings-prep-board-limit',
      planId: 'pro',
      title: 'Upgrade to Pro for more boards',
      lede: 'You have used 1 of 1 new boards.',
    });
    expect(screen.queryByText(/Couldn’t create the interview workspace/)).toBeNull();
    expect(mockLinkInterview).not.toHaveBeenCalled();
  });

  it('creates only one interview when Prep fires twice before rerender', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    mockCreateInterview.mockImplementation(() => new Promise(() => {}));
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    const prep = screen.getByRole('button', { name: /Prep interview/ });
    act(() => {
      fireEvent.click(prep);
      fireEvent.click(prep);
    });

    expect(mockCreateInterview).toHaveBeenCalledTimes(1);
  });

  it('opens a booking detail sheet and closes it on Escape', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2099-01-01T12:00:00Z'),
          status: 'confirmed',
          inviteePhone: '+15551234567',
        },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    expect(await screen.findByText('student1@example.com')).toBeTruthy();
    expect(screen.getByText('+15551234567')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('filters bookings by search query', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed', inviteeName: 'Ada Lovelace' },
        { ...booking(2, '2099-01-02T12:00:00Z'), status: 'confirmed', inviteeName: 'Grace Hopper' },
      ]),
    );
    render(<BookingsList />);

    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText('Grace Hopper')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search bookings' }), {
      target: { value: 'grace' },
    });
    expect(await screen.findByText('Grace Hopper')).toBeTruthy();
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
  });

  it('keeps a search-filtered-out booking’s detail sheet open', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed', inviteeName: 'Ada Lovelace' },
        { ...booking(2, '2099-01-02T12:00:00Z'), status: 'confirmed', inviteeName: 'Grace Hopper' },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    expect(await screen.findByText('student1@example.com')).toBeTruthy();

    // `selected` is looked up from the unfiltered booking list, so a search
    // that scrolls the open booking's row out of view must not also close
    // its sheet out from under the user.
    fireEvent.change(screen.getByRole('textbox', { name: 'Search bookings' }), {
      target: { value: 'grace' },
    });
    await waitFor(() => expect(screen.queryByTestId('booking-row-booking-1')).toBeNull());
    expect(screen.getByText('student1@example.com')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows a clearable empty state when a search matches nothing', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2099-01-01T12:00:00Z'), status: 'confirmed', inviteeName: 'Ada Lovelace' },
      ]),
    );
    render(<BookingsList />);

    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search bookings' }), {
      target: { value: 'nobody matches this' },
    });
    expect(await screen.findByText('No bookings match your search')).toBeTruthy();
    expect(screen.queryByText('Ada Lovelace')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Clear search' })[0]!);
    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
  });

  it('shows the invitee’s local time only when it actually differs from the owner’s', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2099-01-01T16:00:00Z'),
          status: 'confirmed',
          // Far enough from any plausible CI/dev machine timezone to reliably differ.
          inviteeTimezone: 'Pacific/Kiritimati',
        },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    expect(await screen.findByText(/sees/)).toBeTruthy();
  });

  it('does not show a redundant invitee-time line when timezones match', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2099-01-01T16:00:00Z'),
          status: 'confirmed',
          inviteeTimezone: browserTimezone(),
        },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    await screen.findByText('student1@example.com');
    expect(screen.queryByText(/sees/)).toBeNull();
  });

  it('does not show the invitee-time line for an invalid timezone string', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        {
          ...booking(1, '2099-01-01T16:00:00Z'),
          status: 'confirmed',
          inviteeTimezone: 'Not/AZone',
        },
      ]),
    );
    render(<BookingsList />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    await screen.findByText('student1@example.com');
    expect(screen.queryByText(/sees/)).toBeNull();
  });

  it('notifies the parent when a booking is opened', async () => {
    const onSelect = vi.fn();
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2020-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    render(<BookingsList onSelect={onSelect} />);

    fireEvent.click(await screen.findByTestId('booking-row-booking-1'));
    expect(onSelect).toHaveBeenCalledWith('booking-1');
  });

  it('opens the sheet from a selected booking id without a click', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, '2020-01-01T12:00:00Z'), status: 'confirmed' }]),
    );
    render(<BookingsList selectedId="booking-1" />);
    expect(await screen.findByText('student1@example.com')).toBeTruthy();
    expect(screen.getByTestId('booking-row-booking-1').getAttribute('aria-current')).toBe('true');
  });

  it('combines role and guest search with linked interviews and scoped counts', async () => {
    mockEventTypes.mockResolvedValue([{ ...eventType, jobTitle: 'Platform Engineer' }]);
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1), interviewSessionId: 'board-1' },
        { ...booking(2), status: 'canceled' },
      ]),
    );
    render(<BookingsList />);
    const search = await screen.findByLabelText('Search bookings');
    fireEvent.change(search, { target: { value: 'engineer Student' } });
    fireEvent.click(screen.getByRole('button', { name: 'Linked boards' }));
    expect(screen.getByRole('tab', { name: 'All (1)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Canceled (0)' })).toBeTruthy();
    expect(screen.queryByTestId('booking-row-booking-2')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Canceled (0)' }));
    expect(screen.getByText('No canceled bookings match these filters.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export bookings' })).toBeNull();
    fireEvent.change(search, { target: { value: 'unknown' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('tab', { name: 'All (2)' })).toBeTruthy();
    expect(screen.getByTestId('booking-row-booking-2')).toBeTruthy();
  });

  it('renders status filter tabs and offers a CSV export', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2020-01-01T12:00:00Z'), status: 'completed' },
        { ...booking(2, '2020-01-02T12:00:00Z'), status: 'canceled' },
      ]),
    );
    render(<BookingsList canWrite />);

    expect(await screen.findByRole('tab', { name: /All \(2\)/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Completed \(1\)/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Canceled \(1\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Export bookings' }));
    expect(screen.getByRole('menuitem', { name: 'Download CSV' })).toBeTruthy();

    // Clicking filter changes active tab
    fireEvent.click(screen.getByRole('tab', { name: /Completed \(1\)/ }));
    expect(screen.getByRole('tab', { name: /Completed \(1\)/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('returns to the first page when the past filter changes', async () => {
    mockBookings.mockResolvedValue(
      bookingPage([
        { ...booking(1, '2020-01-01T12:00:00Z'), status: 'completed' },
        ...Array.from({ length: 9 }, (_, index) => ({
          ...booking(index + 2, `2020-02-${String(index + 1).padStart(2, '0')}T12:00:00Z`),
          status: 'canceled' as const,
        })),
      ]),
    );
    render(<BookingsList />);
    expect(await screen.findByRole('tab', { name: /All \(10\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next past bookings page' }));
    expect(screen.getByTestId('booking-row-booking-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Completed \(1\)/ }));
    expect(screen.getByTestId('booking-row-booking-1')).toBeTruthy();
  });
});

describe('nextBookingEnd', () => {
  const at = (iso: string) => new Date(iso).getTime();

  it('returns the soonest end of a confirmed booking still running or ahead', () => {
    const now = at('2026-10-16T10:15:00Z');
    const rows = [
      {
        ...booking(1, '2026-10-16T10:00:00Z'),
        endsAt: '2026-10-16T10:30:00Z',
        status: 'confirmed',
      },
      {
        ...booking(2, '2026-10-16T11:00:00Z'),
        endsAt: '2026-10-16T11:30:00Z',
        status: 'confirmed',
      },
      { ...booking(3, '2026-10-16T10:00:00Z'), endsAt: '2026-10-16T10:20:00Z', status: 'canceled' },
      {
        ...booking(4, '2026-10-16T09:00:00Z'),
        endsAt: '2026-10-16T09:30:00Z',
        status: 'confirmed',
      },
    ] as unknown as Parameters<typeof nextBookingEnd>[0];
    expect(nextBookingEnd(rows, now)).toBe(at('2026-10-16T10:30:00Z'));
    expect(nextBookingEnd(rows, at('2026-10-16T12:00:00Z'))).toBeNull();
  });
});

describe('BookingsList clock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventTypes.mockResolvedValue([eventType]);
  });

  it('moves a meeting that ends while the list is open from Upcoming to Past', async () => {
    const start = new Date(Date.now() - 60_000).toISOString();
    const end = new Date(Date.now() + 300).toISOString();
    mockBookings.mockResolvedValue(
      bookingPage([{ ...booking(1, start), endsAt: end, status: 'confirmed' }]),
    );
    render(<BookingsList />);
    expect(await screen.findByRole('tab', { name: /Upcoming \(1\)/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('tab', { name: /Upcoming \(0\)/ })).toBeTruthy(), {
      timeout: 2000,
    });
  });
});
