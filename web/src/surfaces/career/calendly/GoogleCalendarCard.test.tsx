/**
 * @vitest-environment happy-dom
 */
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import type { GoogleCalendarConnection } from '@/platform/api/calendlyApi';

const api = vi.hoisted(() => ({
  getGoogleCalendar: vi.fn(),
  connectGoogleCalendar: vi.fn(),
  updateGoogleCalendar: vi.fn(),
  listGoogleCalendars: vi.fn(),
  disconnectGoogleCalendar: vi.fn(),
}));
vi.mock('@/platform/api/calendlyApi', () => api);

import { GoogleCalendarCard } from './GoogleCalendarCard';

const DISCONNECTED: GoogleCalendarConnection = {
  available: true,
  connected: false,
  accountEmail: '',
  status: '',
  checkConflicts: false,
  conflictCalendarIds: [],
  addBookings: false,
  writeCalendarId: '',
  lastError: '',
  connectedAt: null,
};

const CONNECTED: GoogleCalendarConnection = {
  ...DISCONNECTED,
  connected: true,
  accountEmail: 'owner@example.com',
  status: 'active',
  checkConflicts: true,
  conflictCalendarIds: ['primary'],
  addBookings: true,
  writeCalendarId: 'primary',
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
  api.listGoogleCalendars.mockResolvedValue({ ok: true, data: CALENDARS });
  window.history.replaceState(null, '', '/learn#scheduling/availability');
});

afterEach(() => {
  vi.restoreAllMocks();
  resetAccountSessionForTests();
});

describe('GoogleCalendarCard', () => {
  it('explains when the server has no Google client and nothing is connected', async () => {
    api.getGoogleCalendar.mockResolvedValue({ ...DISCONNECTED, available: false });
    render(<GoogleCalendarCard canWrite />);
    expect(await screen.findByText('Google Calendar is unavailable')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).toBeNull();
  });

  it('starts the connect round trip from the current scheduling page', async () => {
    api.getGoogleCalendar.mockResolvedValue(DISCONNECTED);
    api.connectGoogleCalendar.mockResolvedValue({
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
    render(<GoogleCalendarCard canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /connect google calendar/i }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'),
    );
    expect(api.connectGoogleCalendar).toHaveBeenCalledWith('/learn#scheduling/availability');
  });

  it('shows the return status from Google once and clears it from the URL', async () => {
    window.history.replaceState(
      null,
      '',
      '/learn?source=setup&googleCalendar=insufficient_scope#scheduling/availability',
    );
    api.getGoogleCalendar.mockResolvedValue(DISCONNECTED);
    // StrictMode runs state initializers twice; the message must survive that.
    render(
      <StrictMode>
        <GoogleCalendarCard canWrite />
      </StrictMode>,
    );
    expect((await screen.findByRole('status')).textContent).toMatch(/every permission/i);
    expect(window.location.search).toBe('?source=setup');
    expect(window.location.hash).toBe('#scheduling/calendars');
  });

  it('saves conflict calendars by reference, keeping the primary as "primary"', async () => {
    api.getGoogleCalendar.mockResolvedValue(CONNECTED);
    api.updateGoogleCalendar.mockImplementation(async (patch) => ({
      ok: true,
      data: { ...CONNECTED, ...patch },
    }));
    render(<GoogleCalendarCard canWrite />);
    const team = await screen.findByRole('checkbox', { name: /team/i });
    expect(
      (screen.getByRole('checkbox', { name: /me · primary/i }) as HTMLInputElement).checked,
    ).toBe(true);
    expect((team as HTMLInputElement).checked).toBe(false);
    await act(async () => {
      fireEvent.click(team);
    });
    expect(api.updateGoogleCalendar).toHaveBeenCalledWith({
      conflictCalendarIds: ['primary', 'team@group.calendar.google.com'],
    });
    expect((screen.getByRole('checkbox', { name: /team/i }) as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('only offers calendars the owner can write to for new bookings', async () => {
    api.getGoogleCalendar.mockResolvedValue(CONNECTED);
    render(<GoogleCalendarCard canWrite />);
    const select = await screen.findByRole('combobox', { name: /calendar to add bookings to/i });
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['Me (primary)']);
  });

  it('rolls a failed setting back and says so', async () => {
    api.getGoogleCalendar.mockResolvedValue(CONNECTED);
    api.updateGoogleCalendar.mockResolvedValue({
      ok: false,
      error: 'Google Calendar is not responding; try again',
    });
    render(<GoogleCalendarCard canWrite />);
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
    api.getGoogleCalendar.mockResolvedValue({
      ...CONNECTED,
      status: 'reauth_required',
      lastError: 'Google Calendar access was revoked or expired. Reconnect to keep syncing.',
    });
    api.disconnectGoogleCalendar.mockResolvedValue(true);
    render(<GoogleCalendarCard canWrite />);
    expect(await screen.findByText(/reconnect needed/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /reconnect/i })).toBeTruthy();
    expect(api.listGoogleCalendars).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^disconnect$/i }));
    expect(api.disconnectGoogleCalendar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^disconnect$/i }));
    });
    expect(api.disconnectGoogleCalendar).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: /connect google calendar/i })).toBeTruthy();
  });

  it('stays out of the way for guests', () => {
    const { container } = render(<GoogleCalendarCard canWrite={false} />);
    expect(container.textContent).toBe('');
    expect(api.getGoogleCalendar).not.toHaveBeenCalled();
  });

  it('blocks unsafe OAuth redirect URLs before calling window.location.assign (F038)', async () => {
    api.getGoogleCalendar.mockResolvedValue(DISCONNECTED);
    api.connectGoogleCalendar.mockResolvedValue({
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
    render(<GoogleCalendarCard canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /connect google calendar/i }));
    expect((await screen.findByRole('status')).textContent).toMatch(/could not be connected/i);
    expect(assign).not.toHaveBeenCalled();
  });

  it('resets calendar state and ignores stale responses when the account changes (F038)', async () => {
    let resolveFirst!: (value: GoogleCalendarConnection) => void;
    api.getGoogleCalendar
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ ...CONNECTED, accountEmail: 'second@example.com' });

    publishAccountSession({ id: 'user-a', anonymous: false });
    render(<GoogleCalendarCard canWrite />);
    await waitFor(() => expect(api.getGoogleCalendar).toHaveBeenCalledTimes(1));

    act(() => publishAccountSession({ id: 'user-b', anonymous: false }));

    expect(await screen.findByText(/Connected as second@example\.com/)).toBeTruthy();

    await act(async () => {
      resolveFirst({ ...CONNECTED, accountEmail: 'first@example.com' });
    });
    expect(screen.getByText(/Connected as second@example\.com/)).toBeTruthy();
    expect(screen.queryByText(/first@example\.com/)).toBeNull();
  });

  it('drops a pending notice and disconnect prompt when the account changes', async () => {
    api.getGoogleCalendar.mockResolvedValue(CONNECTED);
    publishAccountSession({ id: 'user-a', anonymous: false });
    render(<GoogleCalendarCard canWrite />);
    fireEvent.click(await screen.findByRole('button', { name: /^disconnect$/i }));
    expect(screen.getByText(/stop syncing/i)).toBeTruthy();

    act(() => publishAccountSession({ id: 'user-b', anonymous: false }));

    expect(await screen.findByText(/Connected as owner@example\.com/)).toBeTruthy();
    expect(screen.queryByText(/stop syncing/i)).toBeNull();
    expect(api.getGoogleCalendar).toHaveBeenCalledTimes(2);
  });
});
