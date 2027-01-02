/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_LEARNING_PROFILE } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { InterviewSetupDialog } from './InterviewSetupDialog';

const access = vi.hoisted(() => ({ canMark: true }));
const auth = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string } | null,
  isAnonymous: false,
  userId: 'user-1',
}));
const reminders = vi.hoisted(() => ({
  available: true,
  put: vi.fn(),
  get: vi.fn(),
}));
const saved = vi.hoisted(() => ({ profile: {} as unknown }));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({
    settled: true,
    config: { learningReminders: { available: reminders.available } },
  }),
}));

vi.mock('@/store/persistence/learnProfile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/persistence/learnProfile')>();
  return {
    ...actual,
    useDeviceLearnProfile: () => ({ profile: saved.profile, weeklyGoal: 5 }),
    saveLearnProfile: (profile: unknown) => {
      saved.profile = profile;
    },
  };
});

vi.mock('@/platform/api/learningRemindersApi', () => ({
  getLearningReminderPreferences: () => reminders.get(),
  putLearningReminderPreferences: (prefs: unknown) => reminders.put(prefs),
}));

vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));

describe('InterviewSetupDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    access.canMark = true;
    auth.profile = { id: 'user-1' };
    auth.isAnonymous = false;
    auth.userId = 'user-1';
    reminders.available = true;
    reminders.get.mockReset().mockResolvedValue({
      ok: true,
      data: {
        optedIn: false,
        cadence: 'daily',
        timezone: 'UTC',
        quietHoursStart: '',
        quietHoursEnd: '',
      },
    });
    reminders.put.mockReset().mockResolvedValue({ ok: true, data: {} });
    saved.profile = { ...DEFAULT_LEARNING_PROFILE };
  });

  it('updates the calendar countdown and supports keyboard selection of daily minutes', () => {
    render(<InterviewSetupDialog request={{ source: 'chip' }} onClose={vi.fn()} />);
    const today = new Date();
    const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
      .map((value) => String(value).padStart(2, '0'))
      .join('-');
    const field = screen.getByLabelText('Interview date');
    fireEvent.change(field, { target: { value: date } });
    expect(screen.getByText('Interview day')).toBeTruthy();
    fireEvent.change(field, { target: { value: '' } });
    expect(screen.queryByText('Interview day')).toBeNull();
    const radios = within(screen.getByRole('radiogroup', { name: 'Daily minutes' })).getAllByRole(
      'radio',
    );
    const current = radios.find((radio) => radio.tabIndex === 0)!;
    current.focus();
    fireEvent.keyDown(current, { key: 'End' });
    expect(document.activeElement).toBe(radios.at(-1));
    expect(radios.at(-1)?.getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(radios.at(-1)!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(radios[0]);
    expect(radios[0]?.getAttribute('aria-checked')).toBe('true');
  });

  it('protects pending changes and lets learners continue after reminder errors', async () => {
    reminders.get.mockRejectedValue(new Error('offline'));
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'chip' }} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Target company'), { target: { value: 'google' } });
    fireEvent.click(screen.getByLabelText('Email me when a review is due'));
    fireEvent.click(screen.getByRole('button', { name: 'Save interview target' }));
    expect(screen.getByLabelText('Interview date').hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue without reminders' }));
    expect(onClose).toHaveBeenCalledWith(false);
    expect(saved.profile).toMatchObject({ targetCompanyId: 'google' });
    expect(reminders.get).toHaveBeenCalledTimes(1);
  });

  it('saves the company, date, and daily minutes then closes', async () => {
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'auto' }} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText('Target company'), { target: { value: 'google' } });
    fireEvent.change(screen.getByLabelText('Interview date'), { target: { value: '2026-03-12' } });
    fireEvent.click(screen.getByRole('radio', { name: /About a month/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Use this interview' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledWith(false));
    expect(saved.profile).toMatchObject({
      targetCompanyId: 'google',
      interviewDate: '2026-03-12',
      dailyMinutes: 35,
      prepWindow: 'month',
    });
    expect(localStorage.getItem(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED('user-1'))).toBe('1');
  });

  it('keeps a company and fields this build does not know when only the date changes', async () => {
    saved.profile = { ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'future-co', futureField: 1 };
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'chip' }} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Interview date'), { target: { value: '2026-03-12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save interview target' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledWith(false));
    expect(saved.profile).toMatchObject({
      targetCompanyId: 'future-co',
      futureField: 1,
      interviewDate: '2026-03-12',
    });
  });

  it('keeps an interview that synced after the dialog opened', async () => {
    const onClose = vi.fn();
    const view = render(<InterviewSetupDialog request={{ source: 'auto' }} onClose={onClose} />);
    saved.profile = {
      ...DEFAULT_LEARNING_PROFILE,
      targetCompanyId: 'google',
      interviewDate: '2026-12-01',
    };
    view.rerender(<InterviewSetupDialog request={{ source: 'auto' }} onClose={onClose} />);
    expect((screen.getByLabelText('Target company') as HTMLSelectElement).value).toBe('google');
    expect((screen.getByLabelText('Interview date') as HTMLInputElement).value).toBe('2026-12-01');

    fireEvent.click(screen.getByRole('radio', { name: /About a month/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Use this interview' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledWith(false));
    expect(saved.profile).toMatchObject({
      targetCompanyId: 'google',
      interviewDate: '2026-12-01',
      dailyMinutes: 35,
    });
  });

  it('skips without writing the interview and does not ask again', () => {
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'auto' }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(onClose).toHaveBeenCalledWith(true);
    expect(saved.profile).toEqual(DEFAULT_LEARNING_PROFILE);
    expect(localStorage.getItem(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED('user-1'))).toBe('1');
  });

  it('keeps the dialog open when review reminders fail', async () => {
    reminders.put.mockResolvedValue({ ok: false, error: 'nope' });
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'chip' }} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Email me when a review is due'));
    fireEvent.click(screen.getByRole('button', { name: 'Save interview target' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not turn on review reminders.',
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opts into review reminders when asked', async () => {
    const onClose = vi.fn();
    render(<InterviewSetupDialog request={{ source: 'chip' }} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Email me when a review is due'));
    fireEvent.click(screen.getByRole('button', { name: 'Save interview target' }));
    await waitFor(() => expect(reminders.put).toHaveBeenCalled());
    expect(reminders.put.mock.calls[0]?.[0]).toMatchObject({ optedIn: true });
  });
});
