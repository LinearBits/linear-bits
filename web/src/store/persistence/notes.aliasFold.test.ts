import { describe, expect, it } from 'vitest';
import { foldAliasedNotes, type NotesData } from './notes';

const TWIN = 'prep-arrays-trap-rain-water';
const PRIMARY = 'prep-stacks-queues-trapping-rain-water';

describe('foldAliasedNotes', () => {
  it('moves a retired twin’s note onto its primary', () => {
    const data: NotesData = {
      notes: { [TWIN]: { body: 'two pointers', updatedAt: 5 } },
      edgeCases: {},
    };
    expect(foldAliasedNotes(data).notes).toEqual({
      [PRIMARY]: { body: 'two pointers', updatedAt: 5 },
    });
  });

  it('keeps both bodies when both ids hold a note, and never stacks a copy', () => {
    const data: NotesData = {
      notes: {
        [PRIMARY]: { body: 'stack of bars', updatedAt: 3, archivedAt: 9 },
        [TWIN]: { body: 'two pointers', updatedAt: 7 },
      },
      edgeCases: {},
    };
    const folded = foldAliasedNotes(data);
    expect(folded.notes).toEqual({
      [PRIMARY]: { body: 'stack of bars\n\ntwo pointers', updatedAt: 7, archivedAt: 9 },
    });
    // Already merged (here or by the server): folding again changes nothing.
    const again = foldAliasedNotes({
      notes: { ...folded.notes, [TWIN]: { body: 'two pointers', updatedAt: 8 } },
      edgeCases: {},
    });
    expect(again.notes[PRIMARY]?.body).toBe('stack of bars\n\ntwo pointers');
  });

  it('keeps the newer edge-case checklist, which is JSON', () => {
    const data: NotesData = {
      notes: {},
      edgeCases: {
        [PRIMARY]: { body: '{"a":true}', updatedAt: 9 },
        [TWIN]: { body: '{"b":true}', updatedAt: 4 },
      },
    };
    expect(foldAliasedNotes(data).edgeCases).toEqual({
      [PRIMARY]: { body: '{"a":true}', updatedAt: 9 },
    });
  });

  it('returns canonical data unchanged', () => {
    const data: NotesData = { notes: { [PRIMARY]: { body: 'x', updatedAt: 1 } }, edgeCases: {} };
    expect(foldAliasedNotes(data)).toBe(data);
  });
});
