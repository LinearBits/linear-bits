/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BoardViewSwitch, parseBoardView } from './BoardViewSwitch';

describe('BoardViewSwitch', () => {
  it('offers Board, System Design, and Tools', () => {
    const onChange = vi.fn();
    render(<BoardViewSwitch value="ideas" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Board' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Canvas' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'System Design' }));
    expect(onChange).toHaveBeenCalledWith('design');
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(onChange).toHaveBeenCalledWith('tools');
  });

  it('only switches views — pinning lives in the Pin menu', () => {
    render(<BoardViewSwitch value="ideas" onChange={vi.fn()} />);
    expect(screen.queryByRole('group', { name: 'Pinned tools' })).toBeNull();
  });

  it('opens old canvas links on the board and parses design views', () => {
    expect(parseBoardView('canvas')).toBe('ideas');
    expect(parseBoardView(null)).toBe('ideas');
    expect(parseBoardView('design')).toBe('design');
    expect(parseBoardView('system-design')).toBe('design');
    expect(parseBoardView('tools')).toBe('tools');
  });
});
