/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import type { PointerEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESENCE_MS } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import { usePresenceState } from '@/surfaces/collaboration/collab/state/usePresenceState';
import { usePaneCursorBroadcast } from './usePaneCursorBroadcast';

const START = 10_000;
// One identity for the life of the file: usePresenceState prunes peers whenever the roster changes.
const NO_PEERS: never[] = [];
const move = (clientX: number, clientY: number) => ({ clientX, clientY }) as PointerEvent;
const halve = ({ x, y }: { x: number; y: number }) => ({ x: x / 2, y: y / 2 });

function setup({
  isCollaborating = true,
  broadcastCursor = vi.fn<(x: number, y: number) => void>(),
  screenToFlowPosition = vi.fn(halve),
} = {}) {
  const hook = renderHook(
    (props: { isCollaborating: boolean }) =>
      usePaneCursorBroadcast({
        isCollaborating: props.isCollaborating,
        broadcastCursor,
        screenToFlowPosition,
      }),
    { initialProps: { isCollaborating } },
  );
  return { hook, broadcastCursor, screenToFlowPosition };
}

describe('usePaneCursorBroadcast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('projects and sends one sample per presence window', () => {
    const { hook, broadcastCursor, screenToFlowPosition } = setup();

    hook.result.current(move(10, 20));
    vi.advanceTimersByTime(PRESENCE_MS - 1);
    hook.result.current(move(30, 40));
    hook.result.current(move(50, 60));

    expect(screenToFlowPosition).toHaveBeenCalledTimes(1);
    expect(broadcastCursor.mock.calls).toEqual([[5, 10]]);

    // The first move after the window carries the newest position.
    vi.advanceTimersByTime(1);
    hook.result.current(move(70, 80));
    expect(screenToFlowPosition).toHaveBeenCalledTimes(2);
    expect(broadcastCursor.mock.calls).toEqual([
      [5, 10],
      [35, 40],
    ]);
  });

  it('sends the position the pointer comes to rest at', () => {
    const { hook, broadcastCursor, screenToFlowPosition } = setup();

    hook.result.current(move(10, 20));
    vi.advanceTimersByTime(10);
    hook.result.current(move(30, 40));
    vi.advanceTimersByTime(10);
    hook.result.current(move(50, 60));

    vi.advanceTimersByTime(PRESENCE_MS);
    expect(broadcastCursor.mock.calls).toEqual([[5, 10]]);
    vi.advanceTimersByTime(1);
    expect(broadcastCursor.mock.calls).toEqual([
      [5, 10],
      [25, 30],
    ]);
    expect(screenToFlowPosition).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(1_000);
    expect(broadcastCursor).toHaveBeenCalledTimes(2);
  });

  it('adds nothing but the resting position to a continuous move', () => {
    const sentAt: number[] = [];
    const broadcastCursor = vi.fn(() => {
      sentAt.push(Date.now() - START);
    });
    const { hook, screenToFlowPosition } = setup({ broadcastCursor });

    // 125 Hz for 200ms: the moves after each window go out, and the rest timer,
    // restarted by every held move, fires once, after the last one.
    for (let t = 0; t <= 200; t += 8) {
      hook.result.current(move(t, t));
      vi.advanceTimersByTime(8);
    }
    expect(sentAt).toEqual([0, 48, 96, 144, 192]);

    vi.advanceTimersByTime(PRESENCE_MS);
    expect(sentAt).toEqual([0, 48, 96, 144, 192, 246]);
    expect(broadcastCursor).toHaveBeenLastCalledWith(100, 100);
    expect(screenToFlowPosition).toHaveBeenCalledTimes(6);
  });

  it('never projects a sample the real broadcaster then drops', () => {
    const send = vi.fn();
    // The first projection's rect read crosses a millisecond boundary, so the
    // broadcaster's throttle clock starts a millisecond after this gate's check.
    let tick = true;
    const screenToFlowPosition = vi.fn((point: { x: number; y: number }) => {
      if (tick) vi.setSystemTime(Date.now() + 1);
      tick = false;
      return point;
    });
    const { result } = renderHook(() => {
      const { broadcastCursor } = usePresenceState({
        players: NO_PEERS,
        spectators: NO_PEERS,
        selfId: 'me',
        isCollaborating: true,
        send,
        onDragActivity: () => undefined,
      });
      return usePaneCursorBroadcast({
        isCollaborating: true,
        broadcastCursor,
        screenToFlowPosition,
      });
    });

    result.current(move(1, 1));
    vi.advanceTimersByTime(PRESENCE_MS - 1);
    result.current(move(2, 2));
    vi.advanceTimersByTime(1);
    result.current(move(3, 3));

    expect(send.mock.calls.map(([op]) => [op.x, op.y])).toEqual([
      [1, 1],
      [3, 3],
    ]);
    expect(screenToFlowPosition).toHaveBeenCalledTimes(2);
  });

  it('does nothing outside a collab session', () => {
    const { hook, broadcastCursor, screenToFlowPosition } = setup({ isCollaborating: false });
    hook.result.current(move(10, 20));
    vi.advanceTimersByTime(1_000);
    expect(screenToFlowPosition).not.toHaveBeenCalled();
    expect(broadcastCursor).not.toHaveBeenCalled();
  });

  it('drops a held position when the session ends or the pane unmounts', () => {
    const ended = setup();
    ended.hook.result.current(move(10, 20));
    ended.hook.result.current(move(30, 40));
    ended.hook.rerender({ isCollaborating: false });
    vi.advanceTimersByTime(1_000);
    expect(ended.broadcastCursor).toHaveBeenCalledTimes(1);

    const unmounted = setup();
    unmounted.hook.result.current(move(10, 20));
    unmounted.hook.result.current(move(30, 40));
    unmounted.hook.unmount();
    vi.advanceTimersByTime(1_000);
    expect(unmounted.broadcastCursor).toHaveBeenCalledTimes(1);
  });

  it('keeps its identity while the session inputs are unchanged', () => {
    const { hook } = setup();
    const first = hook.result.current;
    hook.rerender({ isCollaborating: true });
    expect(hook.result.current).toBe(first);
  });
});
