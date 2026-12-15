import { describe, expect, it } from 'vitest';
import {
  CARD_GAP,
  CARD_H,
  CARD_W,
  freshState,
  matchWinner,
  MEMORY_MARGIN,
  memoryNodes,
  resumeGame,
  settleFlips,
  type MemoryState,
} from './memoryLib';

describe('handing a game to a friend who joins', () => {
  it('passes the turn when a miss was still showing, and keeps it for a single card', () => {
    const dealt = freshState(2);
    expect(settleFlips({ ...dealt, up: ['card-0', 'card-1'] })).toMatchObject({ up: [], turn: 1 });
    expect(settleFlips({ ...dealt, up: ['card-0'], turn: 1 })).toMatchObject({ up: [], turn: 1 });
    expect(settleFlips(dealt)).toBe(dealt);
  });

  it('rebuilds the score from the pairs and ignores what the deck does not hold', () => {
    const dealt = freshState(2);
    const resumed = resumeGame(dealt, {
      matched: { 'card-0': 1, 'card-1': 1, 'card-9': 0 },
      turn: 1,
      moves: 4,
    });
    expect(resumed).toMatchObject({ scores: [0, 1], turn: 1, moves: 4, done: false });
    expect(Object.keys(resumed.matched)).toEqual(['card-0', 'card-1']);
    expect(resumeGame(dealt, {})).toEqual(dealt);
  });
});

describe('freshState', () => {
  it('deals each face exactly twice with unique card ids', () => {
    const { deck, up, matched, turn, scores, moves, done } = freshState(6);
    expect(deck).toHaveLength(12);
    expect(new Set(deck.map((c) => c.id)).size).toBe(12);
    const counts = new Map<string, number>();
    for (const card of deck) counts.set(card.face, (counts.get(card.face) ?? 0) + 1);
    expect(counts.size).toBe(6);
    expect([...counts.values()].every((n) => n === 2)).toBe(true);
    expect({ up, matched, turn, scores, moves, done }).toEqual({
      up: [],
      matched: {},
      turn: 0,
      scores: [0, 0],
      moves: 0,
      done: false,
    });
  });

  it('keeps a deck it is handed (a friend’s deal)', () => {
    const deck = [
      { id: 'card-0', face: '🐱' },
      { id: 'card-1', face: '🐱' },
    ];
    expect(freshState(1, deck).deck).toBe(deck);
  });
});

describe('matchWinner', () => {
  const finished = (scores: [number, number]): MemoryState => ({
    ...freshState(1),
    scores,
    done: true,
  });

  it('names nobody while the game runs', () => {
    expect(matchWinner(freshState(1), 2)).toBeNull();
  });

  it('crowns the solo player, the higher score, or calls a tie', () => {
    expect(matchWinner(finished([0, 0]), 1)).toBe(0);
    expect(matchWinner(finished([3, 3]), 2)).toBe('tie');
    expect(matchWinner(finished([4, 2]), 2)).toBe(0);
    expect(matchWinner(finished([1, 5]), 2)).toBe(1);
  });
});

describe('memoryNodes', () => {
  it('lays the deck out row by row and shows turned and matched cards', () => {
    const gs: MemoryState = {
      ...freshState(3, [
        { id: 'card-0', face: 'A' },
        { id: 'card-1', face: 'B' },
        { id: 'card-2', face: 'A' },
        { id: 'card-3', face: 'B' },
      ]),
      up: ['card-1'],
      matched: { 'card-0': 1, 'card-2': 1 },
    };
    const nodes = memoryNodes(gs, 3);
    expect(nodes.map((n) => n.position)).toEqual([
      { x: MEMORY_MARGIN, y: MEMORY_MARGIN },
      { x: MEMORY_MARGIN + CARD_W + CARD_GAP, y: MEMORY_MARGIN },
      { x: MEMORY_MARGIN + 2 * (CARD_W + CARD_GAP), y: MEMORY_MARGIN },
      { x: MEMORY_MARGIN, y: MEMORY_MARGIN + CARD_H + CARD_GAP },
    ]);
    expect(nodes.map((n) => n.data)).toEqual([
      { face: 'A', up: false, matched: true, owner: 1 },
      { face: 'B', up: true, matched: false, owner: undefined },
      { face: 'A', up: false, matched: true, owner: 1 },
      { face: 'B', up: false, matched: false, owner: undefined },
    ]);
    expect(nodes.every((n) => n.type === 'card' && n.draggable === false)).toBe(true);
  });
});
