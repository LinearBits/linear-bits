/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { composeSessionCanvas, flushInterviewBoard } from '../boardFlushRegistry';
import { addIdeaNote } from './ideaBoardDocument';
import { addIdeaPage } from './ideaBoardPages';
import { SESSION_BOARD_KEY } from './ideaBoardSessionCopy';
import { useRoomBoardPersistence } from './useRoomBoardPersistence';

const state = vi.hoisted(() => ({
  doc: null as unknown,
  save: vi.fn(),
  boardSaveError: null as string | null,
  markError: vi.fn(),
  clearError: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    isHost: true,
    isCollaborating: true,
    room: 'ROOM1',
    session: { kind: 'interview', sessionId: 'sess-1' },
  }),
}));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: state.doc, synced: true }),
}));
vi.mock('../console/StudioSessionProvider', () => ({
  useStudioSessionData: () => ({ canvas: { code: 'kept' } }),
}));
vi.mock('../console/studioStore', () => ({
  markBoardSaveError: state.markError,
  clearBoardSaveError: state.clearError,
  getStudioState: () => ({ boardSaveError: state.boardSaveError }),
}));
vi.mock('@/platform/api/interviewApi', () => ({ saveInterviewSessionPatch: state.save }));

const savedBoard = (call: number) =>
  (state.save.mock.calls[call]![1] as { canvas: Record<string, unknown> }).canvas[
    SESSION_BOARD_KEY
  ];

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  vi.useFakeTimers();
  state.doc = new Y.Doc();
  state.save.mockReset().mockResolvedValue({ ok: true, status: 200 });
  state.boardSaveError = null;
  state.markError.mockReset().mockImplementation((msg: string) => {
    state.boardSaveError = msg;
  });
  state.clearError.mockReset().mockImplementation(() => {
    state.boardSaveError = null;
  });
});

/** A save the test settles by hand. */
function deferredSave() {
  let settle: (result: { ok: boolean; status: number }) => void = () => undefined;
  state.save.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        settle = resolve;
      }),
  );
  return (result = { ok: true, status: 200 }) => settle(result);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('useRoomBoardPersistence', () => {
  it('saves the cards that fit when the board is over the server canvas cap', async () => {
    const doc = state.doc as Y.Doc;
    for (let i = 0; i < 150; i += 1)
      addIdeaNote(doc, { x: i * 300, y: 0 }, 'host', null, {
        kind: 'code',
        title: `Solution ${i}`,
        body: `// ${i}\n${'x'.repeat(19_000)}`,
      });
    renderHook(() => useRoomBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    const canvas = (state.save.mock.calls[0]![1] as { canvas: Record<string, unknown> }).canvas;
    expect(new TextEncoder().encode(JSON.stringify(canvas)).byteLength).toBeLessThanOrEqual(
      2 << 20,
    );
    expect(canvas.code).toBe('kept');
    const notes = (savedBoard(0) as { notes: { title: string }[] }).notes;
    expect(notes.length).toBeGreaterThan(80);
    expect(notes.length).toBeLessThan(150);
    // The interview's own cards are the newest; the oldest go first.
    expect(notes.at(-1)?.title).toBe('Solution 149');
    expect(notes.some((note) => note.title === 'Solution 0')).toBe(false);
  });

  it('saves a new page too, not only card edits', async () => {
    const doc = state.doc as Y.Doc;
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    renderHook(() => useRoomBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.save).toHaveBeenCalledTimes(1);
    addIdeaPage(doc, 'Deep dive');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.save).toHaveBeenCalledTimes(2);
    expect(savedBoard(1)).toBeTruthy();
  });

  // The whiteboard's autosave writes the same `canvas` column, which the server
  // replaces whole: the board copy used to send the canvas as loaded, putting
  // back the scene from before every stroke the whiteboard had saved since.
  it('keeps the whiteboard’s latest scene and the stored keys in the copy', async () => {
    const doc = state.doc as Y.Doc;
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    composeSessionCanvas('sess-1', { elements: [{ id: 'stroke' }] }, undefined, runtime);
    renderHook(() => useRoomBoardPersistence(), { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    const canvas = (state.save.mock.calls[0]![1] as { canvas: Record<string, unknown> }).canvas;
    expect(canvas.elements).toEqual([{ id: 'stroke' }]);
    expect(canvas.code).toBe('kept');
    expect(canvas[SESSION_BOARD_KEY]).toBeTruthy();
  });

  it('writes the pending copy when the tab goes away, with keepalive', async () => {
    const doc = state.doc as Y.Doc;
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    renderHook(() => useRoomBoardPersistence());
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(state.save).toHaveBeenCalledWith('sess-1', expect.anything(), { keepalive: true });
  });

  it('says so when the copy keeps failing, and clears it once a save lands', async () => {
    const doc = state.doc as Y.Doc;
    state.save.mockResolvedValue({ ok: false, status: 503 });
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    renderHook(() => useRoomBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.markError).not.toHaveBeenCalled();
    addIdeaNote(doc, { x: 400, y: 0 }, 'host', null, { kind: 'idea', title: 'Two' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.markError).toHaveBeenCalledTimes(1);
    state.save.mockResolvedValue({ ok: true, status: 200 });
    addIdeaNote(doc, { x: 800, y: 0 }, 'host', null, { kind: 'idea', title: 'Three' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.clearError).toHaveBeenCalledTimes(1);
  });

  it('leaves the whiteboard’s warning alone when its own copy lands', async () => {
    state.boardSaveError = 'Whiteboard not saved — check your connection';
    addIdeaNote(state.doc as Y.Doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    renderHook(() => useRoomBoardPersistence());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.save).toHaveBeenCalledTimes(1);
    expect(state.clearError).not.toHaveBeenCalled();
  });

  it('clears its warning when the writer goes (a relay drop), so a reconnect starts clean', async () => {
    state.save.mockResolvedValue({ ok: false, status: 503 });
    const doc = state.doc as Y.Doc;
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    const { unmount } = renderHook(() => useRoomBoardPersistence());
    for (const x of [400, 800]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      addIdeaNote(doc, { x, y: 0 }, 'host', null, { kind: 'idea', title: String(x) });
    }
    expect(state.boardSaveError).toContain('Board copy not saved');
    unmount();
    expect(state.boardSaveError).toBeNull();
  });

  it('does not count a refused keepalive flush on a hidden tab toward the warning', async () => {
    state.save.mockResolvedValue({ ok: false, status: 0 });
    const doc = state.doc as Y.Doc;
    renderHook(() => useRoomBoardPersistence());
    for (const x of [0, 400, 800]) {
      addIdeaNote(doc, { x, y: 0 }, 'host', null, { kind: 'idea', title: String(x) });
      await act(async () => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    expect(state.save).toHaveBeenCalledTimes(3);
    expect(state.markError).not.toHaveBeenCalled();
  });

  it('sends one copy at a time, and the End flush waits for the one in flight', async () => {
    const doc = state.doc as Y.Doc;
    addIdeaNote(doc, { x: 0, y: 0 }, 'host', null, { kind: 'idea', title: 'One' });
    const settleFirst = deferredSave();
    renderHook(() => useRoomBoardPersistence(), { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(state.save).toHaveBeenCalledTimes(1);

    // An edit while the first PATCH is out: End's flush must not start a second
    // one alongside it, nor return before both have landed.
    addIdeaNote(doc, { x: 400, y: 0 }, 'host', null, { kind: 'idea', title: 'Two' });
    let flushed = false;
    const flush = flushInterviewBoard(undefined, runtime).then(() => {
      flushed = true;
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(state.save).toHaveBeenCalledTimes(1);
    expect(flushed).toBe(false);

    await act(async () => {
      settleFirst();
      await flush;
    });
    expect(state.save).toHaveBeenCalledTimes(2);
    expect(flushed).toBe(true);
    // The later copy went out last, with the later edit in it.
    const notes = (savedBoard(1) as { notes: unknown[] }).notes;
    expect(notes).toHaveLength(2);
  });
});
