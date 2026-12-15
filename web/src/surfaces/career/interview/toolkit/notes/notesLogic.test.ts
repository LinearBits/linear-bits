import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import { initialNotesState, notesToMarkdown, reduceNotes } from './notesLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 1 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 2 };

describe('notesLogic', () => {
  it('adds, toggles, and guards removal by author or host', () => {
    let state = reduceNotes(
      initialNotesState(),
      { type: 'add', list: 'actions', id: 'i1', text: 'Send follow-up', ownerName: 'Ada' },
      ada,
    );
    expect(state.actions[0]).toMatchObject({
      text: 'Send follow-up',
      ownerName: 'Ada',
      done: false,
      authorName: 'Ada',
    });
    state = reduceNotes(state, { type: 'toggle', list: 'actions', id: 'i1' }, host);
    expect(state.actions[0]!.done).toBe(true);
    const other: ToolContext = { ...ada, fromId: 'z' };
    expect(reduceNotes(state, { type: 'remove', list: 'actions', id: 'i1' }, other)).toBe(state);
    expect(
      reduceNotes(state, { type: 'remove', list: 'actions', id: 'i1' }, host).actions,
    ).toHaveLength(0);
  });

  it('host reorders and clears; guests cannot', () => {
    let state = reduceNotes(
      initialNotesState(),
      { type: 'add', list: 'agenda', id: '1', text: 'Intro' },
      host,
    );
    state = reduceNotes(state, { type: 'add', list: 'agenda', id: '2', text: 'Coding' }, host);
    expect(
      reduceNotes(state, { type: 'move', list: 'agenda', id: '2', direction: 'up' }, ada),
    ).toBe(state);
    state = reduceNotes(state, { type: 'move', list: 'agenda', id: '2', direction: 'up' }, host);
    expect(state.agenda.map((i) => i.id)).toEqual(['2', '1']);
    expect(reduceNotes(state, { type: 'clear', list: 'agenda' }, ada)).toBe(state);
    expect(reduceNotes(state, { type: 'clear', list: 'agenda' }, host).agenda).toHaveLength(0);
  });

  it('logs asked questions with who asked and exports everything', () => {
    let state = reduceNotes(
      initialNotesState(),
      { type: 'ask', id: 'q1', questionId: 'two-sum', text: 'Two sum?' },
      ada,
    );
    state = reduceNotes(state, { type: 'ask', id: 'q1', questionId: 'two-sum', text: 'dup' }, ada);
    expect(state.asked).toHaveLength(1);
    state = reduceNotes(
      state,
      { type: 'add', list: 'decisions', id: 'd1', text: 'Go with Postgres' },
      host,
    );
    const md = notesToMarkdown(state);
    expect(md).toContain('## Decisions\n- Go with Postgres');
    expect(md).toContain('- Two sum? — _Ada_');
    // The asker may take it back; someone else may not.
    expect(reduceNotes(state, { type: 'unask', id: 'q1' }, { ...ada, fromId: 'zz' })).toBe(state);
    expect(reduceNotes(state, { type: 'unask', id: 'q1' }, ada).asked).toHaveLength(0);
    expect(reduceNotes(state, { type: 'unask', id: 'q1' }, host).asked).toHaveLength(0);
  });
});
