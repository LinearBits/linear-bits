/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  openAuthDialog: vi.fn(),
  navigateToAppUrl: vi.fn(),
}));

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: mocks.openAuthDialog,
}));

vi.mock('@/lib/navigation/appRoute', async () => {
  const actual = await vi.importActual<typeof import('@/lib/navigation/appRoute')>(
    '@/lib/navigation/appRoute',
  );
  return {
    ...actual,
    navigateToAppUrl: mocks.navigateToAppUrl,
  };
});

import { LocalSaveNotice } from './LocalSaveNotice';
import { clearGuestPrepPlans, createGuestPrepPlan } from '@/store/guestPersistence/prepPlansStore';

describe('LocalSaveNotice', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
    mocks.openAuthDialog.mockClear();
    mocks.navigateToAppUrl.mockClear();
  });

  it('comes back once more guest data has accumulated', () => {
    createGuestPrepPlan('First plan', ['two-sum']);
    const { rerender } = render(<LocalSaveNotice />);
    expect(screen.getByText('Saved on this device')).toBeTruthy();
    expect(screen.getByText(/1 prep plan saved in this browser/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /close notice/i }));
    expect(screen.queryByText('Saved on this device')).toBeNull();

    // Dismissal is scoped to what was pending at the time — new unsaved work has
    // to warn again, not inherit the old "don't tell me" for the whole session.
    createGuestPrepPlan('Second plan', ['valid-parentheses']);
    rerender(<LocalSaveNotice />);

    expect(screen.getByText('Saved on this device')).toBeTruthy();
    expect(screen.getByText(/2 prep plans saved in this browser/i)).toBeTruthy();
  });

  it('normalizes feature wording and wires Sign in free and See Pro actions', () => {
    render(<LocalSaveNotice feature="Your profile" floating />);

    expect(
      screen.getByText(
        'Work in your profile stays in this browser. Syncing across devices requires Pro.',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'local-save-notice',
        tab: 'signup',
      }),
    );

    const pricingLink = screen.getByRole('link', { name: 'See Pro' });
    expect(pricingLink.getAttribute('href')).toBe('/pricing');
    fireEvent.click(pricingLink);
    expect(mocks.navigateToAppUrl).toHaveBeenCalledWith('/pricing');
  });

  it('renders a single status region with compact mobile controls when requested', () => {
    render(<LocalSaveNotice feature="the collaboration board" floating mobileCompact />);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /close notice/i })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Sign in free' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({
      source: 'local-save-notice',
      tab: 'signup',
    });
  });
});
