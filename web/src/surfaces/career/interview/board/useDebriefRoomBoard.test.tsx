/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { setDebriefMode } from '@/surfaces/career/interview/console/studioStore';
import {
  clearRoomBoardSnapshot,
  getRoomBoardSnapshot,
  setRoomBoardSnapshot,
} from './localIdeaBoardDoc';
import { useDebriefRoomBoard } from './useDebriefRoomBoard';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  installAppRuntime(runtime);
});

afterEach(() => {
  cleanup();
  setDebriefMode(false);
  clearRoomBoardSnapshot(runtime);
});

describe('useDebriefRoomBoard', () => {
  it('keeps the room copy when the host leaves the page mid-debrief', () => {
    const room = new Y.Doc();
    setRoomBoardSnapshot(room, runtime);
    setDebriefMode(true);
    const first = renderHook(() => useDebriefRoomBoard(true, false), { wrapper });
    expect(first.result.current).toBe(room);
    first.unmount();
    expect(getRoomBoardSnapshot(runtime)).toBe(room);
    const back = renderHook(() => useDebriefRoomBoard(true, false), { wrapper });
    expect(back.result.current).toBe(room);
  });

  it('drops the copy when the page closes with no debrief open, or the debrief ends', () => {
    setRoomBoardSnapshot(new Y.Doc(), runtime);
    const view = renderHook(() => useDebriefRoomBoard(false, true), { wrapper });
    expect(view.result.current).toBeNull();
    view.unmount();
    expect(getRoomBoardSnapshot(runtime)).toBeNull();

    setRoomBoardSnapshot(new Y.Doc(), runtime);
    setDebriefMode(true);
    const debrief = renderHook(({ on }) => useDebriefRoomBoard(on, false), {
      initialProps: { on: true },
      wrapper,
    });
    setDebriefMode(false);
    debrief.rerender({ on: false });
    expect(getRoomBoardSnapshot(runtime)).toBeNull();
  });
});
