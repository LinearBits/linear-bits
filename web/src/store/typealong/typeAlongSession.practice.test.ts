import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import {
  clearTypeAlongProgress,
  flushTypeAlongProgress,
  typeAlongProgressSnapshot,
} from '@/store/persistence/typeAlongProgress';
import {
  beginPick,
  cancelPick,
  commitPick,
  dispatchKey,
  disposeSession,
  ensureSession,
  getSession,
  movePick,
  patchPrefs,
  resetPracticeForSession,
  restartSession,
  setFlowMode,
  startSessionAt,
  startSessionAtLine,
  type TaSessionInputs,
} from './typeAlongSession';
import { loadBest, loadHistory, resetStats } from './typeAlongStats';
import { resetPractice } from './typeAlongPractice';

const ID = 'practice';
const ITEM = 'prob-practice-session';
// Lines: 0 `a=1`, 1 blank, 2 comment, 3 `b=2`, 4 `c=3`, 5 `d=4`.
const REFERENCE = 'a=1\n\n// note\nb=2\nc=3\nd=4';

function inputs(overrides: Partial<TaSessionInputs> = {}): TaSessionInputs {
  return {
    reference: REFERENCE,
    lang: 'go',
    itemId: ITEM,
    langIdx: 0,
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
    ...overrides,
  };
}

function typeText(text: string): void {
  for (const ch of text) dispatchKey(ID, ch);
}

function session() {
  return getSession(ID)!;
}

beforeEach(() => {
  disposeSession(ID);
  resetStats(ITEM, 0);
  resetPractice(ITEM, 0);
  clearTypeAlongProgress();
  patchPrefs({ flow: 'continuous' });
  ensureSession(ID, inputs());
});

afterEach(() => {
  disposeSession(ID);
  clearTypeAlongProgress();
});

describe('starting part-way', () => {
  it('puts the caret on the chosen line and finishes at the end', () => {
    startSessionAtLine(ID, 4);
    expect(session().range).toEqual({ from: 4, to: 5 });
    expect(session().state.cursor).toBe(REFERENCE.indexOf('c=3'));
    typeText('c=3d=4');
    expect(session().state.done).toBe(true);
    expect(session().summary?.range).toEqual({ from: 4, to: 5 });
  });

  it('snaps a blank or comment line forward to the next line of code', () => {
    startSessionAtLine(ID, 1);
    expect(session().range).toEqual({ from: 3, to: 5 });
  });

  it('snaps a pick after the last line of code back onto it, not to the top', () => {
    disposeSession(ID);
    ensureSession(ID, inputs({ reference: 'a=1\nb=2\n// done' }));
    startSessionAtLine(ID, 2);
    expect(session().range).toEqual({ from: 1, to: 1 });
    expect(session().state.cursor).toBe('a=1\n'.length);
  });

  it('treats a start on the first line of code as a whole pass', () => {
    startSessionAt(ID, { from: 2, to: 5 });
    startSessionAtLine(ID, 0);
    expect(session().range).toBeNull();
  });

  it('drills a span and stops at its last line', () => {
    startSessionAt(ID, { from: 3, to: 4 });
    typeText('b=2c=3');
    expect(session().state.done).toBe(true);
    expect(session().state.cursor).toBe(REFERENCE.indexOf('\nd=4'));
  });

  it('restarts a drill as the same drill, and a flow switch drops it', () => {
    startSessionAt(ID, { from: 3, to: 4 });
    typeText('b=2c=3');
    restartSession(ID);
    expect(session().range).toEqual({ from: 3, to: 4 });
    expect(session().state.cursor).toBe(REFERENCE.indexOf('b=2'));
    setFlowMode(ID, 'stepped');
    expect(session().range).toBeNull();
  });
});

describe('practice record', () => {
  it('counts whole passes and credits every line typed', () => {
    typeText('a=1b=2c=3d=4');
    const s = session();
    expect(s.practice?.runs).toBe(1);
    expect(s.practice?.lineReps).toEqual([1, 0, 0, 1, 1, 1]);
    expect(s.summary?.runNumber).toBe(1);
    expect(s.summary?.coverage).toEqual({ pct: 100, gained: 100 });

    restartSession(ID);
    typeText('a=1b=2c=3d=4');
    expect(session().practice?.runs).toBe(2);
    expect(session().practice?.lineReps).toEqual([2, 0, 0, 2, 2, 2]);
    expect(session().summary?.coverage).toEqual({ pct: 100, gained: 0 });
  });

  it('remembers where you stopped and clears it on finishing', () => {
    typeText('a=1b=2');
    expect(session().practice?.resumeLine).toBe(4);
    // A remount reads the record back.
    disposeSession(ID);
    ensureSession(ID, inputs());
    expect(session().practice?.resumeLine).toBe(4);
    expect(session().practice?.lineReps).toEqual([1, 0, 0, 1, 0, 0]);
    startSessionAtLine(ID, 4);
    typeText('c=3d=4');
    expect(session().practice?.resumeLine).toBeNull();
  });

  it('keeps an unfinished pass resume point through a drill over a middle span', () => {
    typeText('a=1');
    expect(session().practice?.resumeLine).toBe(3);
    startSessionAt(ID, { from: 3, to: 4 });
    typeText('b=2');
    // Mid-drill: the pass still resumes where it stopped.
    expect(session().practice?.resumeLine).toBe(3);
    typeText('c=3');
    expect(session().practice?.drills).toBe(1);
    expect(session().practice?.lineReps).toEqual([1, 0, 0, 1, 1, 0]);
    expect(session().practice?.resumeLine).toBe(3);
  });

  it('counts a drill apart and keeps it out of bests and history', () => {
    startSessionAt(ID, { from: 3, to: 4 });
    typeText('b=2c=3');
    const s = session();
    expect(s.practice?.drills).toBe(1);
    expect(s.practice?.runs).toBe(0);
    expect(s.summary?.runNumber).toBe(1);
    expect(s.summary?.records).toEqual({ wpm: false, accuracy: false, time: false });
    expect(loadBest(ITEM, 0)).toBeNull();
    expect(loadHistory(ITEM, 0)).toEqual([]);
    expect(s.summary?.coverage?.pct).toBe(50);
  });

  it('credits every line once when a stepped pass finishes', () => {
    setFlowMode(ID, 'stepped');
    typeText('a=1b=2c=3d=4');
    expect(session().state.done).toBe(true);
    expect(session().practice?.runs).toBe(1);
    expect(session().practice?.lineReps).toEqual([1, 0, 0, 1, 1, 1]);
  });

  it('keeps no record for a viewer whose records are not saved', () => {
    disposeSession(ID);
    ensureSession(ID, inputs({ savePersonalization: false }));
    typeText('a=1b=2c=3d=4');
    expect(session().practice).toBeNull();
    expect(session().summary?.coverage).toBeNull();
    // No record, no count: the summary must not call every run "#1".
    expect(session().summary?.runNumber).toBe(0);
  });

  it('keeps lines another tab saved meanwhile instead of overwriting them', () => {
    // A second tab on the same problem loaded the record before this one typed.
    ensureSession('other-tab', inputs());
    typeText('a=1b=2');
    for (const ch of 'a=1') dispatchKey('other-tab', ch);
    disposeSession('other-tab');

    disposeSession(ID);
    ensureSession(ID, inputs());
    expect(session().practice?.lineReps).toEqual([2, 0, 0, 1, 0, 0]);
  });

  it('resets the record on request', () => {
    typeText('a=1b=2');
    resetPracticeForSession(ID);
    expect(session().practice?.lineReps).toEqual([0, 0, 0, 0, 0, 0]);
    expect(session().practice?.resumeLine).toBeNull();
  });
});

describe('course progress', () => {
  const curriculumId = curriculumItemIdForTypeAlong(ITEM);
  const best = () => {
    flushTypeAlongProgress();
    return typeAlongProgressSnapshot().byItem[curriculumId]?.bestProgress ?? 0;
  };

  it('banks nothing for a drill that starts part-way', () => {
    startSessionAtLine(ID, 4);
    typeText('c=3d=4');
    expect(best()).toBe(0);
  });

  it('does not make type-along required from a drill that cannot earn progress', () => {
    // A required item with no progress revokes an already-earned completion.
    startSessionAtLine(ID, 4);
    typeText('c=3d=4');
    flushTypeAlongProgress();
    expect(typeAlongProgressSnapshot().byItem[curriculumId]?.required ?? false).toBe(false);
  });

  it('makes type-along required once a run from the top starts', () => {
    typeText('a');
    flushTypeAlongProgress();
    expect(typeAlongProgressSnapshot().byItem[curriculumId]?.required).toBe(true);
  });

  it('banks a top-down drill as the share typed, never as complete', () => {
    startSessionAt(ID, { from: 0, to: 3 });
    typeText('a=1b=2');
    expect(best()).toBe(0.5);
  });
});

describe('line picker', () => {
  it('starts from one picked line through the end', () => {
    beginPick(ID, 3);
    expect(session().pick).toEqual({ anchor: 3, head: 3 });
    movePick(ID, 4, false);
    commitPick(ID);
    expect(session().pick).toBeNull();
    expect(session().range).toEqual({ from: 4, to: 5 });
  });

  it('drills a picked span', () => {
    beginPick(ID, 5);
    movePick(ID, 3, true);
    commitPick(ID);
    expect(session().range).toEqual({ from: 3, to: 5 });
    expect(session().state.cursor).toBe(REFERENCE.indexOf('b=2'));
  });

  it('opens on a line of code and cancels without changing the run', () => {
    typeText('a=');
    beginPick(ID);
    expect(session().pick).toEqual({ anchor: 0, head: 0 });
    beginPick(ID, 1);
    expect(session().pick?.head).toBe(3);
    cancelPick(ID);
    expect(session().pick).toBeNull();
    expect(session().state.cursor).toBe(2);
  });
});
