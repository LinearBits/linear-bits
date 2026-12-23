/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useInterviewBoardPersistence } from './useInterviewBoardPersistence';
import { clearBoardSaveError, getStudioState } from './console/studioStore';
import { composeSessionCanvas, flushInterviewBoard } from './boardFlushRegistry';
import type { SubDocSnapshot } from '@/surfaces/collaboration/collab/protocol/subdocProtocol';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  subDocs: {} as Record<string, SubDocSnapshot>,
  sessionId: 'sess-1',
  storedCanvas: null as unknown,
}));

vi.mock('./console/StudioSessionProvider', () => ({
  useStudioSessionActions: () => ({ getCanvas: () => mocks.storedCanvas }),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    isHost: true,
    isCollaborating: true,
    session: { kind: 'interview', sessionId: mocks.sessionId },
    subDocs: mocks.subDocs,
  }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: null }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => false,
}));

vi.mock('@/surfaces/collaboration/collab/yjs/yjsSubdocBinding', () => ({
  bindSubdocRoot: vi.fn(),
  readSubdocPanel: () => null,
}));

vi.mock('@/platform/api/interviewApi', () => ({
  saveInterviewSessionPatch: (...args: unknown[]) => mocks.update(...(args as [])),
}));

const board = (rev: number): Record<string, SubDocSnapshot> => ({
  wb: { nodeId: 'wb', kind: 'whiteboard', rev, payload: { elements: [{ id: `e${rev}` }] } },
});

const savedElementIds = (call: number) =>
  (
    mocks.update.mock.calls[call] as [string, { canvas: { elements: { id: string }[] } }]
  )[1].canvas.elements.map((e) => e.id);

const savedSessionId = (call: number) => (mocks.update.mock.calls[call] as [string])[0];

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  mocks.update.mockReset();
  mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
  mocks.subDocs = board(1);
  mocks.sessionId = 'sess-1';
  mocks.storedCanvas = null;
  // The studio store is module-level and has no reset helper — without this the
  // board error leaks into the next spec (and into other files in the run).
  clearBoardSaveError();
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
});

describe('useInterviewBoardPersistence', () => {
  it('waits for the already-sent whiteboard revision before ending the interview', async () => {
    let acknowledge!: (result: { ok: boolean; status: number }) => void;
    mocks.update.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          acknowledge = resolve;
        }),
    );
    renderHook(() => useInterviewBoardPersistence(), { wrapper });
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(mocks.update).toHaveBeenCalledOnce();

    let ended = false;
    const flush = flushInterviewBoard(mocks.sessionId, runtime).then(() => {
      ended = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(ended).toBe(false);

    acknowledge({ ok: true, status: 200 });
    await flush;
    expect(ended).toBe(true);
  });

  it('collapses a burst of board revisions into one debounced PATCH', () => {
    const { rerender } = renderHook(() => useInterviewBoardPersistence());

    act(() => {
      vi.advanceTimersByTime(200);
    });
    mocks.subDocs = board(2);
    rerender();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    mocks.subDocs = board(3);
    rerender();

    expect(mocks.update).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(savedElementIds(0)).toEqual(['e3']);
  });

  // One `canvas` column holds the scene, the room board's copy and the end
  // snapshot, and the server replaces it whole: the scene alone dropped the rest.
  it('keeps the room board’s copy in the canvas it saves', () => {
    mocks.sessionId = 'sess-composed';
    composeSessionCanvas('sess-composed', { ideaBoard: { notes: [] } }, { code: 'kept' }, runtime);
    renderHook(() => useInterviewBoardPersistence(), { wrapper });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const canvas = (mocks.update.mock.calls[0] as [string, { canvas: Record<string, unknown> }])[1]
      .canvas;
    expect(canvas).toEqual({ code: 'kept', ideaBoard: { notes: [] }, elements: [{ id: 'e1' }] });
  });

  // Under the relay fallback no room-board copy is written first: the stored
  // canvas the session was read with is the base, or the end snapshot is lost.
  it('keeps the stored canvas in the first save this tab makes', () => {
    mocks.sessionId = 'sess-seeded';
    mocks.storedCanvas = { code: 'end snapshot', ideaBoard: { notes: [1] } };
    renderHook(() => useInterviewBoardPersistence());
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const canvas = (mocks.update.mock.calls[0] as [string, { canvas: Record<string, unknown> }])[1]
      .canvas;
    expect(canvas).toMatchObject({
      code: 'end snapshot',
      ideaBoard: { notes: [1] },
      elements: [{ id: 'e1' }],
    });
  });

  it('arms a fresh debounce for edits made after a save', async () => {
    const { rerender } = renderHook(() => useInterviewBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);

    mocks.subDocs = board(2);
    rerender();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(savedElementIds(1)).toEqual(['e2']);
  });

  it('flushes the outgoing session board when the session id changes mid-debounce', () => {
    const { rerender } = renderHook(() => useInterviewBoardPersistence());

    act(() => {
      vi.advanceTimersByTime(200);
    });
    mocks.subDocs = board(2);
    rerender();
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.sessionId = 'sess-2';
    mocks.subDocs = board(5);
    rerender();

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(savedSessionId(0)).toBe('sess-1');
    expect(savedElementIds(0)).toEqual(['e2']);
  });

  it('reports a board save error once the retries are exhausted, and clears it on a later save', async () => {
    mocks.update.mockResolvedValue({ ok: false, status: 500, data: null });
    const { rerender } = renderHook(() => useInterviewBoardPersistence());

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    // Still retrying — the host shouldn't see an error the hook may yet recover from.
    expect(getStudioState().boardSaveError).toBeNull();

    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
    }
    expect(getStudioState().boardSaveError).toContain('Whiteboard not saved');

    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    mocks.subDocs = board(2);
    rerender();
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });

    expect(getStudioState().boardSaveError).toBeNull();
  });

  // A 3 s debounce dies with the tab: closing the window or backgrounding a
  // phone lost the last strokes. The page-hide flush goes out with keepalive.
  it('flushes the pending board with keepalive when the page is hidden', () => {
    renderHook(() => useInterviewBoardPersistence());
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(mocks.update).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update.mock.calls[0]?.[2]).toEqual({ keepalive: true });
    expect(savedElementIds(0)).toEqual(['e1']);

    // Nothing new since: a visibility change must not resend the same rev.
    act(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  // The server seals the board once the session ends (409). That is not a
  // connection problem and nothing later will land either: no retry, no banner.
  it('treats a 409 as the board being sealed, with no retry and no error banner', async () => {
    mocks.update.mockResolvedValue({ ok: false, status: 409, data: null });
    renderHook(() => useInterviewBoardPersistence());

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
    }
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(getStudioState().boardSaveError).toBeNull();
  });

  it('flushes the pending board on unmount', () => {
    const { unmount } = renderHook(() => useInterviewBoardPersistence());
    unmount();

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(savedElementIds(0)).toEqual(['e1']);
  });
});
