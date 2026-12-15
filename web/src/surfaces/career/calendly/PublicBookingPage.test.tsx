/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const {
  mockEvent,
  mockSlots,
  mockReserve,
  mockManageBooking,
  mockManageSlots,
  mockCancel,
  mockReschedule,
} = vi.hoisted(() => ({
  mockEvent: vi.fn(),
  mockSlots: vi.fn(),
  mockReserve: vi.fn(),
  mockManageBooking: vi.fn(),
  mockManageSlots: vi.fn(),
  mockCancel: vi.fn(),
  mockReschedule: vi.fn(),
}));

const { mockIcsUrl } = vi.hoisted(() => ({
  mockIcsUrl: (token: string) => `https://api.test/api/calendly/manage/${token}/calendar.ics`,
}));

vi.mock('@/platform/api/calendlyApi', () => ({
  fetchPublicEventType: mockEvent,
  fetchPublicSlots: mockSlots,
  reserveSlot: mockReserve,
  fetchManageBooking: mockManageBooking,
  fetchManageSlots: mockManageSlots,
  cancelBookingByToken: mockCancel,
  rescheduleBookingByToken: mockReschedule,
  bookingIcsUrl: mockIcsUrl,
}));
vi.mock('@/platform', () => ({ bookingIcsUrl: mockIcsUrl }));

import { PublicBookingPage } from './PublicBookingPage';

/** One slot window as the API returns it; `hasMore` marks a window cut at the server cap. */
const page = (slots: unknown[], hasMore = false) => ({ slots, hasMore });

describe('PublicBookingPage — book flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.classList.remove('dark');
    window.history.pushState({}, '', '/book/tok123');
    mockEvent.mockResolvedValue({
      ok: true,
      data: {
        title: 'Intro Call',
        description: 'Quick chat',
        durationMinutes: 30,
        timezone: 'UTC',
        location: '',
        color: '',
        ownerName: 'Ada',
      },
    });
    mockSlots.mockResolvedValue(
      page([{ startUtc: '2026-07-13T09:00:00Z', endUtc: '2026-07-13T09:30:00Z' }]),
    );
  });

  it('distinguishes repeated local times when daylight saving ends', async () => {
    mockEvent.mockResolvedValueOnce({
      ok: true,
      data: { title: 'Intro Call', durationMinutes: 30, timezone: 'America/New_York' },
    });
    mockSlots.mockResolvedValueOnce(
      page([
        { startUtc: '2026-11-01T05:00:00Z', endUtc: '2026-11-01T05:30:00Z' },
        { startUtc: '2026-11-01T06:00:00Z', endUtc: '2026-11-01T06:30:00Z' },
      ]),
    );
    mockReserve.mockResolvedValueOnce({
      ok: true,
      data: {
        id: 'b1',
        startsAt: '2026-11-01T06:00:00Z',
        endsAt: '2026-11-01T06:30:00Z',
        manageToken: 'mt1',
      },
    });

    render(<PublicBookingPage />);
    await screen.findByText('Intro Call');
    const timeZone = screen.queryByRole('combobox', { name: 'Time zone' });
    if (timeZone) fireEvent.change(timeZone, { target: { value: 'America/New_York' } });

    expect(await screen.findByRole('button', { name: /1:00.*(?:EDT|GMT-4)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /1:00.*(?:EST|GMT-5)/ }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });
    fireEvent.click(screen.getByText('Confirm booking'));

    expect(await screen.findByText("You're booked!")).toBeTruthy();
    expect(mockReserve).toHaveBeenCalledWith(
      'tok123',
      expect.objectContaining({
        startsAt: '2026-11-01T06:00:00Z',
      }),
    );
  });

  it('loads the event, reserves a slot, and confirms', async () => {
    mockReserve.mockResolvedValue({
      ok: true,
      data: {
        id: 'b1',
        startsAt: '2026-07-13T09:00:00Z',
        endsAt: '2026-07-13T09:30:00Z',
        manageToken: 'mt/1 ?',
        location: 'https://meet.example/private-room',
      },
    });

    render(<PublicBookingPage />);

    // Event details load.
    expect(await screen.findByText('Intro Call')).toBeTruthy();
    expect(mockEvent).toHaveBeenCalledWith('tok123');
    expect(screen.queryByText('Candidate Prep')).toBeNull();

    // A slot button appears (a time like "4:00 AM"); timezone-independent match.
    const slotButton = await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ });
    fireEvent.click(slotButton);

    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });

    fireEvent.click(screen.getByText('Confirm booking'));

    await waitFor(() => expect(mockReserve).toHaveBeenCalledTimes(1));
    const [token, payload] = mockReserve.mock.calls[0]!;
    expect(token).toBe('tok123');
    expect(payload).toMatchObject({ startsAt: '2026-07-13T09:00:00Z', email: 'grace@example.com' });

    const confirmation = await screen.findByRole('heading', { name: "You're booked!" });
    await waitFor(() => expect(document.activeElement).toBe(confirmation));

    // Confirmation offers add-to-calendar affordances (Google / Outlook / .ics).
    expect(screen.getByText('Add to calendar')).toBeTruthy();
    expect(screen.getByText('Google')).toBeTruthy();
    expect(screen.getByText('.ics')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Google' }).getAttribute('href')).toContain(
      encodeURIComponent('https://meet.example/private-room'),
    );
    expect(screen.getByRole('link', { name: 'Reschedule or cancel' }).getAttribute('href')).toMatch(
      /\/manage\/mt%2F1%20%3F$/,
    );
  });

  it('submits a selected slot only once when confirmation fires twice before rerender', async () => {
    mockReserve.mockImplementation(() => new Promise(() => {}));
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });

    const form = screen.getByText('Confirm booking').closest('form')!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(mockReserve).toHaveBeenCalledTimes(1);
  });

  it('keeps the picked time and the form when the server refuses a detail', async () => {
    mockReserve.mockResolvedValue({ ok: false, error: 'invalid phone', status: 400 });
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });
    fireEvent.click(screen.getByText('Confirm booking'));

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'invalid phone');
    // Still on the form, details intact, no slot reload: the time was never the problem.
    expect(screen.getByText('Confirm booking')).toBeTruthy();
    expect((screen.getByPlaceholderText('Your name') as HTMLInputElement).value).toBe(
      'Grace Hopper',
    );
    expect(mockSlots).toHaveBeenCalledTimes(1);
  });

  it('returns to the calendar and reloads times when the slot was taken', async () => {
    mockReserve.mockResolvedValue({ ok: false, error: 'slot no longer available', status: 409 });
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });
    fireEvent.click(screen.getByText('Confirm booking'));

    expect(await screen.findByText('slot no longer available')).toBeTruthy();
    expect(screen.queryByText('Confirm booking')).toBeNull();
    await waitFor(() => expect(mockSlots).toHaveBeenCalledTimes(2));
  });

  it('blocks a phone the scheduler would refuse before submitting', async () => {
    render(<PublicBookingPage />);
    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));
    fireEvent.change(screen.getByPlaceholderText('Your name'), {
      target: { value: 'Grace Hopper' },
    });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'grace@example.com' },
    });
    const phone = screen.getByPlaceholderText('+1…');
    fireEvent.change(phone, { target: { value: 'call me after 5' } });

    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/Enter at least 3 digits/)).toBeTruthy();
    expect(
      (screen.getByText('Confirm booking').closest('button') as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.change(phone, { target: { value: '+1 (555) 123-4567 ext 9' } });
    expect(phone.getAttribute('aria-invalid')).toBe('false');
    expect(screen.queryByText(/Enter at least 3 digits/)).toBeNull();
  });

  it('collects booking details with browser validation and privacy context', async () => {
    render(<PublicBookingPage />);
    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));

    const name = screen.getByPlaceholderText('Your name') as HTMLInputElement;
    const email = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const phone = screen.getByPlaceholderText('+1…') as HTMLInputElement;
    expect(name.required).toBe(true);
    expect(name.autocomplete).toBe('name');
    expect(email.required).toBe(true);
    expect(email.autocomplete).toBe('email');
    expect(phone.type).toBe('tel');
    expect(phone.autocomplete).toBe('tel');
    expect(screen.getByText(/shared with the host for this booking/i)).toBeTruthy();

    fireEvent.change(email, { target: { value: 'not-an-email' } });
    expect(screen.getByText('Enter a complete email address.')).toBeTruthy();
    expect(email.getAttribute('aria-invalid')).toBe('true');
  });

  it('prefills candidate details from URL search parameters', async () => {
    window.history.pushState(
      {},
      '',
      '/book/tok123?name=Alex%20Chen&email=alex%40example.com&phone=%2B15551234&notes=Ready%20to%20code',
    );
    render(<PublicBookingPage />);

    // Pick slot to reveal the booking form
    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));

    const nameInput = screen.getByPlaceholderText('Your name') as HTMLInputElement;
    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const phoneInput = screen.getByPlaceholderText('+1…') as HTMLInputElement;
    const notesInput = screen.getByPlaceholderText(
      'Anything to share before the meeting?',
    ) as HTMLTextAreaElement;

    expect(nameInput.value).toBe('Alex Chen');
    expect(emailInput.value).toBe('alex@example.com');
    expect(phoneInput.value).toBe('+15551234');
    expect(notesInput.value).toBe('Ready to code');

    // Confirm button is already enabled because valid name and email were prefilled
    const submit = screen.getByText('Confirm booking');
    expect((submit as HTMLButtonElement).disabled).toBe(false);
  });

  it('renders in embed mode and sets dark theme class', async () => {
    window.history.pushState({}, '', '/book/tok123?embed=1&theme=dark');
    render(<PublicBookingPage />);

    expect(await screen.findByText('Intro Call')).toBeTruthy();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.queryByRole('link', { name: 'LinearBits home' })).toBeNull();
  });

  /** Noon UTC keeps every slot on the same calendar day in any viewer timezone. */
  const noonSlot = (year: number, monthIndex: number, day: number) => ({
    startUtc: new Date(Date.UTC(year, monthIndex, day, 12)).toISOString(),
    endUtc: new Date(Date.UTC(year, monthIndex, day, 12, 30)).toISOString(),
  });

  it('makes only days with open times selectable on a month calendar', async () => {
    mockSlots.mockResolvedValue(
      page([
        ...Array.from({ length: 16 }, (_, day) => noonSlot(2026, 6, 1 + day)),
        noonSlot(2026, 8, 2),
      ]),
    );
    render(<PublicBookingPage />);

    await screen.findByText('Intro Call');
    const dateGroup = screen.getByRole('group', { name: 'Available dates' });
    const days = within(dateGroup).getAllByRole('button');
    // Sixteen open July days; every other cell is plain text, not a dead button.
    expect(days).toHaveLength(16);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByText(/July 2026/)).toBeTruthy();
    // The earliest open day is preselected and its times are listed.
    expect(days[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: /^Times on/ })).toBeTruthy();
    fireEvent.click(days[1]!);
    expect(days[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(days[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('pages through months only as far as there are open times', async () => {
    mockSlots.mockResolvedValue(page([noonSlot(2026, 6, 13), noonSlot(2026, 8, 2)]));
    render(<PublicBookingPage />);

    await screen.findByText('Intro Call');
    const previous = screen.getByRole('button', { name: 'Previous month' });
    const next = screen.getByRole('button', { name: 'Next month' });
    expect((previous as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(next);
    expect(await screen.findByText(/August 2026/)).toBeTruthy();
    expect(
      within(screen.getByRole('group', { name: 'Available dates' })).queryAllByRole('button'),
    ).toHaveLength(0);

    fireEvent.click(next);
    expect(await screen.findByText(/September 2026/)).toBeTruthy();
    expect((next as HTMLButtonElement).disabled).toBe(true);
    expect(
      within(screen.getByRole('group', { name: 'Available dates' })).getAllByRole('button'),
    ).toHaveLength(1);
  });

  it('reads the next window when the invitee pages past a capped one', async () => {
    const july = Array.from({ length: 31 }, (_, day) => noonSlot(2026, 6, 1 + day));
    // The server stopped at its cap partway through 1 August.
    mockSlots.mockResolvedValueOnce(page([...july, noonSlot(2026, 7, 1)], true));
    mockSlots.mockResolvedValueOnce(
      page([noonSlot(2026, 6, 31), noonSlot(2026, 7, 1), noonSlot(2026, 7, 5)]),
    );
    render(<PublicBookingPage />);

    await screen.findByText('Intro Call');
    const dates = () =>
      within(screen.getByRole('group', { name: 'Available dates' })).queryAllByRole('button');
    expect(dates()).toHaveLength(31);
    expect(mockSlots).toHaveBeenCalledTimes(1);

    // August was cut short, not booked: paging there reads on from 1 August.
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByText(/August 2026/)).toBeTruthy();
    await waitFor(() => expect(dates()).toHaveLength(2));
    expect(mockSlots).toHaveBeenCalledTimes(2);
    expect(mockSlots.mock.calls[1]![1]).toBe('2026-08-01');
    expect((screen.getByRole('button', { name: 'Next month' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    // The overlap between the windows is not listed twice.
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(dates()[30]!);
    expect(
      within(screen.getByRole('group', { name: /^Times on/ })).getAllByRole('button'),
    ).toHaveLength(1);
  });

  it('returns to the same day after choosing another time', async () => {
    mockSlots.mockResolvedValue(page([noonSlot(2026, 6, 13), noonSlot(2026, 6, 14)]));
    render(<PublicBookingPage />);

    await screen.findByText('Intro Call');
    const days = within(screen.getByRole('group', { name: 'Available dates' })).getAllByRole(
      'button',
    );
    fireEvent.click(days[1]!);
    const time = screen.getByRole('button', { name: /\d{1,2}:\d{2}/ });
    fireEvent.click(time);

    // The form replaces the picker…
    expect(screen.getByPlaceholderText('Your name')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Available dates' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));

    // …and going back lands on the day that was chosen, not the first one.
    fireEvent.click(screen.getByRole('button', { name: /Pick another time/ }));
    const back = within(screen.getByRole('group', { name: 'Available dates' })).getAllByRole(
      'button',
    );
    expect(back[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(back[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(time);
  });

  it('shows an unavailable state for a dead link', async () => {
    mockEvent.mockResolvedValueOnce({ ok: true, data: null });
    render(<PublicBookingPage />);
    expect(await screen.findByText('This link is unavailable')).toBeTruthy();
  });

  it('offers a retry when the event request fails', async () => {
    mockEvent.mockResolvedValueOnce({ ok: false });
    render(<PublicBookingPage />);

    expect(await screen.findByText('Couldn’t load this booking page')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Intro Call')).toBeTruthy();
    expect(mockEvent).toHaveBeenCalledTimes(2);
  });

  it('does not crash on a malformed encoded public token', async () => {
    window.history.replaceState({}, '', '/book/%E0%A4%A');
    render(<PublicBookingPage />);

    expect(await screen.findByText('Intro Call')).toBeTruthy();
    expect(mockEvent).toHaveBeenCalledWith('%E0%A4%A');
  });

  it('rejects a public token that decodes to an empty value', async () => {
    window.history.replaceState({}, '', '/book/%20');
    render(<PublicBookingPage />);

    expect(await screen.findByText('Invalid link')).toBeTruthy();
    expect(mockEvent).not.toHaveBeenCalled();
  });

  it.each(['/book/tok123/extra', '/manage/mt123/extra', '/book//tok123'])(
    'rejects malformed path %s instead of using its embedded credential',
    async (pathname) => {
      window.history.replaceState({}, '', pathname);
      render(<PublicBookingPage />);

      expect(await screen.findByText('Invalid link')).toBeTruthy();
      expect(mockEvent).not.toHaveBeenCalled();
      expect(mockManageBooking).not.toHaveBeenCalled();
    },
  );

  it('reloads the booking flow when browser history changes the public token', async () => {
    mockEvent.mockImplementation(async (token: string) => ({
      ok: true,
      data: {
        title: token === 'first' ? 'First event' : 'Second event',
        description: '',
        durationMinutes: 30,
        timezone: 'UTC',
        location: '',
        color: '',
        ownerName: 'Ada',
      },
    }));
    window.history.replaceState({}, '', '/book/first');
    render(<PublicBookingPage />);
    expect(await screen.findByText('First event')).toBeTruthy();

    act(() => {
      window.history.pushState({}, '', '/book/second');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(await screen.findByText('Second event')).toBeTruthy();
    expect(mockEvent).toHaveBeenLastCalledWith('second');
    expect(screen.queryByText('First event')).toBeNull();
  });

  it('renders interactive studio badge and candidate prep guidance for interview event types', async () => {
    mockEvent.mockResolvedValue({
      ok: true,
      data: {
        title: 'Senior Systems Screen',
        description: 'Deep dive into architecture',
        durationMinutes: 60,
        timezone: 'UTC',
        location: '',
        color: '',
        ownerName: 'Sarah Jenkins',
        kind: 'interview',
      },
    });

    render(<PublicBookingPage />);

    expect(await screen.findByText('Senior Systems Screen')).toBeTruthy();
    expect(screen.getByText('Sarah Jenkins')).toBeTruthy();
    expect(screen.getByText('Host')).toBeTruthy();
    expect(screen.getByText('Interactive Studio')).toBeTruthy();
    expect(screen.getByText('Candidate Prep')).toBeTruthy();
  });
});

/**
 * Relative to now, not a literal: a hardcoded date silently turned this booking
 * into a past one, and a past booking correctly hides the reschedule controls.
 */
function bookingWindow(offsetMs: number) {
  const start = new Date(Date.now() + offsetMs);
  return {
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 30 * 60_000).toISOString(),
  };
}

const HOUR = 60 * 60_000;

describe('PublicBookingPage — manage flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, '', '/manage/mt123');
    mockManageBooking.mockResolvedValue({
      ok: true,
      data: {
        booking: {
          id: 'b1',
          status: 'confirmed',
          ...bookingWindow(24 * HOUR),
          inviteeName: 'Grace Hopper',
          inviteeEmail: 'grace@example.com',
          inviteeNotes: '',
          inviteeTimezone: 'UTC',
          manageToken: 'mt123',
        },
        eventType: {
          title: 'Intro Call',
          description: '',
          durationMinutes: 30,
          timezone: 'UTC',
          location: '',
          color: '',
          ownerName: 'Ada',
        },
      },
    });
  });

  it('offers no reschedule or cancel on a meeting that already happened', async () => {
    mockManageBooking.mockResolvedValue({
      ok: true,
      data: {
        booking: {
          id: 'b1',
          status: 'confirmed',
          ...bookingWindow(-24 * HOUR),
          inviteeName: 'Grace Hopper',
          inviteeEmail: 'grace@example.com',
          inviteeNotes: '',
          inviteeTimezone: 'UTC',
          manageToken: 'mt123',
        },
        eventType: {
          title: 'Intro Call',
          description: '',
          durationMinutes: 30,
          timezone: 'UTC',
          location: '',
          color: '',
          ownerName: 'Ada',
        },
      },
    });

    render(<PublicBookingPage />);

    expect(await screen.findByText(/already taken place/i)).toBeTruthy();
    // Both actions are refused by the scheduler for a past booking; offering
    // them produced a bare API error with no explanation.
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull();
    expect(screen.getByRole('link', { name: '.ics' })).toBeTruthy();
  });

  it('keeps cancel and calendar actions when the booking page no longer allows rescheduling', async () => {
    mockManageBooking.mockResolvedValue({
      ok: true,
      data: {
        canReschedule: false,
        booking: {
          id: 'b1',
          status: 'confirmed',
          ...bookingWindow(24 * HOUR),
          inviteeName: 'Grace Hopper',
          inviteeEmail: 'grace@example.com',
          inviteeNotes: '',
          inviteeTimezone: 'UTC',
          manageToken: 'mt123',
        },
        eventType: {
          title: 'Intro Call',
          description: '',
          durationMinutes: 30,
          timezone: 'UTC',
          location: '',
          color: '',
          ownerName: 'Ada',
        },
      },
    });

    render(<PublicBookingPage />);

    expect(await screen.findByText(/booking page is no longer active/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '.ics' })).toBeTruthy();
  });

  it('shows the Reschedule button as busy while the new slots load', async () => {
    let releaseSlots: (window: unknown) => void = () => {};
    mockManageSlots.mockReturnValue(
      new Promise((resolve) => {
        releaseSlots = resolve;
      }),
    );

    render(<PublicBookingPage />);

    const rescheduleButton = await screen.findByRole('button', { name: 'Reschedule' });
    expect(rescheduleButton.getAttribute('aria-busy')).toBeNull();

    fireEvent.click(rescheduleButton);

    // Feedback has to land before the fetch resolves — otherwise the click reads as dead.
    await waitFor(() => expect(rescheduleButton.getAttribute('aria-busy')).toBe('true'));
    expect(rescheduleButton.getAttribute('aria-disabled')).toBe('true');

    releaseSlots(page([{ startUtc: '2026-07-14T09:00:00Z', endUtc: '2026-07-14T09:30:00Z' }]));
    expect(await screen.findByText('Pick a new time')).toBeTruthy();
  });

  it('announces a successful cancellation', async () => {
    mockCancel.mockResolvedValue(true);
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect((await screen.findByRole('status')).textContent).toContain('Booking canceled.');
  });

  it('sends only one cancellation when confirmation fires twice before rerender', async () => {
    mockCancel.mockImplementation(() => new Promise(() => {}));
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    const confirm = screen.getByRole('button', { name: 'Cancel booking' });
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it('sends only one reschedule when confirmation fires twice before rerender', async () => {
    mockManageSlots.mockResolvedValue(
      page([{ startUtc: '2026-07-14T09:00:00Z', endUtc: '2026-07-14T09:30:00Z' }]),
    );
    mockReschedule.mockImplementation(() => new Promise(() => {}));
    render(<PublicBookingPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }));
    expect(await screen.findByText('Pick a new time')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /\d{1,2}:\d{2}/ }));
    const confirm = screen.getByRole('button', { name: 'Confirm new time' });
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(mockReschedule).toHaveBeenCalledTimes(1);
  });
});
