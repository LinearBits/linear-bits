import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaNote,
  addIdeaStroke,
  clearIdeaStrokes,
  duplicateIdeaNote,
  ideaBoardMaps,
  isIdeaStroke,
  readIdeaBoard,
  removeIdeaStrokes,
  setIdeaNoteMedia,
  setIdeaNoteMeta,
  updateIdeaNote,
} from './ideaBoardDocument';

const note = (doc: Y.Doc, id: string) => readIdeaBoard(doc).notes.find((item) => item.id === id)!;

describe('per-kind node data', () => {
  it('publishes a new card and its metadata together without detached Yjs reads', () => {
    const doc = new Y.Doc();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const updates = vi.fn();
    doc.on('update', updates);
    try {
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, {
        kind: 'problem',
        meta: { view: 'page' },
      })!;
      expect(note(doc, id).meta).toEqual({ view: 'page' });
      expect(updates).toHaveBeenCalledTimes(1);
      expect(
        warn.mock.calls.filter(([message]) => String(message).includes('Invalid access')),
      ).toHaveLength(0);
    } finally {
      warn.mockRestore();
    }
  });

  it('merges, sanitises and deletes meta keys', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { meta: { fit: 'cover' } })!;
    setIdeaNoteMeta(doc, id, { choice: 'Redis', wrap: true, ratio: 1.5, 'bad key': 'x' });
    expect(note(doc, id).meta).toEqual({ fit: 'cover', choice: 'Redis', wrap: true, ratio: 1.5 });
    setIdeaNoteMeta(doc, id, { choice: null, ratio: Number.NaN });
    expect(note(doc, id).meta).toEqual({ fit: 'cover', wrap: true, ratio: 1.5 });
  });

  it('keeps image media out of the capped text body', () => {
    const doc = new Y.Doc();
    const big = `data:image/png;base64,${'A'.repeat(20_000)}`;
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'image' })!;
    expect(setIdeaNoteMedia(doc, id, big)).toBe(true);
    expect(note(doc, id).media).toBe(big);
    expect(setIdeaNoteMedia(doc, id, 'javascript:alert(1)')).toBe(false);
    expect(note(doc, id).media).toBe(big);
    setIdeaNoteMedia(doc, id, '');
    expect(note(doc, id).media).toBe('');
  });

  it('stores sketch strokes as an array', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'whiteboard' })!;
    expect(note(doc, id).strokes).toEqual([]);
    expect(addIdeaStroke(doc, id, '#3b82f6|3|2,4 6,8')).toBe(true);
    expect(addIdeaStroke(doc, id, '#ef4444|6|hl|10,10 20,20')).toBe(true);
    expect(addIdeaStroke(doc, id, 'not a stroke')).toBe(false);
    expect(note(doc, id).strokes).toHaveLength(2);
    removeIdeaStrokes(doc, id, [0]);
    expect(note(doc, id).strokes).toEqual(['#ef4444|6|hl|10,10 20,20']);
    clearIdeaStrokes(doc, id);
    expect(note(doc, id).strokes).toEqual([]);
    expect(isIdeaStroke('#000|2|0,0 1000,600')).toBe(true);
  });

  it('lets code cards hold long solutions while text stays capped', () => {
    const doc = new Y.Doc();
    const code = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'code' })!;
    const text = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { kind: 'idea' })!;
    updateIdeaNote(doc, code, { body: 'x'.repeat(12_000) });
    updateIdeaNote(doc, text, { body: 'x'.repeat(12_000) });
    expect(note(doc, code).body).toHaveLength(12_000);
    expect(note(doc, text).body).toHaveLength(4000);
  });

  it('duplicates carry meta, media and strokes', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, {
      kind: 'whiteboard',
      meta: { grid: true },
      strokes: ['#000|2|0,0 10,10'],
    })!;
    const copy = duplicateIdeaNote(doc, id, 'Bea')!;
    expect(note(doc, copy)).toMatchObject({ meta: { grid: true }, strokes: ['#000|2|0,0 10,10'] });
    expect(ideaBoardMaps(doc).notes.size).toBe(2);
  });
});
