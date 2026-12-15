/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecallToolbarMenu } from './RecallToolbarMenu';

function renderMenu() {
  const onAction = vi.fn();
  const onToggle = vi.fn();
  const onDisabled = vi.fn();
  render(
    <RecallToolbarMenu
      label="Display"
      items={[
        { label: 'Blind mode', active: true, onClick: onToggle },
        { label: 'Format', onClick: onAction },
        { label: 'Locked', disabled: true, onClick: onDisabled },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Display' }));
  return { onAction, onToggle, onDisabled };
}

describe('RecallToolbarMenu', () => {
  it('exposes its items as menu items with checked state', () => {
    renderMenu();
    const menu = screen.getByRole('menu', { name: 'Display' });
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Blind mode' });
    expect(menu.contains(toggle)).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.hasAttribute('aria-pressed')).toBe(false);
    expect(screen.getByRole('menuitem', { name: 'Format' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Locked' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('moves focus into the menu on open and roves with the arrow keys', () => {
    renderMenu();
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Blind mode' });
    const format = screen.getByRole('menuitem', { name: 'Format' });
    const locked = screen.getByRole('menuitem', { name: 'Locked' });
    expect(document.activeElement).toBe(toggle);

    fireEvent.keyDown(toggle, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(format);
    fireEvent.keyDown(format, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(locked);
    fireEvent.keyDown(locked, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(toggle);
    fireEvent.keyDown(toggle, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(locked);
    fireEvent.keyDown(locked, { key: 'Home' });
    expect(document.activeElement).toBe(toggle);
    fireEvent.keyDown(toggle, { key: 'End' });
    expect(document.activeElement).toBe(locked);
  });

  it('keeps ← / → inside the menu away from window-level pager shortcuts', () => {
    renderMenu();
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    try {
      const toggle = screen.getByRole('menuitemcheckbox', { name: 'Blind mode' });
      fireEvent.keyDown(toggle, { key: 'ArrowLeft' });
      fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', onWindowKey);
    }
  });

  it('ignores a disabled item and returns focus to the trigger when an action closes the menu', () => {
    const { onAction, onDisabled } = renderMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Locked' }));
    expect(onDisabled).not.toHaveBeenCalled();

    const format = screen.getByRole('menuitem', { name: 'Format' });
    format.focus();
    fireEvent.click(format);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Display' }));
  });

  it('closes on Escape and hands focus back to the trigger', () => {
    renderMenu();
    fireEvent.keyDown(screen.getByRole('menuitemcheckbox', { name: 'Blind mode' }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Display' }));
  });
});
