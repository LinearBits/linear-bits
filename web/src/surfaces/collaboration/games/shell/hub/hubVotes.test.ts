import { describe, expect, it } from 'vitest';
import { applySuggestVote, countVotesByGame, parseVotes, pruneVotes, votesEqual } from './hubVotes';

describe('applySuggestVote', () => {
  it('adds a first vote', () => {
    expect(applySuggestVote({}, 'four', 'p1')).toEqual({ four: ['p1'] });
  });

  it('keeps one active vote per player — a new suggest moves it', () => {
    const v1 = applySuggestVote({}, 'four', 'p1');
    const v2 = applySuggestVote(v1, 'jigsaw', 'p1');
    expect(v2).toEqual({ jigsaw: ['p1'] });
  });

  it('re-suggesting the same game retracts the vote', () => {
    const v1 = applySuggestVote({}, 'four', 'p1');
    expect(applySuggestVote(v1, 'four', 'p1')).toEqual({});
  });

  it('accumulates distinct voters', () => {
    const v = applySuggestVote(applySuggestVote({}, 'four', 'p1'), 'four', 'p2');
    expect(v).toEqual({ four: ['p1', 'p2'] });
  });
});

describe('pruneVotes', () => {
  it('drops voters who left and empties games with no voters', () => {
    const votes = { four: ['p1', 'p2'], jigsaw: ['p3'] };
    expect(pruneVotes(votes, new Set(['p1']))).toEqual({ four: ['p1'] });
  });
});

describe('parseVotes', () => {
  it('parses valid maps and rejects junk', () => {
    expect(parseVotes({ four: ['a'], bad: 'nope', empty: [] })).toEqual({ four: ['a'] });
    expect(parseVotes(null)).toEqual({});
    expect(parseVotes('x')).toEqual({});
    expect(parseVotes({ four: [1, 'a'] })).toEqual({ four: ['a'] });
  });
});

describe('votesEqual', () => {
  it('compares deep equality of vote maps', () => {
    expect(votesEqual({ a: ['x'] }, { a: ['x'] })).toBe(true);
    expect(votesEqual({ a: ['x'] }, { a: ['x', 'y'] })).toBe(false);
    expect(votesEqual({}, { a: ['x'] })).toBe(false);
  });
});

describe('countVotesByGame', () => {
  it('counts only seated players and drops games left without votes', () => {
    const votes = { four: ['p1', 'p2'], jigsaw: ['spectator'], chess: ['p2'] };
    expect(countVotesByGame(votes, new Set(['p1', 'p2']))).toEqual({ four: 2, chess: 1 });
    expect(countVotesByGame({}, new Set(['p1']))).toEqual({});
  });
});
