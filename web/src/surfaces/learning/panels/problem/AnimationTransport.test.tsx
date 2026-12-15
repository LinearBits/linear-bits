/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePlayer } from '@/core/usePlayer';
import { AnimationTransport } from './AnimationTransport';

function Harness() {
  const player = usePlayer(5, 'pace');
  return (
    <>
      <AnimationTransport player={player} />
      <span data-testid="speed">{player.speed}</span>
    </>
  );
}

describe('AnimationTransport pace', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('switches playback between normal and slow', async () => {
    render(<Harness />);
    const normal = screen.getByRole('button', { name: 'Normal' });
    const slow = screen.getByRole('button', { name: 'Slow' });

    expect(normal.getAttribute('aria-pressed')).toBe('true');
    expect(slow.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('speed').textContent).toBe('1');

    fireEvent.click(slow);
    expect(slow.getAttribute('aria-pressed')).toBe('true');
    expect(normal.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('speed').textContent).toBe('0.5');
    expect(sessionStorage.getItem('learn.animPace')).toBe('slow');

    fireEvent.click(normal);
    expect(normal.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('speed').textContent).toBe('1');
    expect(sessionStorage.getItem('learn.animPace')).toBe('normal');
  });

  it('reopens on slow when that pace was chosen earlier in the session', async () => {
    sessionStorage.setItem('learn.animPace', 'slow');
    render(<Harness />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Slow' }).getAttribute('aria-pressed')).toBe(
        'true',
      );
    });
    expect(screen.getByTestId('speed').textContent).toBe('0.5');
  });
});
