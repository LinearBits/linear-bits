import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import {
  initialPollsState,
  isPollsAction,
  pollsToMarkdown,
  reclaimPolls,
  reducePolls,
  tallyPoll,
} from './pollsLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 10 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 20 };
const bea: ToolContext = { fromId: 'b', fromName: 'Bea', role: 'spectator', now: 30 };

function withPoll(multi = false, anonymous = false) {
  return reducePolls(
    initialPollsState(),
    {
      type: 'create',
      id: 'p1',
      kind: 'custom',
      question: 'Ship it?',
      options: ['Yes', 'No', ' '],
      multi,
      anonymous,
    },
    host,
  );
}

describe('pollsLogic', () => {
  it('only the host creates polls and blank options are dropped', () => {
    const state = withPoll();
    expect(state.polls[0]?.options.map((o) => o.label)).toEqual(['Yes', 'No']);
    expect(state.activeId).toBe('p1');
    expect(
      reducePolls(
        initialPollsState(),
        {
          type: 'create',
          id: 'x',
          kind: 'yesno',
          question: 'q',
          options: ['a', 'b'],
          multi: false,
          anonymous: false,
        },
        ada,
      ).polls,
    ).toHaveLength(0);
  });

  it('votes replace, retract clears, spectators may vote', () => {
    let state = withPoll();
    const yes = state.polls[0]!.options[0]!.id;
    const no = state.polls[0]!.options[1]!.id;
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada);
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [no] }, ada);
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes, no] }, bea);
    expect(state.polls[0]!.votes).toEqual({ a: [no], b: [yes] });
    const tally = tallyPoll(state.polls[0]!);
    expect(tally.voterCount).toBe(2);
    expect(tally.leader).toBeNull();
    state = reducePolls(state, { type: 'retract', pollId: 'p1' }, ada);
    expect(state.polls[0]!.votes).toEqual({ b: [yes] });
    expect(tallyPoll(state.polls[0]!).leader?.label).toBe('Yes');
  });

  it('multi polls keep every valid pick and ignore unknown ids', () => {
    let state = withPoll(true);
    const [yes, no] = state.polls[0]!.options.map((o) => o.id);
    state = reducePolls(
      state,
      { type: 'vote', pollId: 'p1', optionIds: [yes!, 'nope', no!, yes!] },
      ada,
    );
    expect(state.polls[0]!.votes.a).toEqual([yes, no]);
  });

  it('closed polls refuse votes until reopened; only the host closes', () => {
    let state = withPoll();
    const yes = state.polls[0]!.options[0]!.id;
    expect(reducePolls(state, { type: 'close', pollId: 'p1' }, ada)).toBe(state);
    state = reducePolls(state, { type: 'close', pollId: 'p1' }, host);
    expect(reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada)).toBe(state);
    state = reducePolls(state, { type: 'reopen', pollId: 'p1' }, host);
    expect(
      reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada).polls[0]!.votes.a,
    ).toEqual([yes]);
  });

  it('removing the active poll falls back to the newest remaining one', () => {
    let state = withPoll();
    state = reducePolls(
      state,
      {
        type: 'create',
        id: 'p2',
        kind: 'yesno',
        question: 'Again?',
        options: ['Y', 'N'],
        multi: false,
        anonymous: true,
      },
      host,
    );
    expect(state.activeId).toBe('p2');
    state = reducePolls(state, { type: 'remove', pollId: 'p2' }, host);
    expect(state.activeId).toBe('p1');
  });

  it('validates actions and renders markdown with voter names unless anonymous', () => {
    expect(isPollsAction({ type: 'vote', pollId: 'p', optionIds: ['x'] })).toBe(true);
    expect(isPollsAction({ type: 'vote', pollId: 'p' })).toBe(false);
    let state = withPoll();
    state = reducePolls(
      state,
      { type: 'vote', pollId: 'p1', optionIds: [state.polls[0]!.options[0]!.id] },
      ada,
    );
    expect(pollsToMarkdown(state)).toContain('- Yes: **1** (100%) — Ada');
  });

  it('anonymous polls never store voter names', () => {
    let state = withPoll(false, true);
    const yes = state.polls[0]!.options[0]!.id;
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada);
    expect(state.polls[0]!.names).toEqual({});
    expect(tallyPoll(state.polls[0]!).rows[0]!.count).toBe(1);
  });

  it('a host taking over closes an anonymous poll for good, so nobody counts twice', () => {
    let state = withPoll(false, true);
    const yes = state.polls[0]!.options[0]!.id;
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada);
    // The room's copy: the vote under a stand-in key.
    const shown = {
      ...state,
      polls: state.polls.map((poll) => ({ ...poll, votes: { 'anon-1': [yes] }, names: {} })),
    };
    let taken = reclaimPolls(shown, 99);
    expect(taken.polls[0]).toMatchObject({ status: 'closed', closedAt: 99, carried: true });
    taken = reducePolls(taken, { type: 'vote', pollId: 'p1', optionIds: [yes] }, ada);
    taken = reducePolls(taken, { type: 'reopen', pollId: 'p1' }, host);
    expect(taken.polls[0]!.status).toBe('closed');
    expect(tallyPoll(taken.polls[0]!).voterCount).toBe(1);
    // A named poll carries real ids and stays open.
    const named = withPoll(false, false);
    expect(reclaimPolls(named, 99)).toBe(named);
  });
});
