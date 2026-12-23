/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StudyConfirmRemove } from './StudyConfirmRemove';

afterEach(cleanup);

describe('StudyConfirmRemove', () => {
  it('keeps keyboard focus through arming and disarming', () => {
    const onConfirm = vi.fn();
    render(<StudyConfirmRemove label="Remove card" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    const keep = screen.getByRole('button', { name: 'Keep it' });
    expect(document.activeElement).toBe(keep);
    fireEvent.click(keep);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove card' }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('disarms when focus moves elsewhere on the page', () => {
    render(
      <>
        <StudyConfirmRemove label="Remove card" onConfirm={vi.fn()} />
        <button tabIndex={0} type="button">
          Elsewhere
        </button>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    fireEvent.blur(screen.getByRole('button', { name: 'Keep it' }), { relatedTarget: elsewhere });
    expect(screen.queryByRole('button', { name: 'Keep it' })).toBeNull();
  });
});
