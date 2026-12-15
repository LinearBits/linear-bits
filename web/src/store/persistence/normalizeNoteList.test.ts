import { describe, expect, it } from 'vitest';
import {
  normalizeNoteList,
  normalizeNoteText,
  normalizeNoteTimestamp,
  type NormalizedNote,
} from './normalizeNoteList';

// `maxId` is comfortably longer than '__proto__': `normalizeRecordItemId`
// slices before it checks the reserved names, so a cap short enough to truncate
// '__proto__' would let the truncation smuggle it past that guard. Real callers
// cap at 120-160, so the reserved check is the one that fires there.
const BASE = { max: 3, maxId: 16, maxTitle: 6, maxBody: 10 } as const;

describe('normalizeNoteText', () => {
  it('trims and caps, and blanks anything that is not a string', () => {
    expect(normalizeNoteText('  hello world  ', 5)).toBe('hello');
    expect(normalizeNoteText(42, 5)).toBe('');
    expect(normalizeNoteText(undefined, 5)).toBe('');
  });
});

describe('normalizeNoteTimestamp', () => {
  it('truncates rather than rounds, and floors at zero', () => {
    expect(normalizeNoteTimestamp(4.8)).toBe(4);
    expect(normalizeNoteTimestamp(-1)).toBe(0);
    expect(normalizeNoteTimestamp(Number.NaN)).toBe(0);
    expect(normalizeNoteTimestamp('7')).toBe(0);
  });
});

describe('normalizeNoteList', () => {
  it('trims and caps id, title, body and timestamp', () => {
    expect(
      normalizeNoteList<NormalizedNote>(
        [
          {
            id: ' keep-this-id-is-far-too-long ',
            title: '  Cue text  ',
            body: ' Remember all of this. ',
            createdAt: 4.8,
          },
        ],
        BASE,
      ),
    ).toEqual([{ id: 'keep-this-id-is-', title: 'Cue te', body: 'Remember a', createdAt: 4 }]);
  });

  it('drops duplicates, unusable ids and blank cards, and stops at max', () => {
    const notes = normalizeNoteList<NormalizedNote>(
      [
        { id: 'a', title: 'One', body: 'Body', createdAt: 1 },
        { id: 'a', title: 'Dup', body: 'Body', createdAt: 2 },
        { id: '__proto__', title: 'Unsafe', body: 'Body', createdAt: 3 },
        { id: 'nu\0l', title: 'NUL', body: 'Body', createdAt: 4 },
        { id: '   ', title: 'Blank id', body: 'Body', createdAt: 5 },
        { id: 'b', title: ' ', body: 'Body', createdAt: 6 },
        { id: 'c', title: 'Title', body: '  ', createdAt: 7 },
        'not a record',
        { id: 'd', title: 'Two', body: 'Body', createdAt: 8 },
        { id: 'e', title: 'Three', body: 'Body', createdAt: 9 },
        { id: 'f', title: 'Four', body: 'Body', createdAt: 10 },
      ],
      BASE,
    );

    expect(notes.map(({ id }) => id)).toEqual(['a', 'd', 'e']);
  });

  it('returns an empty list for anything that is not an array', () => {
    expect(normalizeNoteList<NormalizedNote>({ notes: [] }, BASE)).toEqual([]);
    expect(normalizeNoteList<NormalizedNote>(undefined, BASE)).toEqual([]);
  });

  it('lets a lab widen its note through extra, over the normalized base', () => {
    type WideNote = NormalizedNote & { updatedAt: number; familyId: string | null };
    expect(
      normalizeNoteList<WideNote>(
        [
          { id: 'a', title: 'One', body: 'Body', createdAt: 1, familyId: ' graphs ' },
          { id: 'b', title: 'Two', body: 'Body', createdAt: 2, updatedAt: 9.9 },
        ],
        {
          ...BASE,
          extra: (raw, base) => ({
            updatedAt: normalizeNoteTimestamp(raw.updatedAt) || base.createdAt,
            familyId: normalizeNoteText(raw.familyId, 8) || null,
          }),
        },
      ),
    ).toEqual([
      { id: 'a', title: 'One', body: 'Body', createdAt: 1, updatedAt: 1, familyId: 'graphs' },
      { id: 'b', title: 'Two', body: 'Body', createdAt: 2, updatedAt: 9, familyId: null },
    ]);
  });
});
