/** @vitest-environment happy-dom */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import * as Y from 'yjs';
import {
  getLocalIdeaBoardDoc,
  exportLocalIdeaBoardToRemote,
  resetLocalIdeaBoard,
  LOCAL_IDEA_BOARD_SAVE_EVENT,
  LOCAL_IDEA_BOARD_STORAGE_KEY,
  base64ToUint8Array,
  uint8ArrayToBase64,
} from './localIdeaBoardDoc';
import { addIdeaNote, addIdeaSection, readIdeaBoard } from './ideaBoardDocument';
import { SOLO_AUTHOR, addThread, readComments, replyThread } from './ideaBoardComments';

describe('localIdeaBoardDoc', () => {
  let runtime: AppRuntime;
  beforeEach(() => {
    runtime = createTestRuntime();
    resetLocalIdeaBoard(runtime);
    localStorage.clear();
    vi.useRealTimers();
  });

  it('creates and returns a local Y.Doc instance', () => {
    const doc = getLocalIdeaBoardDoc(runtime);
    expect(doc).toBeInstanceOf(Y.Doc);
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('reports a failed save once and clears it when saving works again', () => {
    vi.useFakeTimers();
    const errors: Array<string | null> = [];
    const onSave = (event: Event) => errors.push((event as CustomEvent<string | null>).detail);
    window.addEventListener(LOCAL_IDEA_BOARD_SAVE_EVENT, onSave);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const doc = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Solo', null, { title: 'One' });
    vi.advanceTimersByTime(500);
    addIdeaNote(doc, { x: 0, y: 200 }, 'Solo', null, { title: 'Two' });
    vi.advanceTimersByTime(500);
    full.mockRestore();
    addIdeaNote(doc, { x: 0, y: 400 }, 'Solo', null, { title: 'Three' });
    vi.advanceTimersByTime(500);
    quiet.mockRestore();
    window.removeEventListener(LOCAL_IDEA_BOARD_SAVE_EVENT, onSave);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/too large to save/);
    expect(errors[1]).toBeNull();
  });

  it('saves updates to localStorage and restores on next access', async () => {
    vi.useFakeTimers();
    const doc = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(doc, { x: 100, y: 150 }, 'Solo User', null, {
      title: 'Solo Note',
      body: 'Testing solo board',
    });

    expect(readIdeaBoard(doc).notes).toHaveLength(1);

    // Fast-forward debounce timer
    vi.advanceTimersByTime(500);

    const saved = localStorage.getItem(LOCAL_IDEA_BOARD_STORAGE_KEY);
    expect(saved).toBeTruthy();

    // Reset instance and simulate re-opening
    resetLocalIdeaBoard(runtime);
    // But keep localStorage populated
    localStorage.setItem(LOCAL_IDEA_BOARD_STORAGE_KEY, saved!);

    const restoredDoc = getLocalIdeaBoardDoc(runtime);
    const snapshot = readIdeaBoard(restoredDoc);
    expect(snapshot.notes).toHaveLength(1);
    expect(snapshot.notes[0]?.title).toBe('Solo Note');
    expect(snapshot.notes[0]?.body).toBe('Testing solo board');
  });

  it('keeps an empty "New section" across a reload', () => {
    vi.useFakeTimers();
    // Its only card may sit in the private layer, which this doc never sees.
    const sectionId = addIdeaSection(getLocalIdeaBoardDoc(runtime), { x: 0, y: 0 });
    vi.advanceTimersByTime(500);
    const saved = localStorage.getItem(LOCAL_IDEA_BOARD_STORAGE_KEY)!;

    resetLocalIdeaBoard(runtime);
    localStorage.setItem(LOCAL_IDEA_BOARD_STORAGE_KEY, saved);

    expect(
      readIdeaBoard(getLocalIdeaBoardDoc(runtime)).sections.map((section) => section.id),
    ).toEqual([sectionId]);
  });

  it('merges local notes into a remote collaborative doc', () => {
    const localDoc = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(localDoc, { x: 50, y: 80 }, 'Host User', null, {
      title: 'Imported Note',
    });

    const remoteDoc = new Y.Doc();
    expect(readIdeaBoard(remoteDoc).notes).toHaveLength(0);

    const merged = exportLocalIdeaBoardToRemote(remoteDoc, undefined, undefined, runtime);
    expect(merged).toBe(true);

    const remoteSnapshot = readIdeaBoard(remoteDoc);
    expect(remoteSnapshot.notes).toHaveLength(1);
    expect(remoteSnapshot.notes[0]?.title).toBe('Imported Note');
  });

  it('hands comments written on the solo board to the host when it seeds a room', () => {
    const localDoc = getLocalIdeaBoardDoc(runtime);
    const note = addIdeaNote(localDoc, { x: 0, y: 0 }, 'Host User', null, { title: 'Plan' })!;
    const thread = addThread(localDoc, note, 'Start with the brute force', SOLO_AUTHOR)!;
    replyThread(localDoc, thread, 'Then a heap', SOLO_AUTHOR);

    const remoteDoc = new Y.Doc();
    expect(
      exportLocalIdeaBoardToRemote(remoteDoc, undefined, { id: 'host-1', name: 'Grace' }, runtime),
    ).toBe(true);
    const [copied] = readComments(remoteDoc);
    expect(copied).toMatchObject({ authorId: 'host-1', authorName: 'Grace' });
    expect(copied!.replies[0]).toMatchObject({ authorId: 'host-1', authorName: 'Grace' });
    // The solo board keeps its own "You".
    expect(readComments(localDoc)[0]?.authorId).toBe(SOLO_AUTHOR.id);
  });

  it("folds in another tab's save, off this tab's undo stack", () => {
    const doc = getLocalIdeaBoardDoc(runtime);
    const mine = addIdeaNote(doc, { x: 0, y: 0 }, 'Solo', null, { title: 'Mine' })!;
    const undo = new Y.UndoManager(doc.getMap('idea-board-notes-v1'));
    const other = new Y.Doc();
    const theirs = addIdeaNote(other, { x: 0, y: 200 }, 'Solo', null, { title: 'Theirs' })!;
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LOCAL_IDEA_BOARD_STORAGE_KEY,
        newValue: uint8ArrayToBase64(Y.encodeStateAsUpdate(other)),
      }),
    );
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.id)
        .sort(),
    ).toEqual([mine, theirs].sort());
    expect(undo.canUndo()).toBe(false);
    // Another key, or a cleared one, changes nothing.
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'x' }));
    window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_IDEA_BOARD_STORAGE_KEY }));
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
  });

  it('round-trips updates larger than one base64 chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 7919) % 256);
    const encoded = uint8ArrayToBase64(bytes);
    expect(encoded).toBe(Buffer.from(bytes).toString('base64'));
    expect(base64ToUint8Array(encoded)).toEqual(bytes);
  });

  it('writes the pending save when the page is hidden or closed', () => {
    vi.useFakeTimers();
    const doc = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Solo', null, { title: 'Last edit' });
    expect(localStorage.getItem(LOCAL_IDEA_BOARD_STORAGE_KEY)).toBeNull();
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(LOCAL_IDEA_BOARD_STORAGE_KEY)).toBeTruthy();

    localStorage.clear();
    addIdeaNote(doc, { x: 0, y: 200 }, 'Solo', null, { title: 'Another' });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockRestore();
    expect(localStorage.getItem(LOCAL_IDEA_BOARD_STORAGE_KEY)).toBeTruthy();
  });
});
