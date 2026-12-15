import { describe, it, expect } from 'vitest';
import {
  NOTE_TAGS,
  serializeNotes,
  parseNotes,
  addNoteEntry,
  notesByQuestionId,
  groupNotesByQuestion,
  type NoteEntry,
} from './noteEntries';

const entries: NoteEntry[] = [
  { id: 'a', at: 0, tag: 'note', text: 'Kicked off' },
  { id: 'b', at: 125, questionId: 'q1', tag: 'strength', text: 'Great recursion answer' },
  { id: 'c', at: 300, tag: 'concern', text: 'Vague on tradeoffs' },
];

describe('noteEntries', () => {
  it('round-trips serialize -> parse preserving entries and freeText', () => {
    const notes = serializeNotes(entries, 'Overall solid candidate.');
    const parsed = parseNotes(notes);
    expect(parsed.entries).toEqual(entries);
    expect(parsed.freeText).toBe('Overall solid candidate.');
  });

  it('round-trips with empty freeText', () => {
    const notes = serializeNotes(entries);
    const parsed = parseNotes(notes);
    expect(parsed.entries).toEqual(entries);
    expect(parsed.freeText).toBe('');
  });

  it('parses plain notes with no block -> entries [] and freeText equals notes', () => {
    const parsed = parseNotes('Just some freeform thoughts.');
    expect(parsed.entries).toEqual([]);
    expect(parsed.freeText).toBe('Just some freeform thoughts.');
  });

  it('trims whitespace on plain notes', () => {
    const parsed = parseNotes('   padded  ');
    expect(parsed.entries).toEqual([]);
    expect(parsed.freeText).toBe('padded');
  });

  it('returns entries [] for a malformed JSON block but keeps freeText', () => {
    const notes = 'Free text here.\n\n<!--interview-entries\n{not valid json}\n-->';
    const parsed = parseNotes(notes);
    expect(parsed.entries).toEqual([]);
    expect(parsed.freeText).toBe('Free text here.');
  });

  it('returns entries [] for a valid-JSON block with invalid shape', () => {
    const notes = '<!--interview-entries\n[{"id":1,"at":"x","tag":"bogus"}]\n-->';
    const parsed = parseNotes(notes);
    expect(parsed.entries).toEqual([]);
  });

  it('serializeNotes with no entries returns just the trimmed free text', () => {
    expect(serializeNotes([], '  hi  ')).toBe('hi');
    expect(serializeNotes([])).toBe('');
  });

  it('keeps rich scratch blocks and timestamped entries independent', () => {
    const blocksJson = JSON.stringify([{ id: 'a', type: 'paragraph', content: 'BFS --> DFS' }]);
    const stored = serializeNotes(entries, 'BFS --> DFS', blocksJson);
    expect(parseNotes(stored)).toEqual({
      entries,
      freeText: 'BFS --> DFS',
      blocksJson: blocksJson.replace(/>/g, '\\u003e'),
    });
    expect(
      parseNotes(
        serializeNotes(
          [...entries, { id: 'd', at: 400, tag: 'note', text: 'later' }],
          'BFS --> DFS',
          parseNotes(stored).blocksJson,
        ),
      ).blocksJson,
    ).toBe(parseNotes(stored).blocksJson);
  });

  it('addNoteEntry appends the entry with the given id immutably', () => {
    const base: NoteEntry[] = [{ id: 'x', at: 10, tag: 'note', text: 'first' }];
    const next = addNoteEntry(base, { at: 20, tag: 'flag', text: 'second' }, 'y');
    expect(next).toHaveLength(2);
    expect(next[1]).toEqual({ id: 'y', at: 20, tag: 'flag', text: 'second' });
    expect(base).toHaveLength(1);
  });

  it('exposes NOTE_TAGS for all tags', () => {
    expect(NOTE_TAGS.map((t) => t.value)).toEqual(['note', 'strength', 'concern', 'flag']);
  });
});

describe('question threading', () => {
  const threadEntries: NoteEntry[] = [
    { id: 'a', at: 0, tag: 'note', text: 'Kicked off' },
    { id: 'b', at: 30, questionId: 'q1', tag: 'strength', text: 'Great recursion' },
    { id: 'c', at: 60, questionId: 'q2', tag: 'concern', text: 'Shaky on tradeoffs' },
    { id: 'd', at: 90, questionId: 'q1', tag: 'note', text: 'Followed up well' },
    { id: 'e', at: 120, questionId: 'gone', tag: 'flag', text: 'Deleted question note' },
  ];
  const questions = [
    { id: 'q1', text: 'Explain recursion' },
    { id: 'q2', text: 'Design a cache' },
  ];

  it('notesByQuestionId indexes only linked entries', () => {
    const byId = notesByQuestionId(threadEntries);
    expect(byId.get('q1')?.map((e) => e.id)).toEqual(['b', 'd']);
    expect(byId.get('q2')?.map((e) => e.id)).toEqual(['c']);
    expect(byId.get('gone')?.map((e) => e.id)).toEqual(['e']);
    expect(byId.has('q3')).toBe(false);
  });

  it('groups notes under questions in question order with an unlinked bucket', () => {
    const threads = groupNotesByQuestion(threadEntries, questions);
    expect(threads.map((t) => t.questionId)).toEqual(['q1', 'q2', null]);
    expect(threads[0]?.question).toBe('Explain recursion');
    expect(threads[0]?.entries.map((e) => e.id)).toEqual(['b', 'd']);
    // Unlinked bucket holds free notes and notes whose question no longer exists.
    expect(threads[2]?.question).toBeNull();
    expect(threads[2]?.entries.map((e) => e.id)).toEqual(['a', 'e']);
  });

  it('drops questions with no notes and omits the unlinked bucket when empty', () => {
    const threads = groupNotesByQuestion(
      [{ id: 'b', at: 30, questionId: 'q1', tag: 'strength', text: 'Great' }],
      questions,
    );
    expect(threads.map((t) => t.questionId)).toEqual(['q1']);
  });

  it('returns no threads for empty entries', () => {
    expect(groupNotesByQuestion([], questions)).toEqual([]);
  });
});

describe('note text containing the comment terminator', () => {
  it('round-trips "-->" without losing any entry', () => {
    const entries = [
      { id: 'a', at: 12, tag: 'note' as const, text: 'BFS --> DFS' },
      { id: 'b', at: 40, tag: 'flag' as const, text: 'later' },
    ];
    const stored = serializeNotes(entries, 'free notes');
    expect(parseNotes(stored)).toEqual({ entries, freeText: 'free notes', blocksJson: null });
  });
});
