/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useBackdropDismiss } from './useBackdropDismiss';

function Dialog({ onClose }: { onClose: () => void }) {
  return (
    <div data-testid="backdrop" {...useBackdropDismiss<HTMLDivElement>(onClose)}>
      <div onClick={(event) => event.stopPropagation()}>
        <input aria-label="Query" />
      </div>
    </div>
  );
}

describe('useBackdropDismiss', () => {
  it('ignores a click that ends a drag started inside the panel', () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    const backdrop = screen.getByTestId('backdrop');

    fireEvent.mouseDown(screen.getByLabelText('Query'));
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
