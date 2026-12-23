// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import * as Y from 'yjs';
import { ideaBoardMaps } from './ideaBoardDocument';
import { base64ToUint8Array } from './localIdeaBoardDoc';
import {
  encodeProblemCanvas,
  getProblemCanvasDoc,
  keepProblemCanvasBoard,
  markProblemCanvasSeeded,
  markProblemCanvasSent,
  mergeProblemCanvas,
  problemCanvasUnsent,
  restoreProblemCanvas,
  snapshotProblemCanvas,
  problemCanvasLayerKey,
  problemCanvasState,
  problemCanvasStorageKey,
  resetProblemCanvas,
  resetProblemCanvasDocs,
  retainProblemCanvasDoc,
} from './problemCanvasDoc';

function addCard(doc: Y.Doc, id: string) {
  const card = new Y.Map<unknown>();
  card.set('title', id);
  ideaBoardMaps(doc).notes.set(id, card);
}

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
});
afterEach(() => {
  resetProblemCanvasDocs({ clear: true }, runtime);
  localStorage.clear();
});

describe('study canvas documents', () => {
  it('restores an account checkpoint without cloning or replacing a private layer', () => {
    const canvas = getProblemCanvasDoc('two-sum', 'ada', runtime);
    const privateLayer = new Y.Doc();
    try {
      addCard(canvas, 'shared-note');
      addCard(privateLayer, 'private-note');
      const captured = base64ToUint8Array(encodeProblemCanvas(canvas));
      ideaBoardMaps(canvas).notes.delete('shared-note');
      restoreProblemCanvas(canvas, { shared: captured, private: null }, privateLayer);
      expect(Array.from(ideaBoardMaps(canvas).notes.keys())).toEqual(['shared-note']);
      expect(Array.from(ideaBoardMaps(privateLayer).notes.keys())).toEqual(['private-note']);
    } finally {
      privateLayer.destroy();
    }
  });

  it('keeps one document per problem, saved under its own key', async () => {
    const twoSum = getProblemCanvasDoc('two-sum', 'ada', runtime);
    expect(getProblemCanvasDoc('two-sum', 'ada', runtime)).toBe(twoSum);
    expect(getProblemCanvasDoc('three-sum', 'ada', runtime)).not.toBe(twoSum);
    // Another account on the same browser has a canvas of its own.
    expect(getProblemCanvasDoc('two-sum', 'grace', runtime)).not.toBe(twoSum);
    expect(problemCanvasLayerKey('two-sum', 'ada')).toBe('problem:ada:two-sum');

    addCard(twoSum, 'brief');
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(localStorage.getItem(problemCanvasStorageKey('two-sum', 'ada'))).toBeTruthy();
    expect(localStorage.getItem(problemCanvasStorageKey('three-sum', 'ada'))).toBeNull();
    expect(localStorage.getItem(problemCanvasStorageKey('two-sum', 'grace'))).toBeNull();

    // A fresh tab reads the same canvas back.
    resetProblemCanvasDocs(undefined, runtime);
    expect(ideaBoardMaps(getProblemCanvasDoc('two-sum', 'ada', runtime)).notes.has('brief')).toBe(
      true,
    );
    expect(ideaBoardMaps(getProblemCanvasDoc('two-sum', 'grace', runtime)).notes.size).toBe(0);
  });

  it('resets in place: every card goes, the layout is marked to be laid out again', () => {
    const doc = getProblemCanvasDoc('two-sum', 'ada', runtime);
    addCard(doc, 'a');
    ideaBoardMaps(doc).session.set('timer', 5);
    markProblemCanvasSeeded(doc, 100);
    expect(problemCanvasState(doc)).toEqual({ seededAt: 100, resetAt: null });

    resetProblemCanvas(doc, 200);
    expect(ideaBoardMaps(doc).notes.size).toBe(0);
    expect(ideaBoardMaps(doc).session.size).toBe(0);
    expect(problemCanvasState(doc)).toEqual({ seededAt: null, resetAt: 200 });
  });

  it('merges the account copy, and a reset on another device removes the same cards here', () => {
    const here = getProblemCanvasDoc('two-sum', 'ada', runtime);
    addCard(here, 'shared');
    const elsewhere = new Y.Doc();
    expect(mergeProblemCanvas(elsewhere, encodeProblemCanvas(here))).toBe(true);
    addCard(elsewhere, 'made-elsewhere');
    resetProblemCanvas(elsewhere);
    addCard(elsewhere, 'after-reset');

    mergeProblemCanvas(here, encodeProblemCanvas(elsewhere));
    expect([...ideaBoardMaps(here).notes.keys()]).toEqual(['after-reset']);
    expect(problemCanvasState(here).resetAt).not.toBeNull();
    expect(mergeProblemCanvas(here, 'not base64 at all')).toBe(false);
  });
});

describe('study canvas lifecycle', () => {
  it('resets the private layer too, and undoes a reset exactly', () => {
    const doc = getProblemCanvasDoc('two-sum', 'ada', runtime);
    const privateDoc = new Y.Doc();
    addCard(doc, 'mine');
    addCard(privateDoc, 'private');
    markProblemCanvasSeeded(doc, 100);
    const before = snapshotProblemCanvas(doc, privateDoc);

    resetProblemCanvas(doc, 200, privateDoc);
    expect(ideaBoardMaps(doc).notes.size).toBe(0);
    expect(ideaBoardMaps(privateDoc).notes.size).toBe(0);

    // The layout may already have been laid out again before the learner undoes.
    addCard(doc, 'study:problem');
    restoreProblemCanvas(doc, before, privateDoc);
    expect([...ideaBoardMaps(doc).notes.keys()]).toEqual(['mine']);
    expect([...ideaBoardMaps(privateDoc).notes.keys()]).toEqual(['private']);
    expect(problemCanvasState(doc).seededAt).toBe(100);
  });

  it('undoes a reset on a canvas holding a list root, without stopping short', () => {
    const doc = new Y.Doc();
    doc.getArray<string>('agenda').push(['intro']);
    addCard(doc, 'mine');
    const before = snapshotProblemCanvas(doc);

    resetProblemCanvas(doc, 200);
    restoreProblemCanvas(doc, before);
    expect([...ideaBoardMaps(doc).notes.keys()]).toEqual(['mine']);
  });

  it('keeps only the board after a live room', () => {
    const doc = getProblemCanvasDoc('two-sum', 'ada', runtime);
    addCard(doc, 'card');
    const room = new Y.Doc();
    Y.applyUpdate(room, Y.encodeStateAsUpdate(doc));
    room.getText('study-brief-v1').insert(0, 'Guest notes');
    room.getMap('study-discussion-v1').set('post', 'Hi from a guest');
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(room));

    keepProblemCanvasBoard(doc);
    expect(ideaBoardMaps(doc).notes.has('card')).toBe(true);
    const copy = new Y.Doc();
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(doc));
    expect(copy.getText('study-brief-v1').toString()).toBe('');
    expect(copy.getMap('study-discussion-v1').size).toBe(0);
  });

  // Every canvas opened in a tab stayed in memory, each with a storage
  // listener, for the life of the tab.
  it('lets a canvas go a few closes after no screen holds it, saving it first', () => {
    const removed = vi.spyOn(window, 'removeEventListener');
    const first = getProblemCanvasDoc('p0', 'ada', runtime);
    const release = retainProblemCanvasDoc(first, runtime);
    addCard(first, 'unsaved');
    release();
    // Recently closed: reopening is the same document.
    expect(getProblemCanvasDoc('p0', 'ada', runtime)).toBe(first);
    for (const id of ['p1', 'p2', 'p3'])
      retainProblemCanvasDoc(getProblemCanvasDoc(id, 'ada', runtime), runtime)();
    const reopened = getProblemCanvasDoc('p0', 'ada', runtime);
    expect(reopened).not.toBe(first);
    expect(ideaBoardMaps(reopened).notes.has('unsaved')).toBe(true);
    expect(removed.mock.calls.filter(([type]) => (type as string) === 'storage')).toHaveLength(1);
    removed.mockRestore();
  });

  it('never lets go of a canvas a screen still holds', () => {
    const held = getProblemCanvasDoc('held', 'ada', runtime);
    const releaseOnce = retainProblemCanvasDoc(held, runtime);
    const releaseTwice = retainProblemCanvasDoc(held, runtime);
    releaseOnce();
    releaseOnce();
    for (const id of ['a', 'b', 'c', 'd', 'e'])
      retainProblemCanvasDoc(getProblemCanvasDoc(id, 'ada', runtime), runtime)();
    expect(getProblemCanvasDoc('held', 'ada', runtime)).toBe(held);
    releaseTwice();
    expect(getProblemCanvasDoc('held', 'ada', runtime)).toBe(held);
  });

  it('remembers edits the account has not taken, deletions included', () => {
    const doc = getProblemCanvasDoc('two-sum', 'ada', runtime);
    expect(problemCanvasUnsent(doc, runtime)).toBe(false);
    addCard(doc, 'card');
    expect(problemCanvasUnsent(doc, runtime)).toBe(true);
    markProblemCanvasSent(doc, runtime);
    expect(problemCanvasUnsent(doc, runtime)).toBe(false);
    ideaBoardMaps(doc).notes.delete('card');
    expect(problemCanvasUnsent(doc, runtime)).toBe(true);
    // The account's own copy arriving is not an edit to send back.
    markProblemCanvasSent(doc, runtime);
    const other = new Y.Doc();
    addCard(other, 'from-account');
    mergeProblemCanvas(doc, encodeProblemCanvas(other));
    expect(problemCanvasUnsent(doc, runtime)).toBe(false);
  });

  it('keeps saving a canvas on screen after a guest session is created', async () => {
    vi.useFakeTimers();
    try {
      const canvas = getProblemCanvasDoc('two-sum', 'guest', runtime);
      const release = retainProblemCanvasDoc(canvas, runtime);
      addCard(canvas, 'before');
      runtime.resetAccountState();
      expect(getProblemCanvasDoc('two-sum', 'guest', runtime)).toBe(canvas);
      addCard(canvas, 'after');
      vi.advanceTimersByTime(1_000);
      const saved = new Y.Doc();
      mergeProblemCanvas(saved, localStorage.getItem(problemCanvasStorageKey('two-sum', 'guest'))!);
      expect(Array.from(ideaBoardMaps(saved).notes.keys()).sort()).toEqual(['after', 'before']);
      release();
      runtime.resetAccountState();
      expect(getProblemCanvasDoc('two-sum', 'guest', runtime)).not.toBe(canvas);
    } finally {
      vi.useRealTimers();
    }
  });
});
