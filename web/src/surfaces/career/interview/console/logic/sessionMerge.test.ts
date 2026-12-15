import { describe, expect, it } from 'vitest';
import type { RubricCriterion } from '@/platform/api/interviewApi';
import type { InterviewBrief } from '@/lib/interview/interviewLaunch';
import { parseNotes, serializeNotes, type NoteEntry } from './noteEntries';
import {
  EMPTY_SESSION_DOC,
  isSessionVersionConflict,
  rebaseSessionEdits,
  type SessionDoc,
} from './sessionMerge';

const doc = (over: Partial<SessionDoc>): SessionDoc => ({ ...EMPTY_SESSION_DOC, ...over });
const crit = (id: string, score: number, comment = ''): RubricCriterion => ({
  id,
  label: id,
  score,
  comment,
});
const entry = (id: string, text: string): NoteEntry => ({ id, at: 1, tag: 'note', text });

describe('rebaseSessionEdits', () => {
  // The CB-CONSOLE-001 case: before the read landed the scorecard looked empty,
  // so picking a recommendation sent `rubric: []` — replayed whole, it erased
  // every score the session already had.
  it('keeps the server scorecard when an edit made before hydration did not touch it', () => {
    const server = doc({ rubric: [crit('a', 4), crit('b', 2)], recommendation: '' });
    const merged = rebaseSessionEdits(
      EMPTY_SESSION_DOC,
      { rubric: [], recommendation: 'hire' },
      server,
    );
    expect(merged.rubric).toEqual(server.rubric);
    expect(merged.recommendation).toBe('hire');
  });

  it('merges rubric scores per criterion when two copies scored different criteria', () => {
    const base = doc({ rubric: [crit('a', 0), crit('b', 0), crit('c', 0)] });
    const mine = { rubric: [crit('a', 3), crit('b', 0), crit('c', 0, 'clear')] };
    const server = doc({ rubric: [crit('a', 0), crit('b', 5), crit('c', 0)] });
    expect(rebaseSessionEdits(base, mine, server).rubric).toEqual([
      crit('a', 3),
      crit('b', 5),
      crit('c', 0, 'clear'),
    ]);
  });

  it('keeps criteria either side added and drops only an untouched one the other deleted', () => {
    const base = doc({ rubric: [crit('a', 1), crit('b', 1)] });
    const mine = { rubric: [crit('a', 1), crit('b', 1), crit('mine', 2)] };
    const server = doc({ rubric: [crit('a', 1), crit('theirs', 3)] });
    expect(rebaseSessionEdits(base, mine, server).rubric).toEqual([
      crit('a', 1),
      crit('theirs', 3),
      crit('mine', 2),
    ]);
  });

  it('appends notes typed here after the notes another copy saved', () => {
    const merged = rebaseSessionEdits(
      doc({ notes: 'Intro' }),
      { notes: 'Intro\nStrong on graphs' },
      doc({ notes: 'Intro\nAsked about DP' }),
    );
    expect(merged.notes).toBe('Intro\nAsked about DP\nStrong on graphs');
  });

  it('puts notes typed before the read landed after the server notes instead of over them', () => {
    expect(
      rebaseSessionEdits(EMPTY_SESSION_DOC, { notes: 'mine' }, doc({ notes: 'prior' })).notes,
    ).toBe('prior\nmine');
  });

  it('keeps timestamped note entries from both copies', () => {
    const base = serializeNotes([entry('e1', 'one')]);
    const mine = serializeNotes([entry('e1', 'one'), entry('e2', 'mine')]);
    const server = serializeNotes([entry('e1', 'one'), entry('e3', 'theirs')]);
    const merged = rebaseSessionEdits(
      doc({ notes: base }),
      { notes: mine },
      doc({ notes: server }),
    );
    expect(parseNotes(merged.notes ?? '').entries.map((e) => e.id)).toEqual(['e1', 'e3', 'e2']);
  });

  it('takes the server value of a field this copy did not change', () => {
    const merged = rebaseSessionEdits(
      doc({ recommendation: 'hire' }),
      { recommendation: 'hire', notes: 'x' },
      doc({ recommendation: 'no_hire' }),
    );
    expect(merged.recommendation).toBe('no_hire');
  });

  it('does not let brief defaults filled in here replace values the server has', () => {
    const merged = rebaseSessionEdits(
      EMPTY_SESSION_DOC,
      { brief: { objective: 'Assess design', durationMinutes: 45 } as InterviewBrief },
      doc({ brief: { objective: 'Assess design', durationMinutes: 60, role: 'SWE' } }),
    );
    expect(merged.brief).toEqual({ objective: 'Assess design', durationMinutes: 60, role: 'SWE' });
  });

  it('passes fields outside the session document through untouched', () => {
    const merged = rebaseSessionEdits(
      EMPTY_SESSION_DOC,
      { settings: { hideHints: true } as never, guestLinkEnabled: false },
      doc({}),
    );
    expect(merged).toEqual({ settings: { hideHints: true }, guestLinkEnabled: false });
  });

  it('unions and orders timeline beats from both copies', () => {
    const beat = (id: string, at: number) => ({ id, at, kind: 'marker' as const, label: id });
    const merged = rebaseSessionEdits(
      doc({ timeline: [beat('a', 1)] }),
      { timeline: [beat('a', 1), beat('c', 3)] },
      doc({ timeline: [beat('a', 1), beat('b', 2)] }),
    );
    expect(merged.timeline?.map((b) => b.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('isSessionVersionConflict', () => {
  it('matches only the version 409, not an ended board or a room-code clash', () => {
    expect(
      isSessionVersionConflict({
        ok: false,
        status: 409,
        error: 'session changed since it was loaded',
      }),
    ).toBe(true);
    expect(
      isSessionVersionConflict({
        ok: false,
        status: 409,
        error: 'session ended; the board is read-only',
      }),
    ).toBe(false);
    expect(isSessionVersionConflict({ ok: false, status: 500, error: 'conflict' })).toBe(false);
  });
});
