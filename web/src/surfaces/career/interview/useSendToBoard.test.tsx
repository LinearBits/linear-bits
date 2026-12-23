// @vitest-environment happy-dom

import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { EMPTY_SHARED_RAIL, publishRailSnapshot } from './board/railSnapshot';
import { useSendToBoard } from './useSendToBoard';

const mocks = vi.hoisted(() => ({
  recordEvent: vi.fn(),
  setActiveCue: vi.fn(),
  collab: { isHost: true, isCollaborating: true, room: 'ROOM' },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollabOptional: () => mocks.collab,
}));

vi.mock('./console/sessionTimeline', () => ({
  recordEvent: (...args: unknown[]) => mocks.recordEvent(...args),
}));
vi.mock('./console/studioStore', () => ({
  setActiveCue: (...args: unknown[]) => mocks.setActiveCue(...args),
}));

const EVENT = 'linear-pad:push-question-to-board';

describe('useSendToBoard', () => {
  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
  );

  beforeEach(() => {
    runtime = createTestRuntime();
    vi.clearAllMocks();
    mocks.collab = { isHost: true, isCollaborating: true, room: 'ROOM' };
  });

  it('adds the question to the shared board as a card, then stamps the beat and cue', () => {
    const pushed: unknown[] = [];
    const onPush = (event: Event) => {
      const detail = (event as CustomEvent<{ added?: number }>).detail;
      pushed.push({ ...detail });
      detail.added = 1;
    };
    window.addEventListener(EVENT, onPush);
    const { result } = renderHook(() => useSendToBoard());

    expect(result.current.canSend).toBe(true);
    act(() => expect(result.current.sendQuestion('Why?', 'Design')).toBe(true));
    window.removeEventListener(EVENT, onPush);

    expect(pushed).toEqual([{ text: 'Why?', category: 'Design' }]);
    expect(mocks.recordEvent).toHaveBeenCalledWith(
      'question',
      'Why?',
      undefined,
      expect.anything(),
    );
    expect(mocks.setActiveCue).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Why?' }),
      expect.anything(),
    );
  });

  it('claims nothing when no board took the card', () => {
    const { result } = renderHook(() => useSendToBoard());
    let outcome: ReturnType<typeof result.current.pushQuestion> | undefined;
    act(() => {
      outcome = result.current.pushQuestion('Why?');
    });
    expect(outcome).toEqual({ added: 0, message: 'Open the board to add this' });
    expect(mocks.recordEvent).not.toHaveBeenCalled();
    expect(mocks.setActiveCue).not.toHaveBeenCalled();
  });

  it('tells a guest in a room that only the host adds questions', () => {
    mocks.collab = { isHost: false, isCollaborating: true, room: 'ROOM' };
    const onPush = vi.fn();
    window.addEventListener(EVENT, onPush);
    const { result } = renderHook(() => useSendToBoard());
    expect(result.current.canSend).toBe(false);
    expect(result.current.pushQuestion('Why?').message).toBe(
      'Only the host can add questions to the shared board',
    );
    window.removeEventListener(EVENT, onPush);
    expect(onPush).not.toHaveBeenCalled();
  });

  it('lets a guest the open board takes cards from (a study board editor) send', () => {
    mocks.collab = { isHost: false, isCollaborating: true, room: 'ROOM' };
    act(() =>
      publishRailSnapshot(
        {
          tools: new Set(),
          shared: EMPTY_SHARED_RAIL,
          sharedLayer: true,
          present: true,
          canEdit: true,
          available: true,
        },
        runtime,
      ),
    );
    const onPush = (event: Event) => {
      (event as CustomEvent<{ added?: number }>).detail.added = 1;
    };
    window.addEventListener(EVENT, onPush);
    const { result } = renderHook(() => useSendToBoard(), { wrapper });
    expect(result.current.canSend).toBe(true);
    let outcome: ReturnType<typeof result.current.pushQuestion> | undefined;
    act(() => {
      outcome = result.current.pushQuestion('Why?');
    });
    window.removeEventListener(EVENT, onPush);
    expect(outcome?.added).toBe(1);
    expect(mocks.recordEvent).toHaveBeenCalledWith(
      'question',
      'Why?',
      undefined,
      expect.anything(),
    );

    // A read-only guest, or one the rail is hidden from, still cannot.
    act(() =>
      publishRailSnapshot(
        {
          tools: new Set(),
          shared: EMPTY_SHARED_RAIL,
          sharedLayer: true,
          present: true,
          canEdit: false,
          available: true,
        },
        runtime,
      ),
    );
    expect(renderHook(() => useSendToBoard()).result.current.canSend).toBe(false);
    act(() =>
      publishRailSnapshot({ tools: new Set(), shared: EMPTY_SHARED_RAIL, sharedLayer: false }),
    );
  });
});
