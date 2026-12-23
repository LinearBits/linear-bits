/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const closeDojo = vi.hoisted(() => vi.fn());

vi.mock('@/store/dojo/dojoDialogStore', () => ({ closeDojo }));

import { DojoOutcomeOverlay } from './DojoOutcomeOverlay';

describe('DojoOutcomeOverlay', () => {
  it('owns focus, wraps Tab, and gives Escape to the outcome', () => {
    render(
      <DojoOutcomeOverlay ariaLabel="Level complete">
        <button tabIndex={0} type="button" className="vim-overlay-cta">
          Next level
        </button>
        <button tabIndex={0} type="button">
          Replay
        </button>
      </DojoOutcomeOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Level complete' });
    const primary = screen.getByRole('button', { name: 'Next level' });
    const replay = screen.getByRole('button', { name: 'Replay' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(primary);

    const gameKey = vi.fn();
    window.addEventListener('keydown', gameKey);
    fireEvent.keyDown(primary, { key: 'h' });
    expect(gameKey).not.toHaveBeenCalled();
    fireEvent.keyDown(primary, { key: 'r' });
    expect(gameKey).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', gameKey);

    replay.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(primary);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(closeDojo).toHaveBeenCalledOnce();
  });
});
