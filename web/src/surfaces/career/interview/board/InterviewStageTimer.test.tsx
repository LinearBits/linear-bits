/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialTimerState } from '../toolkit/timer/timerLogic';

const dispatch = vi.hoisted(() => vi.fn());
vi.mock('../toolkit/toolkitStore', () => ({
  useToolkitTool: () => ({
    state: initialTimerState(),
    dispatch,
    room: { isHost: true, solo: true, live: false },
  }),
}));
vi.mock('./PinToRailButton', () => ({ PinToRailButton: () => null }));

import { InterviewStageTimer } from './InterviewStageTimer';

describe('InterviewStageTimer Space shortcut', () => {
  beforeEach(() => {
    dispatch.mockReset();
    // happy-dom lays nothing out; the handler skips a timer with no boxes.
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
      {},
    ] as unknown as DOMRectList);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the full remaining schedule and next stage without resetting the current stage', () => {
    render(<InterviewStageTimer />);
    const next = initialTimerState().stages[1]!;
    expect(screen.getByText(`Next: ${next.name} · ${next.minutes} min`)).toBeTruthy();
    expect(screen.getByText(/60:00 left in schedule/)).toBeTruthy();
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[0]!);
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(tabs[1]);
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(tabs[1]!);
    expect(dispatch).toHaveBeenCalledWith({ type: 'select', idx: 1 });
  });

  it('keeps an invalid stage draft until a valid duration is entered', () => {
    render(<InterviewStageTimer />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit stages' }));
    fireEvent.change(screen.getByLabelText('New stage name'), { target: { value: 'Wrap up' } });
    const minutes = screen.getByLabelText('New stage minutes');
    fireEvent.change(minutes, { target: { value: '0' } });
    fireEvent.keyDown(minutes, { key: 'Enter' });
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('whole number');
    fireEvent.change(minutes, { target: { value: '5' } });
    fireEvent.keyDown(minutes, { key: 'Enter' });
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'addStage', minutes: 5 }),
    );
  });

  it('starts the timer from Space when no control has focus', () => {
    render(<InterviewStageTimer />);
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'start' });
  });

  it('leaves Space to a focused button', () => {
    render(
      <>
        <button tabIndex={0} type="button">
          Share board
        </button>
        <InterviewStageTimer />
      </>,
    );
    const event = fireEvent.keyDown(screen.getByRole('button', { name: 'Share board' }), {
      code: 'Space',
      key: ' ',
    });
    expect(event).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();

    // The timer's own controls too: Space there clicks the control, once.
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit stages' }), {
      code: 'Space',
      key: ' ',
    });
    expect(dispatch).not.toHaveBeenCalled();
  });
});
