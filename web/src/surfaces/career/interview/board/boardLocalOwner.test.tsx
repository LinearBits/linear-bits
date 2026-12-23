/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { writeSignedInHint } from '@/store/auth/signedInHint';
import { resetBoardLocalOwnerForTests, syncBoardLocalOwner } from './boardLocalOwner';
import { addIdeaNote, readIdeaBoard } from './ideaBoardDocument';
import {
  LOCAL_IDEA_BOARD_STORAGE_KEY,
  exportLocalIdeaBoardToRemote,
  getLocalIdeaBoardDoc,
  getRoomBoardSnapshot,
  setRoomBoardSnapshot,
  resetLocalIdeaBoard,
  uint8ArrayToBase64,
} from './localIdeaBoardDoc';
import {
  lastRoomLayerKey,
  privateLayerDoc,
  rememberRoomLayer,
  resetPrivateLayers,
} from './ideaBoardPrivateLayer';
import { readScorecardDraft, updateScorecardDraft } from './scorecardDraft';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({
    doc: null,
    synced: false,
    mode: 'off',
    rejoin: false,
    status: 'idle',
    persistenceError: null,
    retry: () => {},
  }),
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => null };
});

const SOLO = LOCAL_IDEA_BOARD_STORAGE_KEY;
const titles = (doc: Y.Doc) => readIdeaBoard(doc).notes.map((note) => note.title);
/** What is saved under `key`, as card titles (null when nothing is). */
function savedTitles(key: string): string[] | null {
  const saved = localStorage.getItem(key);
  if (!saved) return null;
  const doc = new Y.Doc();
  Y.applyUpdate(
    doc,
    Uint8Array.from(atob(saved), (char) => char.charCodeAt(0)),
  );
  return titles(doc);
}
let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
});

/** A verified sign-in (or out, with null) as AuthProvider records it. */
function signIn(account: string | null) {
  writeSignedInHint(!!account, account ?? undefined);
  syncBoardLocalOwner(runtime);
}
/** Write pending saves now (what closing the tab does). */
const pageHide = () => window.dispatchEvent(new Event('pagehide'));

afterEach(() => {
  resetLocalIdeaBoard(runtime);
  resetPrivateLayers({ clear: true }, runtime);
  localStorage.clear();
  resetBoardLocalOwnerForTests(runtime);
});

describe('solo board on a shared browser', () => {
  it("keeps each account's board under its own key and starts another account empty", () => {
    signIn('alice');
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Alice', null, {
      title: 'Offer notes',
    });
    pageHide();
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Offer notes']);
    expect(localStorage.getItem(SOLO)).toBeNull();

    signIn('bob');
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual([]);
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Bob', null, { title: 'Bob plan' });
    pageHide();
    // Hidden, not deleted: Alice's board is where she left it, and comes back.
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Offer notes']);
    signIn('alice');
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual(['Offer notes']);
    expect(savedTitles(`${SOLO}@bob`)).toEqual(['Bob plan']);
  });

  it('shows a guest after an account an empty board', () => {
    signIn('alice');
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Alice', null, {
      title: 'Private plan',
    });
    // Sign-out: the cleanup announcement, then the cleared session hint.
    announceAccountStateCleared();
    writeSignedInHint(false);
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual([]);
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Private plan']);
  });

  it('gives a board saved before keys were tagged to the first account that loads it', () => {
    const legacy = new Y.Doc();
    addIdeaNote(legacy, { x: 0, y: 0 }, 'Someone', null, { title: 'Old board' });
    localStorage.setItem(SOLO, uint8ArrayToBase64(Y.encodeStateAsUpdate(legacy)));

    signIn('alice');
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual(['Old board']);
    expect(localStorage.getItem(SOLO)).toBeNull();
    signIn('bob');
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual([]);
    signIn(null);
    expect(titles(getLocalIdeaBoardDoc(runtime))).toEqual([]);
  });

  it("saves a pending edit under its own account and never re-saves it under the next one's", () => {
    signIn('alice');
    const alices = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(alices, { x: 0, y: 0 }, 'Alice', null, { title: 'Typed just now' });
    // Still inside the save debounce when Bob takes over.
    signIn('bob');
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Typed just now']);
    // A board not re-rendered yet still holds Alice's document: nothing it
    // takes is saved anywhere, and closing the tab writes nothing for Bob.
    addIdeaNote(alices, { x: 0, y: 0 }, 'Bob', null, { title: 'Late write' });
    pageHide();
    expect(localStorage.getItem(`${SOLO}@bob`)).toBeNull();
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Typed just now']);
  });

  it("never seeds a new room from another account's solo board", () => {
    signIn('alice');
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Alice', null, {
      title: 'Alice only',
    });
    signIn('bob');
    const room = new Y.Doc();
    expect(exportLocalIdeaBoardToRemote(room, undefined, undefined, runtime)).toBe(false);
    expect(titles(room)).toEqual([]);
    // Alice's own next room does start from it.
    signIn('alice');
    const hers = new Y.Doc();
    expect(exportLocalIdeaBoardToRemote(hers, undefined, undefined, runtime)).toBe(true);
    expect(titles(hers)).toEqual(['Alice only']);
  });

  it('re-renders an open board with the new owner’s documents', () => {
    signIn('alice');
    const { result } = renderHook(() => useIdeaBoardDocument('Alice', true), { wrapper });
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'On screen' });
    });
    expect(result.current.notes.map((note) => note.title)).toEqual(['On screen']);
    act(() => signIn('bob'));
    expect(result.current.notes).toEqual([]);
    act(() => signIn('alice'));
    expect(result.current.notes.map((note) => note.title)).toEqual(['On screen']);
  });

  it('drops an account’s open board the moment its session ends (an expired cookie on load)', () => {
    // The last verified account, before /me answers.
    writeSignedInHint(true, 'alice');
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Alice', null, { title: 'Hers' });
    const { result } = renderHook(() => useIdeaBoardDocument('Alice', true), { wrapper });
    expect(result.current.notes.map((note) => note.title)).toEqual(['Hers']);
    // /me says this is a guest now: the hint is cleared.
    act(() => writeSignedInHint(false));
    expect(result.current.notes).toEqual([]);
    pageHide();
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Hers']);
    expect(localStorage.getItem(SOLO)).toBeNull();
  });

  it('never hands out a document loaded for another account, even before anything synced', () => {
    signIn('alice');
    const hers = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(hers, { x: 0, y: 0 }, 'Alice', null, { title: 'Pending' });
    // Bob's session recorded (another tab), no sync in this one yet.
    writeSignedInHint(true, 'bob');
    const his = getLocalIdeaBoardDoc(runtime);
    expect(his).not.toBe(hers);
    expect(titles(his)).toEqual([]);
    expect(savedTitles(`${SOLO}@alice`)).toEqual(['Pending']);
    expect(titles(privateLayerDoc('solo', runtime))).toEqual([]);
    expect(readScorecardDraft()).toBeNull();
  });
});

describe('the debrief copy on a shared browser', () => {
  it("never shows one account's room board as another's debrief", () => {
    signIn('alice');
    const room = new Y.Doc();
    addIdeaNote(room, { x: 0, y: 0 }, 'Alice', null, { title: 'Candidate code' });
    setRoomBoardSnapshot(room, runtime);
    expect(getRoomBoardSnapshot(runtime)).toBe(room);
    // Read live, before any sync, and dropped once one runs.
    writeSignedInHint(true, 'bob');
    expect(getRoomBoardSnapshot(runtime)).toBeNull();
    syncBoardLocalOwner(runtime);
    signIn('alice');
    expect(getRoomBoardSnapshot(runtime)).toBeNull();
  });
});

describe('private and host-only layers on a shared browser', () => {
  it("keeps the host's interviewer notes out of the next account's room layer", () => {
    signIn('alice');
    rememberRoomLayer('room:ABC', runtime);
    const hers = privateLayerDoc('room:ABC', runtime);
    addIdeaNote(hers, { x: 0, y: 0 }, 'Alice', null, { title: 'Candidate seems nervous' });
    signIn('bob');
    expect(lastRoomLayerKey(runtime)).toBeNull();
    expect(titles(privateLayerDoc('room:ABC', runtime))).toEqual([]);
    const key = 'linear-pad:idea-board-private:room:ABC';
    expect(savedTitles(`${key}@alice`)).toEqual(['Candidate seems nervous']);
    expect(localStorage.getItem(`${key}@bob`)).toBeNull();
    signIn('alice');
    expect(titles(privateLayerDoc('room:ABC', runtime))).toEqual(['Candidate seems nervous']);
  });
});

describe('scorecard draft on a shared browser', () => {
  it("hides one account's evaluation from the next and keeps it for its owner", () => {
    signIn('alice');
    updateScorecardDraft({ candidateName: 'Sam', concerns: 'Weak on graphs' });
    // Still pending (autosave delay) when Bob takes over: it lands under Alice.
    signIn('bob');
    expect(readScorecardDraft()).toBeNull();
    const hers = JSON.parse(localStorage.getItem('linear-pad:scorecard-draft@alice') ?? 'null');
    expect(hers).toMatchObject({ candidateName: 'Sam', concerns: 'Weak on graphs' });
    expect(localStorage.getItem('linear-pad:scorecard-draft')).toBeNull();
    signIn('alice');
    expect(readScorecardDraft()).toMatchObject({ candidateName: 'Sam' });
  });
});
