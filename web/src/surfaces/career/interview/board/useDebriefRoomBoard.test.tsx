/** @vitest-environment happy-dom */
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setDebriefMode } from '@/surfaces/career/interview/console/studioStore';
import {
  clearRoomBoardSnapshot,
  getRoomBoardSnapshot,
  setRoomBoardSnapshot,
} from './localIdeaBoardDoc';
import { useDebriefRoomBoard } from './useDebriefRoomBoard';

afterEach(() => {
  cleanup();
  setDebriefMode(false);
  clearRoomBoardSnapshot();
});

describe('useDebriefRoomBoard', () => {
  it('keeps the room copy when the host leaves the page mid-debrief', () => {
    const room = new Y.Doc();
    setRoomBoardSnapshot(room);
    setDebriefMode(true);
    const first = renderHook(() => useDebriefRoomBoard(true, false));
    expect(first.result.current).toBe(room);
    first.unmount();
    expect(getRoomBoardSnapshot()).toBe(room);
    const back = renderHook(() => useDebriefRoomBoard(true, false));
    expect(back.result.current).toBe(room);
  });

  it('drops the copy when the page closes with no debrief open, or the debrief ends', () => {
    setRoomBoardSnapshot(new Y.Doc());
    const view = renderHook(() => useDebriefRoomBoard(false, true));
    expect(view.result.current).toBeNull();
    view.unmount();
    expect(getRoomBoardSnapshot()).toBeNull();

    setRoomBoardSnapshot(new Y.Doc());
    setDebriefMode(true);
    const debrief = renderHook(({ on }) => useDebriefRoomBoard(on, false), {
      initialProps: { on: true },
    });
    setDebriefMode(false);
    debrief.rerender({ on: false });
    expect(getRoomBoardSnapshot()).toBeNull();
  });
});
