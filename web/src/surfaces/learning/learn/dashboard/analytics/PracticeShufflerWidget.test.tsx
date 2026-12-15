/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PracticeShufflerWidget } from './PracticeShufflerWidget';

describe('PracticeShufflerWidget', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores a second surprise while the first roll is still going', () => {
    vi.useFakeTimers();
    const { unmount } = render(<PracticeShufflerWidget />);
    const roll = screen.getByRole('button', { name: /Surprise Me/ });
    fireEvent.click(roll);
    fireEvent.click(roll);
    act(() => {
      vi.advanceTimersByTime(80 * 7);
    });
    expect(roll.querySelector('.animate-spin')).toBeNull();
    unmount();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
  });
});
