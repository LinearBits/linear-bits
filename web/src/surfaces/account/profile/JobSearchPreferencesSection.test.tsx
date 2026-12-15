/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getJobSearchPrefs, resetJobSearchPrefs } from '@/store/user-prefs/jobSearchPrefs';

const auth = { userId: null as string | null, isAnonymous: true };
vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth }));
vi.mock('@/surfaces/account/settings/useJobSearchPrefsSync', () => ({
  useJobSearchPrefsSync: () => {},
}));

import { JobSearchPreferencesSection } from './JobSearchPreferencesSection';

beforeEach(() => {
  localStorage.clear();
  resetJobSearchPrefs();
  auth.userId = null;
  auth.isAnonymous = true;
});

afterEach(() => cleanup());

describe('JobSearchPreferencesSection', () => {
  it('starts on the site defaults and writes each pick to the shared preference', () => {
    render(<JobSearchPreferencesSection />);

    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Reset' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Saved on this browser/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
    fireEvent.change(screen.getByLabelText('Default sort'), { target: { value: 'salary' } });
    fireEvent.change(screen.getByLabelText('Work mode'), { target: { value: 'remote' } });
    fireEvent.click(screen.getByLabelText(/Ghost risk/));

    expect(getJobSearchPrefs()).toMatchObject({
      view: 'grid',
      defaultSort: 'salary',
      defaultWorkMode: 'remote',
      signals: { ghostRisk: false },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(getJobSearchPrefs()).toMatchObject({
      view: null,
      defaultSort: null,
      defaultWorkMode: '',
    });
  });

  it('says the preferences follow a signed-in account and locks them read-only', () => {
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    render(<JobSearchPreferencesSection readOnly />);

    expect(screen.getByText(/Saved to your account/)).toBeTruthy();
    expect((screen.getByLabelText('Default sort') as HTMLSelectElement).disabled).toBe(true);
  });
});
