// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileTransportSheet } from './MobileTransportSheet';

vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: () => ({ tweaks: { controls: true } }),
}));
vi.mock('./TransportBarCore', () => ({
  TransportBar: () => (
    <div>
      <button tabIndex={0} type="button">
        Play
      </button>
      <button tabIndex={0} type="button">
        Step
      </button>
    </div>
  ),
}));

afterEach(cleanup);

describe('MobileTransportSheet', () => {
  it('is a modal dialog that traps Tab, closes on Escape and restores focus', () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    const { rerender } = render(<MobileTransportSheet open onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Transport controls' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const step = screen.getByRole('button', { name: 'Step' });
    const close = screen.getByRole('button', { name: 'Close transport controls' });
    step.focus();
    fireEvent.keyDown(step, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(step);

    fireEvent.keyDown(step, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<MobileTransportSheet open={false} onClose={onClose} />);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
