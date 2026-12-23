/** @vitest-environment happy-dom */
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { BoardToolkitBridge, sendBoardToToolkit, timerChangeRefusal } from './boardToolkitBridge';

const store = vi.hoisted(() => ({
  value: {
    states: {} as Record<string, unknown>,
    dispatch: vi.fn(),
    room: { live: true, solo: false, isHost: false, role: 'player' as string },
  },
}));

vi.mock('../toolkit/toolkitStore', () => ({
  useToolkitStoreOptional: () => store.value,
}));

afterEach(() => {
  store.value.dispatch.mockClear();
  store.value.room = { live: true, solo: false, isHost: false, role: 'player' };
});

describe('board → toolkit bridge, live and not the facilitator', () => {
  it('says the timer is the facilitator’s instead of claiming a change the room drops', () => {
    const runtime = createTestRuntime();
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <BoardToolkitBridge onOpenTool={vi.fn()} />
      </RuntimeProvider>,
    );
    const errors: string[] = [];
    act(() => {
      sendBoardToToolkit({
        intents: [
          { type: 'timer-plan', stages: [{ name: 'Intro', minutes: 5 }] },
          { type: 'note', list: 'decisions', text: 'Ship it' },
        ],
        onError: (message) => errors.push(message),
      });
    });
    expect(errors).toEqual(['Only the facilitator can change the timer']);
    // The note still goes in: everyone may add notes.
    expect(store.value.dispatch).toHaveBeenCalledTimes(1);
    expect(store.value.dispatch).toHaveBeenCalledWith(
      'notes',
      expect.objectContaining({ type: 'add' }),
    );
    expect(timerChangeRefusal(runtime)).toBe('Only the facilitator can change the timer');
    view.unmount();
    expect(timerChangeRefusal(runtime)).toBeNull();
  });

  it('lets the facilitator change the timer', () => {
    store.value.room = { live: true, solo: false, isHost: true, role: 'host' };
    render(<BoardToolkitBridge onOpenTool={vi.fn()} />);
    expect(timerChangeRefusal()).toBeNull();
  });
});
