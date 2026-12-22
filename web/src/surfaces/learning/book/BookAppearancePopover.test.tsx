/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resetBookAppearancePrefsForTests } from '@/store/user-prefs/bookAppearancePrefs';
import { BookAppearancePopover } from '@/surfaces/learning/book';

describe('BookAppearancePopover', () => {
  beforeEach(() => resetBookAppearancePrefsForTests());

  it('uses roving radio focus and restores the trigger after Escape', async () => {
    render(<BookAppearancePopover />);

    const trigger = screen.getByRole('button', { name: /^Book appearance/ });
    expect(trigger.getAttribute('aria-pressed')).toBeNull();
    fireEvent.click(trigger);

    expect(await screen.findByRole('dialog', { name: 'Book appearance' })).toBeTruthy();
    const gray = screen.getByRole('radio', { name: 'Gray' });
    const night = screen.getByRole('radio', { name: 'Night' });
    expect(gray.tabIndex).toBe(0);
    expect(night.tabIndex).toBe(-1);
    expect(screen.getByRole('meter', { name: 'Text size' }).getAttribute('aria-valuenow')).toBe(
      '3',
    );
    expect(
      screen.getByRole('button', { name: 'Increase text size' }).hasAttribute('disabled'),
    ).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(gray));

    fireEvent.keyDown(gray, { key: 'ArrowRight' });
    expect(night.getAttribute('aria-checked')).toBe('true');
    expect(night.tabIndex).toBe(0);
    expect(document.activeElement).toBe(night);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Book appearance' })).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger);
  });
});
