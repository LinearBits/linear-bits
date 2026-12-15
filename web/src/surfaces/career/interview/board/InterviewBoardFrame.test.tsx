/** @vitest-environment happy-dom */
import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InterviewBoardFrame } from './InterviewBoardFrame';

describe('InterviewBoardFrame', () => {
  const defaultProps = {
    studyBoard: false,
    stageRef: createRef<HTMLDivElement>(),
    lock: false,
    onUnlock: null,
  };

  it('renders the board inside the interview panel scope', () => {
    render(
      <InterviewBoardFrame {...defaultProps}>
        <div data-testid="board-surface" />
      </InterviewBoardFrame>,
    );
    expect(screen.getByTestId('board-surface')).toBeTruthy();
    const frame = screen.getByRole('group', { name: 'Collaboration board' });
    expect(frame.classList.contains('canvas-console')).toBe(true);
  });

  it('labels a study board and leaves the interview scope off', () => {
    render(
      <InterviewBoardFrame {...defaultProps} studyBoard>
        <div />
      </InterviewBoardFrame>,
    );
    const frame = screen.getByRole('group', { name: 'Study board' });
    expect(frame.classList.contains('canvas-console')).toBe(false);
  });

  it('shows the room lock, with Unlock for the host only', () => {
    const onUnlock = vi.fn();
    const { rerender } = render(
      <InterviewBoardFrame {...defaultProps} lock onUnlock={onUnlock}>
        <div />
      </InterviewBoardFrame>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(onUnlock).toHaveBeenCalledTimes(1);
    rerender(
      <InterviewBoardFrame {...defaultProps} lock onUnlock={null}>
        <div />
      </InterviewBoardFrame>,
    );
    expect(screen.getByText('The host locked the board')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock' })).toBeNull();
  });
});
