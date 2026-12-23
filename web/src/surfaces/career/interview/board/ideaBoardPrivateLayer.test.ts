/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { addIdeaNote, readIdeaBoard } from './ideaBoardDocument';
import { uint8ArrayToBase64 } from './localIdeaBoardDoc';
import {
  PRIVATE_LAYER_SAVE_EVENT,
  privateLayerDoc,
  resetPrivateLayers,
} from './ideaBoardPrivateLayer';

const KEY = 'room:test';
const STORAGE_KEY = 'linear-pad:idea-board-private:room:test';

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  resetPrivateLayers({ clear: true }, runtime);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ideaBoardPrivateLayer saving', () => {
  it('reports only a change of save status, with the solo board event detail', () => {
    vi.useFakeTimers();
    const details: Array<string | null> = [];
    const onSave = (event: Event) => details.push((event as CustomEvent<string | null>).detail);
    window.addEventListener(PRIVATE_LAYER_SAVE_EVENT, onSave);
    const doc = privateLayerDoc(KEY, runtime);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { title: 'One' });
    vi.advanceTimersByTime(500);
    expect(details).toEqual([]);

    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    addIdeaNote(doc, { x: 0, y: 200 }, 'Me', null, { title: 'Two' });
    vi.advanceTimersByTime(500);
    addIdeaNote(doc, { x: 0, y: 400 }, 'Me', null, { title: 'Three' });
    vi.advanceTimersByTime(500);
    full.mockRestore();
    addIdeaNote(doc, { x: 0, y: 600 }, 'Me', null, { title: 'Four' });
    vi.advanceTimersByTime(500);
    window.removeEventListener(PRIVATE_LAYER_SAVE_EVENT, onSave);
    expect(details).toHaveLength(2);
    expect(details[0]).toMatch(/too large to save/);
    expect(details[1]).toBeNull();
  });

  it("folds in another tab's save of the same layer only", () => {
    const doc = privateLayerDoc(KEY, runtime);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { title: 'Mine' });
    const other = new Y.Doc();
    addIdeaNote(other, { x: 0, y: 200 }, 'Me', null, { title: 'Theirs' });
    const newValue = uint8ArrayToBase64(Y.encodeStateAsUpdate(other));
    window.dispatchEvent(new StorageEvent('storage', { key: `${STORAGE_KEY}x`, newValue }));
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue }));
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.title)
        .sort(),
    ).toEqual(['Mine', 'Theirs']);
  });

  it('writes pending saves when the page closes', () => {
    vi.useFakeTimers();
    const doc = privateLayerDoc(KEY, runtime);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Me', null, { title: 'Last edit' });
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(STORAGE_KEY)).toBeTruthy();
  });
});
