// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MoveLog } from './MoveLog';
import type { Move } from '../../core';

describe('MoveLog component', () => {
  const sampleMoves: Move[] = [
    { type: 'step', note: 'Start at root', caption: 'Step 1' },
    { type: 'step', note: 'Move left', caption: 'Step 2', tone: 'good' },
    { type: 'step', note: 'Backtrack', caption: 'Step 3', tone: 'bad' },
  ];

  it('renders moves and active indicator correctly', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<MoveLog moves={sampleMoves} index={0} onSelect={onSelect} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]?.getAttribute('aria-current')).toBe('step');
    expect(buttons[1]?.getAttribute('aria-current')).toBeNull();

    // Advance to next index
    rerender(<MoveLog moves={sampleMoves} index={1} onSelect={onSelect} />);
    expect(buttons[0]?.getAttribute('aria-current')).toBeNull();
    expect(buttons[1]?.getAttribute('aria-current')).toBe('step');

    fireEvent.click(buttons[2]!);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('scrolls only its own scroller to the current move, never the page', async () => {
    const scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {});
    const log = (index: number) => (
      <div data-testid="scroller" style={{ overflowY: 'auto', height: '100px' }}>
        <MoveLog moves={sampleMoves} index={index} onSelect={vi.fn()} />
      </div>
    );
    const { rerender } = render(log(0));
    const scroller = screen.getByTestId('scroller');
    scroller.getBoundingClientRect = () => ({ top: 0, bottom: 100 }) as DOMRect;
    screen.getAllByRole('button')[2]!.getBoundingClientRect = () =>
      ({ top: 150, bottom: 170 }) as DOMRect;

    rerender(log(2));
    await waitFor(() => expect(scroller.scrollTop).toBe(70));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('renders breakpoints and allows toggling', () => {
    const onToggleBreakpoint = vi.fn();
    const breakpoints = new Set([1]);
    render(
      <MoveLog
        moves={sampleMoves}
        index={0}
        onSelect={vi.fn()}
        breakpoints={breakpoints}
        onToggleBreakpoint={onToggleBreakpoint}
      />,
    );

    const bpDots = screen.getAllByLabelText(/breakpoint/i);
    expect(bpDots).toHaveLength(3);
    expect(bpDots[1]?.getAttribute('aria-label')).toBe('Clear breakpoint on move 2');
    expect(bpDots[0]?.getAttribute('aria-label')).toBe('Set breakpoint on move 1');

    fireEvent.click(bpDots[0]!);
    expect(onToggleBreakpoint).toHaveBeenCalledWith(0);
  });
});
