/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import * as Y from 'yjs';
import { setAudiencePreview } from './boardShareView';
import { copyIdeaSelection } from './ideaBoardClipboard';
import { addIdeaNote, ideaBoardMaps, readIdeaBoard } from './ideaBoardDocument';
import { privateLayerDoc, rememberRoomLayer, resetPrivateLayers } from './ideaBoardPrivateLayer';
import {
  clearRoomBoardSnapshot,
  getLocalIdeaBoardDoc,
  getRoomBoardSnapshot,
  resetLocalIdeaBoard,
  trackRoomBoard,
} from './localIdeaBoardDoc';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';

const yjs = vi.hoisted(() => ({
  doc: null as Y.Doc | null,
  synced: false,
  mode: 'off' as 'off' | 'transport',
  rejoin: false,
  status: 'idle' as 'idle' | 'connecting' | 'connected',
  persistenceError: null as string | null,
  retry: () => {},
}));
const viewer = vi.hoisted(() => ({
  current: null as {
    isHost: boolean;
    isCollaborating: boolean;
    role?: string;
    session?: { kind: string; interviewRuntime?: Record<string, unknown> };
  } | null,
}));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => yjs,
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => viewer.current };
});

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);
beforeEach(() => {
  runtime = createTestRuntime();
});
afterEach(() => {
  resetLocalIdeaBoard(runtime);
  yjs.doc = null;
  yjs.synced = false;
  yjs.mode = 'off';
  yjs.status = 'idle';
  yjs.rejoin = false;
  viewer.current = null;
});

describe('useIdeaBoardDocument', () => {
  it('reads the remembered page of a newly shown board once, not on every render', () => {
    const study = { doc: new Y.Doc(), key: 'study-two-sum' };
    const { rerender } = renderHook(
      ({ solo }: { solo: typeof study | null }) =>
        useIdeaBoardDocument('me', true, '', false, null, undefined, solo),
      { initialProps: { solo: null as typeof study | null } },
    );
    const getItem = vi.spyOn(window.localStorage, 'getItem');
    rerender({ solo: study });
    rerender({ solo: study });
    rerender({ solo: study });
    const pageReads = getItem.mock.calls.filter(([key]) =>
      String(key).includes('board-page:study-two-sum'),
    );
    expect(pageReads).toHaveLength(1);
    getItem.mockRestore();
  });

  it('is ready only once the solo board has been read', () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'me', null, { title: 'Saved' });
    const { result } = renderHook(() => useIdeaBoardDocument('me', true), { wrapper });
    expect(result.current.ready).toBe(true);
    expect(result.current.notes.map((note) => note.title)).toEqual(['Saved']);
  });

  it('drops the audience preview with the board it was turned on for', () => {
    const view = renderHook(() => useIdeaBoardDocument('me', true), { wrapper });
    act(() => setAudiencePreview(true, runtime));
    expect(view.result.current.canEdit).toBe(false);
    view.unmount();
    const next = renderHook(() => useIdeaBoardDocument('me', true), { wrapper });
    expect(next.result.current.canEdit).toBe(true);
    next.unmount();
  });

  it('turns a solo board read-only while its owner presents, without re-reading it', () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'me', null, { title: 'Saved' });
    const { result, rerender } = renderHook(
      ({ canEdit }: { canEdit: boolean }) => useIdeaBoardDocument('me', canEdit),
      { initialProps: { canEdit: true } },
    );
    const notes = result.current.notes;
    rerender({ canEdit: false });
    expect(result.current.canEdit).toBe(false);
    expect(result.current.notes).toBe(notes);
    rerender({ canEdit: true });
    expect(result.current.canEdit).toBe(true);
  });

  it("keeps interviewer tools off a candidate's board and refuses new ones", () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'host', null, {
      kind: 'interview',
      meta: { panel: 'scorecard' },
    });
    const { result } = renderHook(() => useIdeaBoardDocument('guest', true, 'g1', true), {
      wrapper,
    });
    expect(result.current.notes).toHaveLength(0);
    let refused: string | undefined = 'x';
    act(() => {
      refused = result.current.addNote({ x: 0, y: 0 }, null, { kind: 'interview' });
    });
    expect(refused).toBeUndefined();
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { kind: 'code', title: 'Mine' });
    });
    expect(result.current.notes.map((note) => note.kind)).toEqual(['code']);
  });

  it("keeps Session Toolkit cards (and their join codes) off a candidate's board", () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'host', null, {
      kind: 'tool',
      meta: { tool: 'notes', session: 'ABCD' },
    });
    const candidate = renderHook(() => useIdeaBoardDocument('guest', true, 'g1', true), {
      wrapper,
    });
    expect(candidate.result.current.notes).toHaveLength(0);
    let refused: string | undefined = 'x';
    act(() => {
      refused = candidate.result.current.addNote({ x: 0, y: 0 }, null, { kind: 'tool' });
    });
    expect(refused).toBeUndefined();
    const host = renderHook(() => useIdeaBoardDocument('host', true, 'h', false), { wrapper });
    expect(host.result.current.notes.map((note) => note.kind)).toEqual(['tool']);
  });

  it('shows the debrief copy of a room instead of the solo board', () => {
    const copy = new Y.Doc();
    addIdeaNote(copy, { x: 0, y: 0 }, 'guest', null, { title: 'From the room' });
    const { result } = renderHook(() => useIdeaBoardDocument('host', true, 'h', false, copy), {
      wrapper,
    });
    expect(result.current.notes.map((note) => note.title)).toEqual(['From the room']);
  });

  it("shows a saved debrief without the private cards of the tab's last room", () => {
    rememberRoomLayer('room:B', runtime);
    const layer = privateLayerDoc('room:B', runtime);
    const secret = addIdeaNote(layer, { x: 0, y: 0 }, 'Host', null, { title: 'Room B secret' })!;
    ideaBoardMaps(layer).notes.get(secret)!.set('layer', 'private');
    const live = new Y.Doc();
    try {
      const saved = new Y.Doc();
      addIdeaNote(saved, { x: 0, y: 0 }, 'guest', null, { title: 'Room A' });
      const reopened = renderHook(() => useIdeaBoardDocument('host', true, 'h', false, saved), {
        wrapper,
      });
      expect(reopened.result.current.notes.map((note) => note.title)).toEqual(['Room A']);
      reopened.unmount();
      // The copy of the room just left keeps that room's private cards.
      addIdeaNote(live, { x: 400, y: 0 }, 'guest', null, { title: 'Room B' });
      const stop = trackRoomBoard(live, runtime);
      stop();
      const copy = getRoomBoardSnapshot(runtime)!;
      const justLeft = renderHook(() => useIdeaBoardDocument('host', true, 'h', false, copy), {
        wrapper,
      });
      expect(justLeft.result.current.notes.map((note) => note.title).sort()).toEqual([
        'Room B',
        'Room B secret',
      ]);
    } finally {
      clearRoomBoardSnapshot(runtime);
      resetPrivateLayers({ clear: true }, runtime);
      live.destroy();
    }
  });

  it('keeps the host on the local board while the room has not synced', () => {
    yjs.mode = 'transport';
    yjs.synced = false;
    yjs.status = 'connecting';
    viewer.current = { isHost: true, isCollaborating: true };
    const { result } = renderHook(() => useIdeaBoardDocument('Host', true), { wrapper });
    expect(result.current.ready).toBe(true);
    expect(result.current.isSolo).toBe(true);
    expect(result.current.awaitingRoom).toBe(true);
    expect(result.current.status).toBe('connecting');
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'While connecting' });
    });
    expect(result.current.notes.map((note) => note.title)).toEqual(['While connecting']);
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes[0]?.title).toBe('While connecting');
  });

  it('does not show a rejoining host their prep board in place of the room', () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'host', null, {
      title: 'Prep only',
    });
    yjs.mode = 'transport';
    yjs.synced = false;
    yjs.status = 'connecting';
    yjs.rejoin = true;
    viewer.current = { isHost: true, isCollaborating: true };
    const { result } = renderHook(() => useIdeaBoardDocument('Host', true), { wrapper });
    expect(result.current.ready).toBe(false);
    expect(result.current.isSolo).toBe(false);
    expect(result.current.awaitingRoom).toBe(true);
    expect(result.current.notes).toEqual([]);
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Would never reach the room' });
    });
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes.map((note) => note.title)).toEqual([
      'Prep only',
    ]);
  });

  it('does not write a ?canvas= guest into their own problem canvas while joining', () => {
    const canvas = new Y.Doc();
    yjs.mode = 'transport';
    yjs.synced = false;
    yjs.status = 'connecting';
    viewer.current = { isHost: false, isCollaborating: true };
    const { result } = renderHook(() =>
      useIdeaBoardDocument('Guest', true, 'g', false, null, () => false, {
        doc: canvas,
        key: 'problem:two-sum:guest',
      }),
    );
    expect(result.current.ready).toBe(false);
    expect(result.current.isSolo).toBe(false);
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Should not land' });
    });
    expect(readIdeaBoard(canvas).notes).toEqual([]);
    canvas.destroy();
  });

  it('does not write a guest into their prep board while the room is connecting', () => {
    yjs.mode = 'transport';
    yjs.synced = false;
    yjs.status = 'connecting';
    viewer.current = { isHost: false, isCollaborating: true };
    const { result } = renderHook(() => useIdeaBoardDocument('Guest', true), { wrapper });
    expect(result.current.ready).toBe(false);
    expect(result.current.isSolo).toBe(false);
    expect(result.current.awaitingRoom).toBe(true);
    expect(result.current.status).toBe('connecting');
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Should not land' });
    });
    expect(result.current.notes).toEqual([]);
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes).toEqual([]);
  });

  it('leaves a spectator watching in a room that gives guests Comment access', () => {
    const room = new Y.Doc();
    yjs.doc = room;
    yjs.mode = 'transport';
    yjs.synced = true;
    yjs.status = 'connected';
    const session = {
      kind: 'collab',
      interviewRuntime: { boardShare: { guestAccess: 'comment' } },
    };
    viewer.current = { isHost: false, isCollaborating: true, role: 'guest', session };
    const guest = renderHook(() => useIdeaBoardDocument('Guest', true, 'g1'), { wrapper });
    expect(guest.result.current.guestAccess).toBe('comment');
    guest.unmount();

    viewer.current = { isHost: false, isCollaborating: true, role: 'spectator', session };
    const watcher = renderHook(() => useIdeaBoardDocument('Watcher', false, 's1'), { wrapper });
    expect(watcher.result.current.guestAccess).toBe('view');
    room.destroy();
  });

  it('makes a guest the owner of the cards they paste, as a duplicate does', () => {
    const source = new Y.Doc();
    const hostCard = addIdeaNote(source, { x: 0, y: 0 }, 'Host', null, {
      title: 'Copied',
      meta: { owner: 'g2' },
    })!;
    const clip = copyIdeaSelection(readIdeaBoard(source), [hostCard])!;
    const room = new Y.Doc();
    yjs.doc = room;
    yjs.mode = 'transport';
    yjs.synced = true;
    yjs.status = 'connected';
    viewer.current = {
      isHost: false,
      isCollaborating: true,
      role: 'guest',
      session: { kind: 'collab', interviewRuntime: { boardShare: { guestAccess: 'edit' } } },
    };
    const guest = renderHook(() => useIdeaBoardDocument('Guest', true, 'g1'), { wrapper });
    let pasted: string[] = [];
    act(() => {
      pasted = guest.result.current.paste(clip, { x: 40, y: 40 }, () => ({
        width: 280,
        height: 180,
      }));
    });
    expect(pasted).toHaveLength(1);
    const copy = readIdeaBoard(room).notes.find((note) => note.id === pasted[0]);
    expect(copy?.title).toBe('Copied');
    expect(copy?.meta.owner).toBe('g1');
    source.destroy();
    room.destroy();
  });
});
