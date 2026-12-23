/**
 * @vitest-environment happy-dom
 */
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import type { CalendarConnection } from '@/platform/api/calendlyApi';

const api = vi.hoisted(() => ({
  listCalendarConnections: vi.fn(),
  connectCalendar: vi.fn(),
  updateCalendarConnection: vi.fn(),
  listCalendarOptions: vi.fn(),
  disconnectCalendar: vi.fn(),
}));
vi.mock('@/platform/api/calendlyApi', () => api);

import { CalendarConnections } from './CalendarConnections';

const DISCONNECTED: CalendarConnection = {
  provider: 'google',
  name: 'Google Calendar',
  available: true,
  connected: false,
  accountEmail: '',
  status: '',
  checkConflicts: false,
  conflictCalendarIds: [],
  addBookings: false,
  writeCalendarId: '',
  syncAvailability: false,
  availabilityCalendarId: '',
  availabilityPending: false,
  availabilitySyncedAt: null,
  lastError: '',
  connectedAt: null,
};

const CONNECTED: CalendarConnection = {
  ...DISCONNECTED,
  connected: true,
  accountEmail: 'owner@example.com',
  status: 'active',
  checkConflicts: true,
  conflictCalendarIds: ['primary'],
  addBookings: true,
  writeCalendarId: 'primary',
  syncAvailability: true,
  availabilityCalendarId: 'primary',
  connectedAt: '2026-11-18T10:00:00Z',
};

const CALENDARS = [
  { id: 'owner@example.com', summary: 'Me', primary: true, canWrite: true, color: '#039be5' },
  {
    id: 'team@group.calendar.google.com',
    summary: 'Team',
    primary: false,
    canWrite: false,
    color: '',
  },
];

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  api.listCalendarOptions.mockResolvedValue({ ok: true, data: CALENDARS });
  window.history.replaceState(null, '', '/learn#scheduling/availability');
});

afterEach(() => {
  vi.restoreAllMocks();
  resetAccountSessionForTests();
});

describe('CalendarConnections', () => {
  it('explains when the server has no Google client and nothing is connected', async () => {
    api.listCalendarConnections.mockResolvedValue([{ ...DISCONNECTED, available: false }]);
    render(<CalendarConnections canWrite />);
    expect(await screen.findByText('Google Calendar is not set up on this server.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).toBeNull();
  });

  it('starts the connect round trip from the current scheduling page', async () => {
    api.listCalendarConnections.mockResolvedValue([DISCONNECTED]);
    api.connectCalendar.mockResolvedValue({
      ok: true,
      data: 'https://accounts.google.com/o/oauth2/v2/auth?x=1',
    });
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      href: 'http://localhost/learn#scheduling/availability',
      search: '',
      pathname: '/learn',
      hash: '#scheduling/availability',
      assign,
    } as unknown as Location);
    render(<CalendarConnections canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /connect google calendar/i }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'),
    );
    expect(api.connectCalendar).toHaveBeenCalledWith('google', '/learn#scheduling/availability');
  });

  it('shows the return status from Google once and clears it from the URL', async () => {
    window.history.replaceState(
      null,
      '',
      '/learn?source=setup&connection=google&connectionStatus=insufficient_scope#scheduling/availability',
    );
    api.listCalendarConnections.mockResolvedValue([DISCONNECTED]);
    // StrictMode runs state initializers twice; the message must survive that.
    render(
      <StrictMode>
        <CalendarConnections canWrite />
      </StrictMode>,
    );
    expect(await screen.findByText(/every permission/i)).toBeTruthy();
    expect(window.location.search).toBe('?source=setup');
    expect(window.location.hash).toBe('#scheduling/calendars');
  });

  it('saves conflict calendars by reference, keeping the primary as "primary"', async () => {
    api.listCalendarConnections.mockResolvedValue([CONNECTED]);
    api.updateCalendarConnection.mockImplementation(async (_provider, patch) => ({
      ok: true,
      data: { ...CONNECTED, ...patch },
    }));
    render(<CalendarConnections canWrite />);
    const team = await screen.findByRole('checkbox', { name: /team/i });
    expect(
      (screen.getByRole('checkbox', { name: /me · primary/i }) as HTMLInputElement).checked,
    ).toBe(true);
    expect((team as HTMLInputElement).checked).toBe(false);
    await act(async () => {
      fireEvent.click(team);
    });
    expect(api.updateCalendarConnection).toHaveBeenCalledWith('google', {
      conflictCalendarIds: ['primary', 'team@group.calendar.google.com'],
    });
    expect((screen.getByRole('checkbox', { name: /team/i }) as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('only offers calendars the owner can write to for new bookings', async () => {
    api.listCalendarConnections.mockResolvedValue([CONNECTED]);
    render(<CalendarConnections canWrite />);
    const select = await screen.findByRole('combobox', { name: /calendar to add bookings to/i });
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['Me (primary)']);
  });

  it('rolls a failed setting back and says so', async () => {
    api.listCalendarConnections.mockResolvedValue([CONNECTED]);
    api.updateCalendarConnection.mockResolvedValue({
      ok: false,
      error: 'Google Calendar is not responding; try again',
    });
    render(<CalendarConnections canWrite />);
    const add = await screen.findByRole('checkbox', { name: /add bookings to my calendar/i });
    await act(async () => {
      fireEvent.click(add);
    });
    expect(screen.getByRole('status').textContent).toMatch(/not responding/i);
    expect(
      (screen.getByRole('checkbox', { name: /add bookings to my calendar/i }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('asks before disconnecting and offers reconnect when Google revoked access', async () => {
    api.listCalendarConnections.mockResolvedValue([
      {
        ...CONNECTED,
        status: 'reauth_required',
        lastError: 'Access was revoked or expired. Reconnect to keep syncing.',
      },
    ]);
    api.disconnectCalendar.mockResolvedValue(true);
    render(<CalendarConnections canWrite />);
    expect(await screen.findByText(/reconnect needed/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /reconnect/i })).toBeTruthy();
    expect(api.listCalendarOptions).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^disconnect$/i }));
    expect(api.disconnectCalendar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^disconnect$/i }));
    });
    expect(api.disconnectCalendar).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: /connect google calendar/i })).toBeTruthy();
  });

  it('stays out of the way for guests', () => {
    const { container } = render(<CalendarConnections canWrite={false} />);
    expect(container.textContent).toBe('');
    expect(api.listCalendarConnections).not.toHaveBeenCalled();
  });

  it('blocks unsafe OAuth redirect URLs before calling window.location.assign (F038)', async () => {
    api.listCalendarConnections.mockResolvedValue([DISCONNECTED]);
    api.connectCalendar.mockResolvedValue({
      ok: true,
      data: 'https://accounts.google.com.evil.example/oauth',
    });
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      href: 'http://localhost/learn#scheduling/availability',
      search: '',
      pathname: '/learn',
      hash: '#scheduling/availability',
      assign,
    } as unknown as Location);
    render(<CalendarConnections canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /connect google calendar/i }));
    expect((await screen.findByRole('status')).textContent).toMatch(/could not be connected/i);
    expect(assign).not.toHaveBeenCalled();
  });

  it('resets calendar state and ignores stale responses when the account changes (F038)', async () => {
    let resolveFirst!: (value: CalendarConnection[]) => void;
    api.listCalendarConnections
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce([{ ...CONNECTED, accountEmail: 'second@example.com' }]);

    publishAccountSession({ id: 'user-a', anonymous: false });
    render(<CalendarConnections canWrite />);
    await waitFor(() => expect(api.listCalendarConnections).toHaveBeenCalledTimes(1));

    act(() => publishAccountSession({ id: 'user-b', anonymous: false }));

    expect(await screen.findByText(/Connected as second@example\.com/)).toBeTruthy();

    await act(async () => {
      resolveFirst([{ ...CONNECTED, accountEmail: 'first@example.com' }]);
    });
    expect(screen.getByText(/Connected as second@example\.com/)).toBeTruthy();
    expect(screen.queryByText(/first@example\.com/)).toBeNull();
  });

  it('drops a pending notice and disconnect prompt when the account changes', async () => {
    api.listCalendarConnections.mockResolvedValue([CONNECTED]);
    publishAccountSession({ id: 'user-a', anonymous: false });
    render(<CalendarConnections canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /^disconnect$/i }));
    expect(screen.getByText(/stop syncing/i)).toBeTruthy();

    act(() => publishAccountSession({ id: 'user-b', anonymous: false }));

    expect(await screen.findByText(/Connected as owner@example\.com/)).toBeTruthy();
    expect(screen.queryByText(/stop syncing/i)).toBeNull();
    expect(api.listCalendarConnections).toHaveBeenCalledTimes(2);
  });

  it('copies availability to a calendar the owner picks, or not at all', async () => {
    api.listCalendarConnections.mockResolvedValue([CONNECTED]);
    api.listCalendarOptions.mockResolvedValue({
      ok: true,
      data: [
        ...CALENDARS,
        { id: 'work@group.calendar.google.com', summary: 'Work', primary: false, canWrite: true },
      ],
    });
    api.updateCalendarConnection.mockImplementation(async (_provider, patch) => ({
      ok: true,
      data: { ...CONNECTED, ...patch },
    }));
    render(<CalendarConnections canWrite />);
    const picker = await screen.findByRole('combobox', { name: /show availability in/i });
    expect((picker as HTMLSelectElement).value).toBe('owner@example.com');
    await act(async () => {
      fireEvent.change(picker, { target: { value: 'work@group.calendar.google.com' } });
    });
    expect(api.updateCalendarConnection).toHaveBeenLastCalledWith('google', {
      availabilityCalendarId: 'work@group.calendar.google.com',
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: /show my availability/i }));
    });
    expect(api.updateCalendarConnection).toHaveBeenLastCalledWith('google', {
      syncAvailability: false,
    });
    expect(screen.queryByRole('combobox', { name: /show availability in/i })).toBeNull();
  });

  it('follows a pending copy until the calendar is up to date', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api.listCalendarConnections
        .mockResolvedValueOnce([{ ...CONNECTED, availabilityPending: true }])
        .mockResolvedValue([{ ...CONNECTED, availabilitySyncedAt: new Date().toISOString() }]);
      render(<CalendarConnections canWrite />);
      expect(await screen.findByText('Updating your calendar…')).toBeTruthy();
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(await screen.findByText(/up to date/i)).toBeTruthy();
      const reads = api.listCalendarConnections.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(api.listCalendarConnections).toHaveBeenCalledTimes(reads);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says why availability could not be copied', async () => {
    const lastError = 'The calendar refused your availability. Pick another calendar for it.';
    api.listCalendarConnections.mockResolvedValue([{ ...CONNECTED, lastError }]);
    render(<CalendarConnections canWrite />);
    expect(await screen.findByText(lastError)).toBeTruthy();
  });

  it('gives each provider its own card and only touches the one used', async () => {
    const other = { ...CONNECTED, provider: 'other', name: 'Other Calendar' };
    api.listCalendarConnections.mockResolvedValue([DISCONNECTED, other]);
    api.disconnectCalendar.mockResolvedValue(true);
    render(<CalendarConnections canWrite />);
    expect(await screen.findByRole('button', { name: /connect google calendar/i })).toBeTruthy();
    const card = within(screen.getByRole('region', { name: 'Other Calendar' }));
    fireEvent.click(card.getByRole('button', { name: /^disconnect$/i }));
    await act(async () => {
      fireEvent.click(card.getByRole('button', { name: /^disconnect$/i }));
    });
    expect(api.disconnectCalendar).toHaveBeenCalledWith('other');
    expect(card.getByRole('status').textContent).toBe('Other Calendar disconnected.');
    expect(api.listCalendarOptions).toHaveBeenCalledWith('other');
    expect(api.listCalendarOptions).not.toHaveBeenCalledWith('google');
  });

  it('hides a provider this server cannot connect when another one works', async () => {
    const other = { ...DISCONNECTED, provider: 'other', name: 'Other Calendar', available: false };
    api.listCalendarConnections.mockResolvedValue([DISCONNECTED, other]);
    render(<CalendarConnections canWrite />);
    expect(await screen.findByRole('region', { name: 'Google Calendar' })).toBeTruthy();
    expect(screen.queryByText(/other calendar/i)).toBeNull();
  });

  it('refuses a consent address for a provider it does not know', async () => {
    const other = { ...DISCONNECTED, provider: 'other', name: 'Other Calendar' };
    api.listCalendarConnections.mockResolvedValue([other]);
    api.connectCalendar.mockResolvedValue({ ok: true, data: 'https://accounts.google.com/auth' });
    render(<CalendarConnections canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /connect other calendar/i }));
    expect((await screen.findByRole('status')).textContent).toMatch(/could not be connected/i);
  });
});
