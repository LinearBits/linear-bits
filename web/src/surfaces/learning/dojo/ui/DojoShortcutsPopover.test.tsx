/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DojoShortcutsPopover } from './DojoShortcutsPopover';

describe('DojoShortcutsPopover', () => {
  it('closes on Escape in capture phase before document bubble listeners fire and wires aria-controls', () => {
    const parentEscape = vi.fn();
    document.addEventListener('keydown', parentEscape);
    try {
      render(<DojoShortcutsPopover steps={[['Space', 'Jump forward']]} />);
      const toggle = screen.getByRole('button', { name: 'Toggle keyboard shortcuts reference' });
      expect(toggle.getAttribute('aria-controls')).toBeNull();

      fireEvent.click(toggle);
      const dialog = screen.getByRole('dialog', { name: 'Keyboard controls reference' });
      expect(dialog.classList.contains('bg-panel')).toBe(true);
      expect(toggle.getAttribute('aria-controls')).toBe(dialog.id);

      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Keyboard controls reference' })).toBeNull();
      expect(parentEscape).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', parentEscape);
    }
  });
});
