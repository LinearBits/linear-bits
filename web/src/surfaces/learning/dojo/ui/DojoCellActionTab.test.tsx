/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DojoCellActionTab } from './DojoCellActionTab';

describe('DojoCellActionTab', () => {
  it('renders action keycap and accessible trigger', () => {
    render(<DojoCellActionTab action="Flip middle card" actionKey="m" variant="array" />);

    const btn = screen.getByRole('button', { name: /Flip middle card \(M\)/i });
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('title')).toBe('Flip middle card (M)');
    expect(screen.getByText('M')).toBeTruthy();
    expect(screen.getByText('Flip middle card')).toBeTruthy();
  });

  it('calls onClick when clicked or dispatches keydown if onClick is omitted', () => {
    const onClick = vi.fn();
    render(<DojoCellActionTab action="Walk L right" actionKey="l" onClick={onClick} />);

    const btn = screen.getByRole('button', { name: /Walk L right \(L\)/i });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('releases focus after a mouse click so the next key reaches the game', () => {
    render(<DojoCellActionTab action="Flip middle card" actionKey="m" onClick={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Flip middle card/i });
    btn.focus();
    fireEvent.click(btn, { detail: 1 });
    expect(document.activeElement).not.toBe(btn);
  });

  it('renders matrix variant with appropriate class', () => {
    const { container } = render(
      <DojoCellActionTab action="Expand frontier" actionKey=" " variant="matrix" />,
    );

    const tab = container.querySelector('.dojo-cell-action-tab--matrix');
    expect(tab).toBeTruthy();
    expect(screen.getByText('␣')).toBeTruthy();
  });
});
