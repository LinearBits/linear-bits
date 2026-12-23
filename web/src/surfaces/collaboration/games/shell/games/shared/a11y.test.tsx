/** @vitest-environment happy-dom */
import { useRef } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAnnounceResult, useReclaimFocus } from './a11y';

const { announce } = vi.hoisted(() => ({ announce: vi.fn() }));

vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce,
}));

afterEach(() => {
  announce.mockClear();
});

function Choices({ open, round }: { open: boolean; round: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useReclaimFocus(ref, open, round);
  return (
    <div ref={ref}>
      <button tabIndex={-1} type="button" disabled>
        Taken
      </button>
      <button tabIndex={0} type="button">
        Rock
      </button>
      <button tabIndex={0} type="button">
        Paper
      </button>
    </div>
  );
}

describe('useReclaimFocus', () => {
  it('focuses the first enabled control when focus has fallen to the page body', () => {
    render(<Choices open round={1} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rock' }));
  });

  it('leaves focus alone while the viewer is somewhere else', () => {
    const chat = document.createElement('input');
    document.body.append(chat);
    chat.focus();
    const { rerender } = render(<Choices open={false} round={1} />);
    rerender(<Choices open round={2} />);
    expect(document.activeElement).toBe(chat);
    chat.remove();
  });

  it('takes focus back from a control that turned disabled', () => {
    const { rerender } = render(<Choices open={false} round={1} />);
    const taken = screen.getByRole('button', { name: 'Taken' });
    taken.removeAttribute('disabled');
    taken.focus();
    taken.setAttribute('disabled', '');
    rerender(<Choices open round={2} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rock' }));
  });

  it('waits until the move opens', () => {
    render(<Choices open={false} round={1} />);
    expect(document.activeElement).toBe(document.body);
  });
});

function Result({ message }: { message: string | null }) {
  useAnnounceResult(message);
  return null;
}

describe('useAnnounceResult', () => {
  it('reads a result once, and again after the next round re-arms it', () => {
    const { rerender } = render(<Result message={null} />);
    rerender(<Result message="You win!" />);
    rerender(<Result message="You win!" />);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('You win!');

    rerender(<Result message={null} />);
    rerender(<Result message="You win!" />);
    expect(announce).toHaveBeenCalledTimes(2);
  });
});
