/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { addIdeaNote, readIdeaBoard, updateIdeaNote } from './ideaBoardDocument';
import {
  clearRoomBoardSnapshot,
  exportLocalIdeaBoardToRemote,
  getLocalIdeaBoardDoc,
  getRoomBoardSnapshot,
  resetLocalIdeaBoard,
  subscribeRoomBoardSnapshot,
  trackRoomBoard,
} from './localIdeaBoardDoc';

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  clearRoomBoardSnapshot(runtime);
  resetLocalIdeaBoard(runtime);
});

describe('room board snapshot', () => {
  it('keeps the room board as it was left, after the room document is gone', () => {
    const local = getLocalIdeaBoardDoc(runtime);
    const id = addIdeaNote(local, { x: 0, y: 0 }, 'host', null, { kind: 'code', body: 'pass' })!;
    const room = new Y.Doc();
    expect(exportLocalIdeaBoardToRemote(room, undefined, undefined, runtime)).toBe(true);
    const listener = vi.fn();
    const unsubscribe = subscribeRoomBoardSnapshot(listener, runtime);
    const stop = trackRoomBoard(room, runtime);
    expect(listener).toHaveBeenCalledTimes(1);
    updateIdeaNote(room, id, { body: 'return sorted(nums)' });
    addIdeaNote(room, { x: 10, y: 10 }, 'guest', null, { kind: 'question', title: 'Why?' });
    stop();
    room.destroy();
    const snapshot = readIdeaBoard(getRoomBoardSnapshot(runtime)!);
    expect(snapshot.notes.find((note) => note.id === id)?.body).toBe('return sorted(nums)');
    expect(snapshot.notes).toHaveLength(2);
    unsubscribe();
  });

  it("never writes the candidate's work into the host's own board", () => {
    const local = getLocalIdeaBoardDoc(runtime);
    const id = addIdeaNote(local, { x: 0, y: 0 }, 'host', null, { kind: 'code', body: 'pass' })!;
    const room = new Y.Doc();
    exportLocalIdeaBoardToRemote(room, undefined, undefined, runtime);
    trackRoomBoard(room, runtime)();
    updateIdeaNote(room, id, { body: 'candidate answer' });
    expect(readIdeaBoard(local).notes[0]?.body).toBe('pass');
  });

  it('is dropped when the debrief is done', () => {
    trackRoomBoard(new Y.Doc(), runtime)();
    expect(getRoomBoardSnapshot(runtime)).not.toBeNull();
    clearRoomBoardSnapshot(runtime);
    expect(getRoomBoardSnapshot(runtime)).toBeNull();
  });
});
