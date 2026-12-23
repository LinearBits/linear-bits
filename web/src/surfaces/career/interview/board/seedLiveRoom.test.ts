/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import * as Y from 'yjs';
import { addIdeaNote, ideaBoardMaps, insertIdeaLink, readIdeaBoard } from './ideaBoardDocument';
import { addThread, readComments } from './ideaBoardComments';
import { getLocalIdeaBoardDoc, resetLocalIdeaBoard } from './localIdeaBoardDoc';
import {
  copyPrivateLayer,
  privateLayerDoc,
  privateLayerKey,
  resetPrivateLayers,
} from './ideaBoardPrivateLayer';
import { sharedRailMap } from './boardToolRail';
import { ideaBoardRunMap, readIdeaBoardRun } from './ideaBoardRun';
import { seedLiveRoom } from './seedLiveRoom';
import { addStudyAgendaItem, addStudyProblem, readStudyBoard } from '../study/studyBoardDocument';
import { getLocalStudyBoardDoc, resetLocalStudyBoard } from '../study/localStudyBoardDoc';

describe('seed live room', () => {
  let runtime: AppRuntime;
  beforeEach(() => {
    runtime = createTestRuntime();
    resetLocalIdeaBoard(runtime);
    resetLocalStudyBoard(runtime);
    resetPrivateLayers({ clear: true }, runtime);
    localStorage.clear();
  });

  it('gives an empty study room the local idea board and the local desk', () => {
    const ideas = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(ideas, { x: 0, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Rubric',
      meta: { panel: 'scorecard' },
    });
    addIdeaNote(ideas, { x: 200, y: 0 }, 'Host', null, { title: 'Warm-up' });
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Solve BFS', 'Host');
    const remote = new Y.Doc();
    seedLiveRoom(
      remote,
      {
        studyLike: true,
        problemCanvas: false,
        room: 'STUDY',
        interviewCards: 'share',
        host: { id: 'host-1', name: 'Host' },
      },
      runtime,
    );
    expect(readIdeaBoard(remote).notes.map((note) => note.title)).toEqual(['Warm-up']);
    expect(readStudyBoard(remote).agenda[0]?.text).toBe('Solve BFS');
    remote.destroy();
  });

  it('does not replace a study room that already has a problem', () => {
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Local only', 'Host');
    const remote = new Y.Doc();
    addStudyProblem(remote, { id: 'two-sum', title: 'Two Sum', difficulty: 'Easy' }, 'Leo');
    seedLiveRoom(
      remote,
      {
        studyLike: true,
        problemCanvas: false,
        room: 'STUDY',
        interviewCards: 'host',
        host: null,
      },
      runtime,
    );
    expect(readStudyBoard(remote).problems.map((problem) => problem.id)).toEqual(['two-sum']);
    expect(readStudyBoard(remote).agenda).toEqual([]);
    remote.destroy();
  });

  it('leaves a problem canvas idea board alone and still seeds an empty desk', () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Host', null, {
      title: 'Prep board',
    });
    addStudyAgendaItem(getLocalStudyBoardDoc(runtime), 'Recall the pattern', 'Host');
    const remote = new Y.Doc();
    seedLiveRoom(
      remote,
      {
        studyLike: true,
        problemCanvas: true,
        room: 'CANVAS',
        interviewCards: 'host',
        host: null,
      },
      runtime,
    );
    expect(readIdeaBoard(remote).notes).toEqual([]);
    expect(readStudyBoard(remote).agenda[0]?.text).toBe('Recall the pattern');
    remote.destroy();
  });

  it('keeps the prep board out of a study room that only uses the desk', () => {
    addIdeaNote(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 }, 'Host', null, {
      title: 'Private prep',
    });
    const remote = new Y.Doc();
    addStudyAgendaItem(remote, 'Group agenda', 'Leo');
    seedLiveRoom(
      remote,
      {
        studyLike: true,
        problemCanvas: false,
        room: 'STUDY',
        interviewCards: 'host',
        host: null,
      },
      runtime,
    );
    expect(readIdeaBoard(remote).notes).toEqual([]);
    expect(readStudyBoard(remote).agenda.map((item) => item.text)).toEqual(['Group agenda']);
    remote.destroy();
  });

  it('leaves a solo rehearsal running flow and live show at home', () => {
    const ideas = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(ideas, { x: 0, y: 0 }, 'Host', null, { title: 'Warm-up' });
    ideaBoardRunMap(ideas).set('status', 'running');
    ideaBoardRunMap(ideas).set('startedAt', 1);
    sharedRailMap(ideas).set('pins', ['timer']);
    sharedRailMap(ideas).set('session', { tool: 'timer' });
    const remote = new Y.Doc();
    seedLiveRoom(
      remote,
      {
        studyLike: false,
        problemCanvas: false,
        room: 'ROOM',
        interviewCards: 'share',
        host: null,
      },
      runtime,
    );
    expect(readIdeaBoard(remote).notes.map((note) => note.title)).toEqual(['Warm-up']);
    expect(readIdeaBoardRun(remote).status).toBe('idle');
    expect(sharedRailMap(remote).get('session')).toBeUndefined();
    expect(sharedRailMap(remote).get('pins')).toEqual(['timer']);
    expect(ideaBoardRunMap(ideas).get('status')).toBe('running');
    remote.destroy();
  });

  it('seeds a room once, never again after the group empties it', () => {
    const ideas = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(ideas, { x: 0, y: 0 }, 'Host', null, { title: 'Warm-up' });
    const remote = new Y.Doc();
    const options = {
      studyLike: false,
      problemCanvas: false,
      room: 'ROOM',
      interviewCards: 'share' as const,
      host: null,
    };
    seedLiveRoom(remote, options, runtime);
    const [note] = readIdeaBoard(remote).notes;
    expect(note?.title).toBe('Warm-up');
    ideaBoardMaps(remote).notes.delete(note!.id);
    expect(readIdeaBoard(remote).notes).toEqual([]);
    // The host reloads: a new tab, the same room document.
    const reloaded = new Y.Doc();
    Y.applyUpdate(reloaded, Y.encodeStateAsUpdate(remote));
    seedLiveRoom(reloaded, options, runtime);
    expect(readIdeaBoard(reloaded).notes).toEqual([]);
    remote.destroy();
    reloaded.destroy();
  });

  it('copies private-layer notes and links across problem-canvas and live-room private docs and purges dropped interview card threads', () => {
    const sourceKey = 'problem:host:two-sum';
    const roomCode = 'LIVE1';
    addIdeaNote(privateLayerDoc(sourceKey, runtime), { x: 10, y: 20 }, 'Host', null, {
      title: 'My private hint',
    });
    const remote = new Y.Doc();
    seedLiveRoom(
      remote,
      {
        studyLike: true,
        problemCanvas: sourceKey,
        room: roomCode,
        interviewCards: 'host',
        host: { id: 'p_host', name: 'Host' },
      },
      runtime,
    );
    expect(
      readIdeaBoard(privateLayerDoc(privateLayerKey(roomCode), runtime)).notes.map((n) => n.title),
    ).toEqual(['My private hint']);
    remote.destroy();

    // Link-only private layer (no notes/sections) still copies across layers:
    const linkOnlyFrom = 'problem:host:links-only';
    const linkOnlyTo = 'room:LINKSONLY';
    insertIdeaLink(
      privateLayerDoc(linkOnlyFrom, runtime),
      'shared-a',
      'shared-b',
      undefined,
      'private-edge',
    );
    copyPrivateLayer(linkOnlyFrom, linkOnlyTo, runtime);
    expect(ideaBoardMaps(privateLayerDoc(linkOnlyTo, runtime)).links.size).toBe(1);

    // Study room dropping interview cards also purges comment threads on those cards:
    const solo = getLocalIdeaBoardDoc(runtime);
    const rubric = addIdeaNote(solo, { x: 0, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Rubric',
    })!;
    const shared = addIdeaNote(solo, { x: 200, y: 0 }, 'Host', null, { title: 'Warm-up' })!;
    addThread(solo, rubric, 'Confidential rubric comment', { id: 'local-self', name: 'You' });
    addThread(solo, shared, 'Public warm-up comment', { id: 'local-self', name: 'You' });
    const studyRemote = new Y.Doc();
    seedLiveRoom(
      studyRemote,
      {
        studyLike: true,
        problemCanvas: false,
        room: 'STUDY2',
        interviewCards: 'host',
        host: { id: 'p_host', name: 'Host' },
      },
      runtime,
    );
    expect(readComments(studyRemote).map((t) => t.text)).toEqual(['Public warm-up comment']);
    studyRemote.destroy();
  });
});
