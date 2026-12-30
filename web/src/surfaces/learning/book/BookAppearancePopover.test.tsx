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
    expect(screen.getByRole<HTMLInputElement>('slider', { name: 'Text size' }).value).toBe('3');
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

  it('previews theme and scale changes and restores both defaults together', async () => {
    render(<BookAppearancePopover />);
    fireEvent.click(screen.getByRole('button', { name: /^Book appearance/ }));
    const slider = await screen.findByRole<HTMLInputElement>('slider', { name: 'Text size' });
    const preview = screen.getByText('Reading preview');
    const initialStyle = preview.style.cssText;
    const reset = screen.getByRole<HTMLButtonElement>('button', { name: 'Reset appearance' });
    expect(reset.disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Night' }));
    fireEvent.change(slider, { target: { value: '1' } });
    expect(slider.getAttribute('aria-valuetext')).toBe('88%');
    expect(preview.style.cssText).not.toBe(initialStyle);
    fireEvent.click(reset);
    expect(slider.value).toBe('3');
    expect(preview.style.cssText).toBe(initialStyle);
    expect(screen.getByRole('radio', { name: 'Gray' }).getAttribute('aria-checked')).toBe('true');
  });
});
