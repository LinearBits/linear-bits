/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DojoKeyboardFeedback, useDojoKeyboardFeedback } from './DojoKeyboardFeedback';

function FeedbackHarness() {
  const feedback = useDojoKeyboardFeedback();
  return (
    <>
      <button tabIndex={0} type="button" data-dojo-key="x">
        Touch x
      </button>
      <button tabIndex={0} type="button" className="vim-touch-key">
        Legacy-only key
      </button>
      <DojoKeyboardFeedback {...feedback} />
    </>
  );
}

describe('DojoKeyboardFeedback', () => {
  it('tracks the generic touch-key contract without depending on Vim classes', () => {
    render(<FeedbackHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Touch x' }));
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Last keyboard input: x');

    fireEvent.click(screen.getByRole('button', { name: 'Legacy-only key' }));
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Last keyboard input: x');
  });

  it('formats physical keys through the generic keyboard utility', () => {
    render(<FeedbackHarness />);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Last keyboard input: ←');
  });
});
