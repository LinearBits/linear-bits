// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { keepFocusWhenDisabled } from './keepFocusWhenDisabled';

function Stepper({ onStep }: { onStep: () => void }) {
  const [page, setPage] = useState(0);
  return (
    <button
      type="button"
      tabIndex={0}
      {...keepFocusWhenDisabled(page === 1, () => {
        onStep();
        setPage(1);
      })}
    >
      Next
    </button>
  );
}

describe('keepFocusWhenDisabled', () => {
  it('keeps focus on the button that turns itself off and ignores later presses', () => {
    const onStep = vi.fn();
    render(<Stepper onStep={onStep} />);
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next.hasAttribute('aria-disabled')).toBe(false);
    next.focus();
    fireEvent.click(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(next.hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(onStep).toHaveBeenCalledOnce();
  });
});
