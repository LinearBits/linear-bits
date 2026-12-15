/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DojoStage } from './DojoStage';

describe('DojoStage keyboard scrolling', () => {
  it('keeps native scroll keys on the focused playfield instead of the game listener', () => {
    const gameKey = vi.fn();
    window.addEventListener('keydown', gameKey);
    render(<DojoStage board={<div>Long board</div>} />);
    const playfield = screen.getByRole('region', { name: 'Dojo playfield' });

    for (const key of [' ', 'PageDown', 'PageUp', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      playfield.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(gameKey).not.toHaveBeenCalled();
    window.removeEventListener('keydown', gameKey);
  });

  it('uses full-width compact layout by default with the shortcuts popover', () => {
    const { container } = render(
      <DojoStage
        board={<div>Board</div>}
        controlsSteps={[['n', 'save next']]}
        touchPad={<div aria-label="Touch controls">pad</div>}
      />,
    );
    const play = container.querySelector('.dojo-stage-stack__play');
    const pad = screen.getByLabelText('Touch controls');
    const popoverToggle = screen.getByLabelText('Toggle keyboard shortcuts reference');
    expect(play?.contains(pad)).toBe(true);
    expect(screen.queryByLabelText('Keyboard controls')).toBeNull();
    expect(popoverToggle).toBeTruthy();
  });

  it('does not swallow keys from controls inside the playfield', () => {
    const gameKey = vi.fn();
    window.addEventListener('keydown', gameKey);
    render(<DojoStage board={<button type="button">Board action</button>} />);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Board action' }), { key: '1' });
    expect(gameKey).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', gameKey);
  });
});
