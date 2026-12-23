/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { writeSignedInHint } from '@/store/auth/signedInHint';
import { addStudyAgendaItem, addStudyProblem, readStudyBoard } from './studyBoardDocument';
import {
  exportLocalStudyBoardToRemote,
  getLocalStudyBoardDoc,
  LOCAL_STUDY_BOARD_STORAGE_KEY,
  resetLocalStudyBoard,
} from './localStudyBoardDoc';
import { uint8ArrayToBase64 } from '../board/localIdeaBoardDoc';
import { resetBoardLocalOwnerForTests, syncBoardLocalOwner } from '../board/boardLocalOwner';
import { seedLiveRoom } from '../board/seedLiveRoom';

describe('local study board document', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
    resetLocalStudyBoard(runtime);
    localStorage.clear();
    vi.useRealTimers();
  });

  it('saves the desk and restores it on the next open', () => {
    vi.useFakeTimers();
    const doc = getLocalStudyBoardDoc(runtime);
    addStudyAgendaItem(doc, 'Solve BFS', 'Amina');
    vi.advanceTimersByTime(500);
    const saved = localStorage.getItem(LOCAL_STUDY_BOARD_STORAGE_KEY);
    expect(saved).toBeTruthy();
    resetLocalStudyBoard(runtime);
    localStorage.setItem(LOCAL_STUDY_BOARD_STORAGE_KEY, saved!);
    expect(readStudyBoard(getLocalStudyBoardDoc(runtime)).agenda[0]?.text).toBe('Solve BFS');
  });

  it('seeds an empty room and leaves a room that already has a problem', () => {
    const local = getLocalStudyBoardDoc(runtime);
    addStudyProblem(local, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    const remote = new Y.Doc();
    expect(exportLocalStudyBoardToRemote(remote, runtime)).toBe(true);
    expect(readStudyBoard(remote).problems[0]?.title).toBe('Shortest Path');

    const occupied = new Y.Doc();
    addStudyProblem(occupied, { id: 'two-sum', title: 'Two Sum', difficulty: 'Easy' }, 'Leo');
    expect(exportLocalStudyBoardToRemote(occupied, runtime)).toBe(false);
    expect(readStudyBoard(occupied).problems.map((problem) => problem.id)).toEqual(['two-sum']);
    remote.destroy();
    occupied.destroy();
  });

  it('folds another tab into this one without treating it as a local edit', () => {
    const doc = getLocalStudyBoardDoc(runtime);
    addStudyAgendaItem(doc, 'Mine', 'Amina');
    const undo = new Y.UndoManager(doc.getMap('study-agenda-v1'));
    const other = new Y.Doc();
    addStudyAgendaItem(other, 'Theirs', 'Leo');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LOCAL_STUDY_BOARD_STORAGE_KEY,
        newValue: uint8ArrayToBase64(Y.encodeStateAsUpdate(other)),
      }),
    );
    expect(
      readStudyBoard(doc)
        .agenda.map((item) => item.text)
        .sort(),
    ).toEqual(['Mine', 'Theirs']);
    expect(undo.canUndo()).toBe(false);
    other.destroy();
  });

  it('writes a pending save when the page closes', () => {
    vi.useFakeTimers();
    const doc = getLocalStudyBoardDoc(runtime);
    addStudyAgendaItem(doc, 'Last step', 'Amina');
    expect(localStorage.getItem(LOCAL_STUDY_BOARD_STORAGE_KEY)).toBeNull();
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(LOCAL_STUDY_BOARD_STORAGE_KEY)).toBeTruthy();
  });
});

describe('the study desk on a shared browser', () => {
  const DESK = LOCAL_STUDY_BOARD_STORAGE_KEY;
  let runtime: AppRuntime;
  /** A verified sign-in (or out, with null) as AuthProvider records it. */
  function signIn(account: string | null) {
    writeSignedInHint(!!account, account ?? undefined);
    syncBoardLocalOwner(runtime);
  }
  const agenda = (doc: Y.Doc) => readStudyBoard(doc).agenda.map((item) => item.text);
  const pageHide = () => window.dispatchEvent(new Event('pagehide'));

  beforeEach(() => {
    runtime = createTestRuntime();
    vi.useRealTimers();
    resetLocalStudyBoard(runtime);
    localStorage.clear();
    resetBoardLocalOwnerForTests(runtime);
  });
  afterEach(() => {
    resetLocalStudyBoard(runtime);
    signIn(null);
    localStorage.clear();
    resetBoardLocalOwnerForTests(runtime);
  });

  it("keeps each account's desk under its own key and starts another account empty", () => {
    signIn('alice');
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Alice plan', 'Alice');
    pageHide();
    expect(localStorage.getItem(`${DESK}@alice`)).toBeTruthy();
    expect(localStorage.getItem(DESK)).toBeNull();

    signIn('bob');
    expect(agenda(getLocalStudyBoardDoc(runtime))).toEqual([]);
    signIn('alice');
    expect(agenda(getLocalStudyBoardDoc(runtime))).toEqual(['Alice plan']);
  });

  it('shows a guest after an account an empty desk', () => {
    signIn('alice');
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Private plan', 'Alice');
    announceAccountStateCleared();
    writeSignedInHint(false);
    expect(agenda(getLocalStudyBoardDoc(runtime))).toEqual([]);
    expect(localStorage.getItem(`${DESK}@alice`)).toBeTruthy();
  });

  it('gives a desk saved before keys were tagged to the first account that loads it', () => {
    const legacy = new Y.Doc();
    addStudyAgendaItem(legacy, 'Old desk', 'Someone');
    localStorage.setItem(DESK, uint8ArrayToBase64(Y.encodeStateAsUpdate(legacy)));
    signIn('alice');
    expect(agenda(getLocalStudyBoardDoc(runtime))).toEqual(['Old desk']);
    expect(localStorage.getItem(DESK)).toBeNull();
    signIn('bob');
    expect(agenda(getLocalStudyBoardDoc(runtime))).toEqual([]);
  });

  it("never seeds a new study room from another account's desk", () => {
    signIn('alice');
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Alice only', 'Alice');
    signIn('bob');
    const room = new Y.Doc();
    seedLiveRoom(
      room,
      {
        studyLike: true,
        problemCanvas: false,
        room: 'room-b',
        interviewCards: 'share',
        host: { id: 'bob', name: 'Bob' },
      },
      runtime,
    );
    expect(agenda(room)).toEqual([]);
    // Alice's own next room does start from it.
    signIn('alice');
    const hers = new Y.Doc();
    expect(exportLocalStudyBoardToRemote(hers, runtime)).toBe(true);
    expect(agenda(hers)).toEqual(['Alice only']);
  });
});
