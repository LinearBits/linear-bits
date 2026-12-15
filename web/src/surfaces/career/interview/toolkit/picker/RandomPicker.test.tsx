/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPIN_MS, initialPickerState } from './pickerLogic';

const handle = vi.hoisted(() => ({
  state: null as unknown,
  isHost: false,
  dispatch: (() => undefined) as (action: unknown) => void,
}));

vi.mock('../toolkitStore', () => ({
  useToolkitTool: () => ({
    state: handle.state,
    dispatch: (action: unknown) => handle.dispatch(action),
    room: { isHost: handle.isHost, peers: [{ id: 'a', name: 'Ada' }] },
  }),
}));

import { RandomPicker } from './RandomPicker';

describe('RandomPicker spin clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('stops its timers after the spin even when the host never clears spinUntil', () => {
    handle.state = {
      ...initialPickerState(),
      current: { id: 'a', name: 'Ada' },
      spinUntil: Date.now() + SPIN_MS,
    };
    render(<RandomPicker />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    act(() => {
      vi.advanceTimersByTime(SPIN_MS + 200);
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('RandomPicker extra names', () => {
  afterEach(() => {
    cleanup();
    handle.isHost = false;
    handle.dispatch = () => undefined;
  });

  it('does not add a name on the Enter that confirms an IME composition', () => {
    const dispatched: unknown[] = [];
    handle.state = initialPickerState();
    handle.isHost = true;
    handle.dispatch = (action) => dispatched.push(action);
    render(<RandomPicker />);
    const input = screen.getByRole('textbox', { name: 'Add a name' });
    fireEvent.change(input, { target: { value: 'かな' } });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(dispatched).toEqual([]);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(dispatched).toEqual([expect.objectContaining({ type: 'addExtra', name: 'かな' })]);
  });
});
