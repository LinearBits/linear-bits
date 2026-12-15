/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const closeDojo = vi.hoisted(() => vi.fn());

vi.mock('@/store/dojo/dojoDialogStore', () => ({ closeDojo }));

import { DojoCompleteCard } from './DojoCompleteCard';

const TITLES = { 3: 'Perfect', 2: 'Good', 1: 'Done' };

describe('DojoCompleteCard', () => {
  it('focuses the next-level CTA, keeps Enter on it native, and hands r to the game', () => {
    const onNext = vi.fn();
    const onReplay = vi.fn();
    render(
      <DojoCompleteCard
        stars={2}
        actions={4}
        par={3}
        best={3}
        nextId="l2"
        titles={TITLES}
        tip="Try par."
        finale="All done"
        onNext={onNext}
        onReplay={onReplay}
      >
        <p>Closing line</p>
      </DojoCompleteCard>,
    );
    const next = screen.getByRole('button', { name: /Next level/ });
    expect(document.activeElement).toBe(next);
    expect(screen.getByText('Try par.')).toBeTruthy();
    expect(screen.getByText('Closing line')).toBeTruthy();
    expect(screen.queryByText('All done')).toBeNull();

    const gameKey = vi.fn();
    window.addEventListener('keydown', gameKey);
    fireEvent.keyDown(next, { key: 'Enter' });
    expect(gameKey).not.toHaveBeenCalled();
    fireEvent.keyDown(next, { key: 'r' });
    expect(gameKey).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', gameKey);

    fireEvent.click(next);
    expect(onNext).toHaveBeenCalledWith('l2');
    fireEvent.click(screen.getByRole('button', { name: /Replay/ }));
    expect(onReplay).toHaveBeenCalledTimes(1);
    expect(onReplay.mock.calls[0]).toEqual([]);
  });

  it('makes Replay the primary CTA and shows the finale on the last level', () => {
    render(
      <DojoCompleteCard
        stars={3}
        actions={2}
        par={3}
        best={null}
        nextId={null}
        titles={TITLES}
        tip="Try par."
        finale="All done"
        onNext={vi.fn()}
        onReplay={vi.fn()}
      />,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Replay/ }));
    expect(screen.queryByRole('button', { name: /Next level/ })).toBeNull();
    expect(screen.getByText('All done')).toBeTruthy();
    expect(screen.queryByText('Try par.')).toBeNull();
  });
});
