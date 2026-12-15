/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock('@/platform/api/learningRemindersApi', () => ({
  getLearningReminderPreferences: api.get,
  putLearningReminderPreferences: api.put,
}));

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

const siteConfig = vi.hoisted(() => ({
  settled: true,
  config: { learningReminders: { available: true } } as {
    learningReminders?: { available: boolean };
  },
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => siteConfig,
}));

import { LearningReminderPreferencesSection } from './LearningReminderPreferencesSection';

const storedPreferences = {
  optedIn: false,
  cadence: 'daily' as const,
  timezone: 'UTC',
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
};

describe('LearningReminderPreferencesSection', () => {
  beforeEach(() => {
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    auth.loading = false;
    auth.identityEpoch = 1;
    siteConfig.settled = true;
    siteConfig.config = { learningReminders: { available: true } };
    api.get.mockReset().mockResolvedValue({ ok: true, status: 200, data: storedPreferences });
    api.put.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([false, undefined])('does not fetch unavailable reminders (%s)', async (available) => {
    siteConfig.config = available === undefined ? {} : { learningReminders: { available } };

    render(<LearningReminderPreferencesSection />);

    expect((await screen.findByRole('status')).textContent).toContain(
      'Email reminders are currently unavailable.',
    );
    expect(api.get).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
    expect(screen.queryByRole('checkbox', { name: 'Email reminders' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('waits for capability resolution before loading enabled reminders', async () => {
    siteConfig.settled = false;
    const view = render(<LearningReminderPreferencesSection />);

    expect(screen.getByRole('status').textContent).toContain('Loading reminder preferences');
    expect(api.get).not.toHaveBeenCalled();

    siteConfig.settled = true;
    view.rerender(<LearningReminderPreferencesSection />);

    await screen.findByRole('checkbox', { name: 'Email reminders' });
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('ignores an in-flight preference read after reminders become unavailable', async () => {
    let resolveLoad!: (value: unknown) => void;
    api.get.mockReturnValueOnce(new Promise((resolve) => (resolveLoad = resolve)));
    const view = render(<LearningReminderPreferencesSection />);

    siteConfig.config = { learningReminders: { available: false } };
    view.rerender(<LearningReminderPreferencesSection />);
    await act(async () => {
      resolveLoad({ ok: true, status: 200, data: storedPreferences });
    });

    expect(screen.getByRole('status').textContent).toContain(
      'Email reminders are currently unavailable.',
    );
    expect(screen.queryByRole('checkbox', { name: 'Email reminders' })).toBeNull();
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('shows a clear loading state, then the saved controls', async () => {
    let resolveLoad!: (value: unknown) => void;
    api.get.mockReturnValueOnce(new Promise((resolve) => (resolveLoad = resolve)));

    render(<LearningReminderPreferencesSection />);

    expect(screen.getByRole('status').textContent).toContain('Loading reminder preferences');
    expect(screen.queryByRole('checkbox', { name: 'Email reminders' })).toBeNull();

    await act(async () => {
      resolveLoad({ ok: true, status: 200, data: storedPreferences });
    });

    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Email reminders' }).checked,
    ).toBe(false);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Cadence' }).value).toBe(
      'daily',
    );
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Time zone' }).value).toBe('UTC');
  });

  it('uses the browser IANA time zone when the server has no value', async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/Chicago',
    } as Intl.ResolvedDateTimeFormatOptions);
    api.get.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...storedPreferences, timezone: '' },
    });

    render(<LearningReminderPreferencesSection />);

    await waitFor(() => {
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Time zone' }).value).toBe(
        'America/Chicago',
      );
    });
  });

  it('saves opt-in, cadence, timezone, and preserves backend-only fields', async () => {
    let resolveSave!: (value: unknown) => void;
    api.put.mockReturnValueOnce(new Promise((resolve) => (resolveSave = resolve)));
    render(<LearningReminderPreferencesSection />);

    await screen.findByRole('checkbox', { name: 'Email reminders' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email reminders' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Cadence' }), {
      target: { value: 'weekly' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Time zone' }), {
      target: { value: 'America/Chicago' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save reminder preferences' }));

    expect(api.put).toHaveBeenCalledWith({
      optedIn: true,
      cadence: 'weekly',
      timezone: 'America/Chicago',
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    });
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();

    await act(async () => {
      resolveSave({
        ok: true,
        status: 200,
        data: {
          ...storedPreferences,
          optedIn: true,
          cadence: 'weekly',
          timezone: 'America/Chicago',
        },
      });
    });

    expect(screen.getByRole('status').textContent).toBe('Reminder preferences saved.');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Save reminder preferences' }).disabled,
    ).toBe(true);
  });

  it('keeps failed reads and writes explicit and retryable', async () => {
    api.get
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: storedPreferences });
    api.put.mockResolvedValueOnce({ ok: false, status: 503, error: 'Try again later.' });
    render(<LearningReminderPreferencesSection />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load your reminder preferences.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('checkbox', { name: 'Email reminders' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email reminders' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save reminder preferences' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Try again later.');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Save reminder preferences' }).disabled,
    ).toBe(false);
  });

  it('rejects an invalid time zone before sending a write', async () => {
    render(<LearningReminderPreferencesSection />);

    await screen.findByRole('textbox', { name: 'Time zone' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Time zone' }), {
      target: { value: 'Mars/Olympus' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save reminder preferences' }));

    expect(screen.getByRole('alert').textContent).toContain('valid IANA time zone');
    expect(
      screen.getByRole('textbox', { name: 'Time zone' }).getAttribute('aria-describedby'),
    ).toBe(screen.getByRole('alert').id);
    expect(api.put).not.toHaveBeenCalled();
  });

  it('does not ask the preferences API when there is no account', async () => {
    auth.userId = null;
    auth.isAnonymous = true;
    render(<LearningReminderPreferencesSection />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Sign in free to manage reminder preferences.',
    );
    expect(api.get).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('hides the previous account preferences and reloads when the account changes', async () => {
    api.get
      .mockResolvedValueOnce({ ok: true, status: 200, data: storedPreferences })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ...storedPreferences, optedIn: true, timezone: 'Asia/Tokyo' },
      });

    const view = render(<LearningReminderPreferencesSection />);
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Email reminders' })).checked,
    ).toBe(false);

    auth.userId = 'user-2';
    view.rerender(<LearningReminderPreferencesSection />);

    expect(screen.queryByRole('checkbox', { name: 'Email reminders' })).toBeNull();
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Email reminders' })).checked,
    ).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Time zone' }).value).toBe(
      'Asia/Tokyo',
    );
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('reloads preferences when the same account receives a replacement session', async () => {
    api.get
      .mockResolvedValueOnce({ ok: true, status: 200, data: storedPreferences })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ...storedPreferences, optedIn: true, timezone: 'Europe/Paris' },
      });

    const view = render(<LearningReminderPreferencesSection />);
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Email reminders' })).checked,
    ).toBe(false);

    auth.identityEpoch = 2;
    view.rerender(<LearningReminderPreferencesSection />);

    expect(screen.queryByRole('checkbox', { name: 'Email reminders' })).toBeNull();
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Email reminders' })).checked,
    ).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Time zone' }).value).toBe(
      'Europe/Paris',
    );
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('does not ask the preferences API for a guest session', async () => {
    auth.userId = 'guest-1';
    auth.isAnonymous = true;
    render(<LearningReminderPreferencesSection />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Sign in free to manage reminder preferences.',
    );
    expect(api.get).not.toHaveBeenCalled();
  });
});
