import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import { LOCAL_SELF_ID } from '../shared';
import {
  cardVotes,
  initialRetroState,
  RETRO_TOOL,
  reduceRetro,
  retroToMarkdown,
  votesUsed,
} from './retroLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 1 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 2 };
const bea: ToolContext = { fromId: 'b', fromName: 'Bea', role: 'player', now: 3 };

describe('retroLogic', () => {
  it('anyone adds cards; only the author or host edits/removes', () => {
    const col = initialRetroState().columns[0]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: '  Pair more ' },
      ada,
    );
    expect(state.cards[0]).toMatchObject({ text: 'Pair more', authorId: 'a', authorName: 'Ada' });
    expect(reduceRetro(state, { type: 'editCard', id: 'c1', text: 'nope' }, bea)).toBe(state);
    state = reduceRetro(state, { type: 'editCard', id: 'c1', text: 'Pair daily' }, host);
    expect(state.cards[0]!.text).toBe('Pair daily');
    expect(reduceRetro(state, { type: 'removeCard', id: 'c1' }, bea)).toBe(state);
    expect(reduceRetro(state, { type: 'removeCard', id: 'c1' }, ada).cards).toHaveLength(0);
  });

  it('votes only in the vote phase, capped per person, and vanish with the card', () => {
    const col = initialRetroState().columns[0]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: 'A' },
      ada,
    );
    state = reduceRetro(state, { type: 'addCard', id: 'c2', columnId: col, text: 'B' }, bea);
    expect(reduceRetro(state, { type: 'vote', cardId: 'c1' }, ada)).toBe(state);
    state = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    state = reduceRetro(state, { type: 'vote', cardId: 'c1' }, ada);
    state = reduceRetro(state, { type: 'vote', cardId: 'c1' }, ada);
    state = reduceRetro(state, { type: 'vote', cardId: 'c2' }, ada);
    expect(reduceRetro(state, { type: 'vote', cardId: 'c2' }, ada)).toBe(state);
    expect(votesUsed(state, 'a')).toBe(3);
    expect(cardVotes(state, 'c1')).toBe(2);
    state = reduceRetro(state, { type: 'unvote', cardId: 'c1' }, ada);
    expect(cardVotes(state, 'c1')).toBe(1);
    state = reduceRetro(state, { type: 'removeCard', id: 'c1' }, host);
    expect(votesUsed(state, 'a')).toBe(1);
  });

  it('host-only settings: phase, blind, template (cards survive a template swap)', () => {
    const col = initialRetroState().columns[2]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: 'Keep demos' },
      ada,
    );
    expect(reduceRetro(state, { type: 'setPhase', phase: 'vote' }, ada)).toBe(state);
    expect(reduceRetro(state, { type: 'setBlind', blind: true }, ada)).toBe(state);
    state = reduceRetro(state, { type: 'setTemplate', templateId: '4ls' }, host);
    expect(state.columns).toHaveLength(4);
    expect(state.cards).toHaveLength(1);
    // third column stays third
    expect(state.cards[0]!.columnId).toBe(state.columns[2]!.id);
    state = reduceRetro(
      state,
      { type: 'addCard', id: 'c2', columnId: state.columns[3]!.id, text: 'Fourth' },
      ada,
    );
    state = reduceRetro(state, { type: 'setTemplate', templateId: 'glad-sad-mad' }, host);
    // a vanished fourth column folds into the last one
    expect(state.cards[1]!.columnId).toBe(state.columns[2]!.id);
    expect(reduceRetro(state, { type: 'setTemplate', templateId: 'bogus' }, host)).toBe(state);
  });

  it('takes columns only the host has, and keeps every card', () => {
    const start = initialRetroState();
    const state = reduceRetro(
      start,
      { type: 'addCard', id: 'c1', columnId: start.columns[2]!.id, text: 'Keep demos' },
      ada,
    );
    const action = {
      type: 'setColumns',
      templateId: 'my-1',
      columns: [
        { title: 'Surprised us', hint: 'Good or bad' },
        { title: 'Ask for', hint: '' },
      ],
    } as const;
    expect(reduceRetro(state, { ...action, columns: [...action.columns] }, ada)).toBe(state);
    const next = reduceRetro(state, { ...action, columns: [...action.columns] }, host);
    expect(next.columns.map((column) => column.title)).toEqual(['Surprised us', 'Ask for']);
    expect(next.columns.every((column) => column.accent)).toBe(true);
    expect(next.cards[0]!.columnId).toBe(next.columns[1]!.id);
    expect(RETRO_TOOL.isState(next)).toBe(true);
    expect(reduceRetro(next, { ...action, columns: [] }, host)).toBe(next);
  });

  it('tracks action items and exports markdown sorted by votes', () => {
    const col = initialRetroState().columns[0]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: 'Low' },
      ada,
    );
    state = reduceRetro(state, { type: 'addCard', id: 'c2', columnId: col, text: 'High' }, bea);
    state = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    state = reduceRetro(state, { type: 'vote', cardId: 'c2' }, ada);
    state = reduceRetro(
      state,
      { type: 'addAction', id: 'a1', text: 'Write the ADR', ownerName: 'Bea' },
      ada,
    );
    // Only the author or the host ticks an item off, as with edit and remove.
    expect(reduceRetro(state, { type: 'toggleAction', id: 'a1' }, bea)).toBe(state);
    state = reduceRetro(state, { type: 'toggleAction', id: 'a1' }, ada);
    const md = retroToMarkdown(state);
    expect(md.indexOf('High')).toBeLessThan(md.indexOf('Low'));
    expect(md).toContain('- [x] Write the ADR — @Bea');
    // Someone else's action item is not theirs to remove; the author's is.
    expect(reduceRetro(state, { type: 'removeAction', id: 'a1' }, bea)).toBe(state);
    expect(reduceRetro(state, { type: 'removeAction', id: 'a1' }, ada).actions).toEqual([]);
    expect(reduceRetro(state, { type: 'clearBoard' }, host)).toMatchObject({
      cards: [],
      actions: [],
      phase: 'write',
    });
  });

  it('drops peer-keyed votes when a room snapshot becomes the solo session', () => {
    const col = initialRetroState().columns[0]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: 'Ship' },
      ada,
    );
    state = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    state = reduceRetro(state, { type: 'vote', cardId: 'c1' }, ada);
    state = reduceRetro(
      state,
      { type: 'vote', cardId: 'c1' },
      {
        ...host,
        fromId: LOCAL_SELF_ID,
      },
    );
    const adopted = RETRO_TOOL.adopt!(state);
    expect(adopted.phase).toBe('discuss');
    expect(Object.keys(adopted.votes)).toEqual([LOCAL_SELF_ID]);
    expect(cardVotes(adopted, 'c1')).toBe(1);
  });

  it('lets an author put back blind words a host change lost, even after votes', () => {
    const col = initialRetroState().columns[0]!.id;
    let state = reduceRetro(
      initialRetroState(),
      { type: 'addCard', id: 'c1', columnId: col, text: 'Pair more' },
      ada,
    );
    state = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    state = reduceRetro(state, { type: 'vote', cardId: 'c1' }, bea);
    // Rewording a voted card stays the facilitator's call.
    expect(reduceRetro(state, { type: 'editCard', id: 'c1', text: 'Other' }, ada)).toBe(state);
    // A promoted host only ever held the blank the room was shown.
    const lost = { ...state, cards: state.cards.map((card) => ({ ...card, text: '' })) };
    expect(retroToMarkdown(lost)).toContain('_(hidden)_');
    const back = reduceRetro(lost, { type: 'editCard', id: 'c1', text: 'Pair more' }, ada);
    expect(back.cards[0]!.text).toBe('Pair more');
    expect(reduceRetro(lost, { type: 'editCard', id: 'c1', text: 'Mine now' }, bea)).toBe(lost);
  });
});
