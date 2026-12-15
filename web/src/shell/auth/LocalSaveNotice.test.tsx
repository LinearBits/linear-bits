/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('./AuthButton', () => ({ AuthButton: () => <button type="button">Sign in</button> }));

import { LocalSaveNotice } from './LocalSaveNotice';
import { clearGuestPrepPlans, createGuestPrepPlan } from '@/store/guestPersistence/prepPlansStore';

describe('LocalSaveNotice dismissal', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
  });

  it('comes back once more guest data has accumulated', () => {
    createGuestPrepPlan('First plan', ['two-sum']);
    const { rerender } = render(<LocalSaveNotice />);
    expect(screen.getByText(/keep this permanently/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /close notice/i }));
    expect(screen.queryByText(/keep this permanently/i)).toBeNull();

    // Dismissal is scoped to what was pending at the time — new unsaved work has
    // to warn again, not inherit the old "don't tell me" for the whole session.
    createGuestPrepPlan('Second plan', ['valid-parentheses']);
    rerender(<LocalSaveNotice />);

    expect(screen.getByText(/keep this permanently/i)).toBeTruthy();
  });
});
