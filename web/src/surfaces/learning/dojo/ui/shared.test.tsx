/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DojoBadge,
  DojoBtn,
  DojoCallout,
  DojoKbd,
  DojoProgressBar,
  StarRating,
  starsForMoves,
} from './shared';

describe('shared Dojo primitives', () => {
  it('preserves the existing class and interaction contract', () => {
    const onClick = vi.fn();
    const { container } = render(
      <>
        <DojoKbd className="custom-kbd" title="Move left">
          h
        </DojoKbd>
        <DojoBadge tone="good">Clear</DojoBadge>
        <DojoCallout>Watch the invariant</DojoCallout>
        <DojoProgressBar value={7} max={10} />
        <DojoBtn variant="accent" onClick={onClick}>
          Start
        </DojoBtn>
      </>,
    );

    expect(screen.getByText('h').closest('kbd')?.classList.contains('vim-kbd')).toBe(true);
    expect(screen.getByText('Clear').classList.contains('vim-badge')).toBe(true);
    expect(screen.getByText('Watch the invariant').classList.contains('vim-callout')).toBe(true);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('7');
    expect(container.querySelector<HTMLElement>('.vim-progress-bar__fill')?.style.width).toBe(
      '70%',
    );

    const button = screen.getByRole('button', { name: 'Start' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.classList.contains('vim-btn--accent')).toBe(true);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keeps the progress fill capped and handles a missing range', () => {
    const { container, rerender } = render(<DojoProgressBar value={12} max={10} />);
    expect(container.querySelector<HTMLElement>('.vim-progress-bar__fill')?.style.width).toBe(
      '100%',
    );

    rerender(<DojoProgressBar value={4} max={0} />);
    expect(container.querySelector<HTMLElement>('.vim-progress-bar__fill')?.style.width).toBe('0%');
  });

  it('renders the same accessible three-star rating', () => {
    const { container } = render(<StarRating stars={2} size="lg" animate />);

    expect(screen.getByRole('img', { name: '2 of 3 stars' })).toBeTruthy();
    expect(container.querySelectorAll('.vim-star')).toHaveLength(3);
    expect(container.querySelectorAll('.vim-star--filled')).toHaveLength(2);
    expect(container.querySelectorAll('.vim-star--pop')).toHaveLength(2);
    expect(container.querySelector('.vim-stars')?.classList.contains('vim-stars--lg')).toBe(true);
  });
});

describe('starsForMoves', () => {
  it('preserves the completed-level rating thresholds', () => {
    expect(starsForMoves(2, 3)).toBe(3);
    expect(starsForMoves(5, 3)).toBe(2);
    expect(starsForMoves(6, 3)).toBe(1);
    expect(starsForMoves(99, null)).toBe(3);
    expect(starsForMoves(99, undefined)).toBe(3);
  });
});
