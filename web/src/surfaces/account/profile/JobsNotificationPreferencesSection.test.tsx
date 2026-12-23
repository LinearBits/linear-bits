/** @vitest-environment happy-dom */
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
  profile: { id: 'p1' } as { id: string } | null,
}));
const platformFetchStatus = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth }));
vi.mock('@linearbits/shared/api/client', () => ({ platformFetchStatus }));

import { JobsNotificationPreferencesSection } from './JobsNotificationPreferencesSection';

const ROWS = [
  {
    workspace: 'candidate',
    event: 'reply',
    channel: 'email',
    cadence: 'immediate',
    enabled: true,
    timezone: 'America/Chicago',
  },
  {
    workspace: 'candidate',
    event: 'job_match',
    channel: 'email',
    cadence: 'daily',
    enabled: true,
    timezone: 'America/Chicago',
  },
];

describe('JobsNotificationPreferencesSection', () => {
  beforeEach(() => {
    platformFetchStatus.mockReset();
    auth.profile = { id: 'p1' };
  });
  afterEach(cleanup);

  it('saves a changed cadence with the shared timezone and no null quiet hours', async () => {
    platformFetchStatus
      .mockResolvedValueOnce({ ok: true, data: { preferences: ROWS } })
      .mockImplementationOnce(async (_path: string, init: RequestInit) => ({
        ok: true,
        data: JSON.parse(String(init.body)),
      }));
    render(<JobsNotificationPreferencesSection />);

    const select = await screen.findByLabelText('New matching roles, Email');
    const save = screen.getByRole('button', { name: 'Save job-search notifications' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'off' } });
    fireEvent.click(save);

    await waitFor(() => expect(platformFetchStatus).toHaveBeenCalledTimes(2));
    const [path, init] = platformFetchStatus.mock.calls[1]!;
    expect(path).toBe('/api/jobs/notifications/preferences');
    expect(init.method).toBe('PUT');
    const sent = JSON.parse(String(init.body)).preferences;
    expect(sent[1]).toMatchObject({ event: 'job_match', cadence: 'off', enabled: false });
    expect(sent[1]).not.toHaveProperty('quietHoursStart');
    expect(await screen.findByText('Job-search notifications saved.')).toBeTruthy();
  });

  it('explains invalid time zone and missing quiet-hour boundaries before saving', async () => {
    platformFetchStatus.mockResolvedValueOnce({ ok: true, data: { preferences: ROWS } });
    render(<JobsNotificationPreferencesSection />);
    const zone = await screen.findByRole('textbox', { name: 'Time zone' });
    fireEvent.change(zone, { target: { value: 'Mars/Olympus' } });
    expect(zone.getAttribute('aria-describedby')).toBe(screen.getByText(/Use a time zone like/).id);
    fireEvent.change(zone, { target: { value: 'UTC' } });
    fireEvent.click(screen.getByText('Hold notifications overnight'));
    const start = screen.getByLabelText('Quiet hours start');
    fireEvent.change(start, { target: { value: '' } });
    expect(start.getAttribute('aria-invalid')).toBe('true');
    expect(start.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    expect(
      screen
        .getByRole('button', { name: 'Save job-search notifications' })
        .hasAttribute('disabled'),
    ).toBe(true);
    expect(platformFetchStatus).toHaveBeenCalledTimes(1);
  });

  it('offers a retry when the preferences cannot be read', async () => {
    platformFetchStatus
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' })
      .mockResolvedValueOnce({ ok: true, data: { preferences: ROWS } });
    render(<JobsNotificationPreferencesSection />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Employer replies, Email')).toBeTruthy();
  });

  it('asks a signed-out viewer to sign in and reads nothing', () => {
    auth.profile = null;
    render(<JobsNotificationPreferencesSection />);
    expect(screen.getByText('Sign in to manage these notifications.')).toBeTruthy();
    expect(platformFetchStatus).not.toHaveBeenCalled();
  });

  it('renders a friendly label for ai_apply_needs_you and in_progress_reminder', async () => {
    platformFetchStatus.mockResolvedValueOnce({
      ok: true,
      data: {
        preferences: [
          {
            workspace: 'candidate',
            event: 'ai_apply_needs_you',
            channel: 'email',
            cadence: 'immediate',
            enabled: true,
            timezone: 'America/Chicago',
          },
          {
            workspace: 'candidate',
            event: 'in_progress_reminder',
            channel: 'email',
            cadence: 'daily',
            enabled: true,
            timezone: 'America/Chicago',
          },
        ],
      },
    });
    render(<JobsNotificationPreferencesSection />);
    expect(await screen.findByLabelText('AI Apply needs your attention, Email')).toBeTruthy();
    expect(screen.getByLabelText('Incomplete applications, Email')).toBeTruthy();
    expect(screen.queryByText('ai_apply_needs_you')).toBeNull();
    expect(screen.queryByText('in_progress_reminder')).toBeNull();
  });

  it('keeps an unsaved choice when the session refreshes and forgets old answers on return', async () => {
    platformFetchStatus.mockResolvedValue({ ok: true, data: { preferences: ROWS } });
    const view = render(<JobsNotificationPreferencesSection />);
    const select = await screen.findByLabelText('New matching roles, Email');
    fireEvent.change(select, { target: { value: 'off' } });
    await act(async () => {
      currentAppRuntime().refreshAccountState();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect((select as HTMLSelectElement).value).toBe('off');
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 5));
    render(<JobsNotificationPreferencesSection />);
    expect(screen.queryByLabelText('New matching roles, Email')).toBeNull();
    await screen.findByLabelText('New matching roles, Email');
  });
});
