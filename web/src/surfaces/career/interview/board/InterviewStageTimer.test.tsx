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
