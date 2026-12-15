/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import * as Y from 'yjs';
import * as studyBoardDocument from './studyBoardDocument';
import { getLocalStudyBoardDoc, resetLocalStudyBoard } from './localStudyBoardDoc';
import { useStudyBoardDocument } from './useStudyBoardDocument';

const connection = vi.hoisted(() => ({
  doc: null as Y.Doc | null,
  synced: true,
  status: 'connected' as 'idle' | 'connecting' | 'connected' | 'disconnected' | 'failed',
  mode: 'transport' as 'off' | 'shadow' | 'transport',
  rejoin: false,
  retry: vi.fn(),
  persistenceError: null,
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
  useYjsCollab: () => connection,
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => viewer.current };
});
beforeEach(() => {
  resetLocalStudyBoard();
  connection.doc = new Y.Doc();
  connection.synced = true;
  connection.mode = 'transport';
  connection.status = 'connected';
  connection.rejoin = false;
  viewer.current = null;
});
afterEach(() => {
  vi.restoreAllMocks();
  connection.doc?.destroy();
  connection.doc = null;
});

describe('study board document hook', () => {
  it('publishes all shared edits to the workspace as the document changes', () => {
    const { result } = renderHook(() => useStudyBoardDocument('Amina'));
    expect(result.current.ready).toBe(true);
    act(() => {
      result.current.updateBrief('Graphs practice');
    });
    expect(result.current.brief).toBe('Graphs practice');
    act(() => {
      result.current.addAgendaItem('Solve BFS');
    });
    expect(result.current.agenda[0]?.text).toBe('Solve BFS');
    act(() => {
      result.current.addProblem({ id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' });
    });
    act(() => {
      result.current.updateProblem('bfs', { status: 'working', assignee: 'Leo' });
    });
    expect(result.current.problems[0]).toMatchObject({ status: 'working', assignee: 'Leo' });
    let cardId: string | undefined;
    act(() => {
      cardId = result.current.addCard();
    });
    act(() => {
      result.current.updateCardTags(cardId!, 'graphs');
    });
    expect(result.current.cards[0]?.tags).toEqual(['graphs']);
    act(() => {
      result.current.addPost('Why BFS?', 'bfs');
    });
    expect(result.current.posts[0]?.text).toBe('Why BFS?');
  });

  it('keeps unsynced edits on the device and off the room document', () => {
    connection.synced = false;
    connection.status = 'connecting';
    const { result, rerender } = renderHook(() => useStudyBoardDocument('Amina'));
    expect(result.current.ready).toBe(true);
    expect(result.current.local).toBe(true);
    act(() => {
      result.current.addAgendaItem('Should stay local');
    });
    expect(result.current.agenda[0]?.text).toBe('Should stay local');
    expect(connection.doc?.getMap('study-agenda-v1').size).toBe(0);
    connection.synced = true;
    connection.status = 'connected';
    rerender();
    expect(result.current.local).toBe(false);
    expect(result.current.agenda).toEqual([]);
    expect(connection.doc?.getMap('study-agenda-v1').size).toBe(0);
  });

  it('edits the device copy when there is no live room', () => {
    connection.doc?.destroy();
    connection.doc = null;
    connection.mode = 'off';
    connection.synced = false;
    connection.status = 'idle';
    const { result } = renderHook(() => useStudyBoardDocument('Amina'));
    expect(result.current.ready).toBe(true);
    expect(result.current.local).toBe(true);
    act(() => {
      result.current.addAgendaItem('Plan locally');
    });
    expect(result.current.agenda[0]?.text).toBe('Plan locally');
  });

  it('waits for a room this device already held instead of staging on the desk', () => {
    connection.synced = false;
    connection.status = 'connecting';
    connection.rejoin = true;
    viewer.current = { isHost: true, isCollaborating: true };
    const { result, rerender } = renderHook(() => useStudyBoardDocument('Amina'));
    expect(result.current.ready).toBe(false);
    act(() => {
      result.current.addAgendaItem('Would be lost');
    });
    expect(result.current.agenda).toEqual([]);
    expect(studyBoardDocument.readStudyBoard(getLocalStudyBoardDoc()).agenda).toEqual([]);
    connection.synced = true;
    connection.status = 'connected';
    rerender();
    act(() => {
      result.current.addAgendaItem('In the room');
    });
    expect(connection.doc?.getMap('study-agenda-v1').size).toBe(1);
  });

  it('does not let a guest write the device desk while the room is connecting', () => {
    connection.synced = false;
    connection.status = 'connecting';
    viewer.current = { isHost: false, isCollaborating: true };
    const { result } = renderHook(() => useStudyBoardDocument('Leo'));
    expect(result.current.ready).toBe(false);
    expect(result.current.local).toBe(true);
    act(() => {
      result.current.addAgendaItem('Should not land');
    });
    expect(result.current.agenda).toEqual([]);
    expect(connection.doc?.getMap('study-agenda-v1').size).toBe(0);
  });

  it('holds a guest to the room policy: View writes nothing, Comment only posts', () => {
    const guestWith = (boardShare: Record<string, unknown>, locked = false) => ({
      isHost: false,
      isCollaborating: true,
      session: { kind: 'study', interviewRuntime: { boardShare, locked } },
    });
    viewer.current = guestWith({ guestAccess: 'edit' }, true);
    const locked = renderHook(() => useStudyBoardDocument('Leo'));
    expect(locked.result.current.canEdit).toBe(false);
    expect(locked.result.current.canDiscuss).toBe(false);
    act(() => {
      locked.result.current.addAgendaItem('Should not land');
      locked.result.current.addPost('Nor this');
    });
    expect(connection.doc?.getMap('study-agenda-v1').size).toBe(0);
    expect(connection.doc?.getMap('study-discussion-v1').size).toBe(0);
    locked.unmount();

    viewer.current = guestWith({ guestAccess: 'comment' });
    const commenting = renderHook(() => useStudyBoardDocument('Leo'));
    act(() => {
      commenting.result.current.updateBrief('Rewritten by a guest');
      commenting.result.current.addPost('A question');
    });
    expect(commenting.result.current.brief).toBe('');
    expect(commenting.result.current.posts.map((post) => post.text)).toEqual(['A question']);
  });

  it('leaves a spectator watching whatever access the host gives guests', () => {
    viewer.current = {
      isHost: false,
      isCollaborating: true,
      role: 'spectator',
      session: { kind: 'study', interviewRuntime: { boardShare: { guestAccess: 'edit' } } },
    };
    const { result } = renderHook(() => useStudyBoardDocument('Watcher'));
    expect(result.current.canEdit).toBe(false);
    expect(result.current.canDiscuss).toBe(false);
    act(() => {
      result.current.updateBrief('Not from a watcher');
      result.current.addPost('Nor this');
      result.current.toggleReaction('post', '👍');
    });
    expect(connection.doc?.getText('study-brief-v1').toString()).toBe('');
    expect(connection.doc?.getMap('study-discussion-v1').size).toBe(0);
  });

  it('re-reads once per transaction and keeps its actions stable', () => {
    const readSpy = vi.spyOn(studyBoardDocument, 'readStudyBoard');
    const { result } = renderHook(() => useStudyBoardDocument('Amina'));
    const { addPost, updateProblem } = result.current;
    readSpy.mockClear();
    act(() => {
      connection.doc!.transact(() => {
        studyBoardDocument.addStudyProblem(
          connection.doc!,
          { id: 'bfs', title: 'BFS', difficulty: 'Medium' },
          'Leo',
        );
        studyBoardDocument.updateStudyProblem(connection.doc!, 'bfs', { status: 'working' });
        studyBoardDocument.addStudyPost(connection.doc!, 'Why BFS?', 'Leo', 'bfs');
      });
    });
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(result.current.problems[0]).toMatchObject({ id: 'bfs', status: 'working' });
    expect(result.current.addPost).toBe(addPost);
    expect(result.current.updateProblem).toBe(updateProblem);
  });

  it('keeps an unsynced first-time guest waiting across a relay reconnect blip instead of exposing localDoc', () => {
    studyBoardDocument.addStudyAgendaItem(getLocalStudyBoardDoc(), 'Solo private agenda', 'Me');
    connection.synced = false;
    connection.status = 'connecting';
    viewer.current = { isHost: false, isCollaborating: true, role: 'player' };
    const { result, rerender } = renderHook(() => useStudyBoardDocument('Guest'));
    expect(result.current.ready).toBe(false);
    expect(result.current.agenda).toEqual([]);

    // Relay socket briefly drops while Hocuspocus is still syncing:
    viewer.current = { isHost: false, isCollaborating: false, role: 'player' };
    rerender();
    expect(result.current.ready).toBe(false);
    expect(result.current.agenda).toEqual([]);
  });

  it('batches addAgendaItems in one Y.Doc transaction and caps without flooding toasts', () => {
    const readSpy = vi.spyOn(studyBoardDocument, 'readStudyBoard');
    const { result } = renderHook(() => useStudyBoardDocument('Amina'));
    readSpy.mockClear();
    const seeds = Array.from(
      { length: studyBoardDocument.STUDY_BOARD_LIMITS.agenda + 5 },
      (_, i) => `Task ${i}`,
    );
    act(() => {
      result.current.addAgendaItems(seeds);
    });
    expect(result.current.agenda).toHaveLength(studyBoardDocument.STUDY_BOARD_LIMITS.agenda);
    expect(readSpy).toHaveBeenCalledTimes(1);
  });
});
