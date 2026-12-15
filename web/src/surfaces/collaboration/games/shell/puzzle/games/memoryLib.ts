/**
 * Memory Match's pure rules: dealing a shuffled deck of pairs, the fresh game
 * state, the winner, and the canvas layout of the cards.
 */
import type { Node } from '@xyflow/react';

const FACES = ['🐱', '🧶', '🐟', '🌻', '🎈', '🦋', '🍎', '🌈', '🎵', '⭐', '🍩', '🚀'];

export const CARD_W = 150;
export const CARD_H = 190;
export const CARD_GAP = 22;
export const MEMORY_MARGIN = 40;

interface CardDef {
  id: string;
  face: string;
}

type CardData = {
  face: string;
  up: boolean;
  matched: boolean;
  owner?: 0 | 1 | undefined;
};
export type CardFlowNode = Node<CardData, 'card'>;

function buildDeck(pairs: number): CardDef[] {
  const faces = FACES.slice(0, pairs);
  const deck = [...faces, ...faces].map((face, i) => ({ id: `card-${i}`, face }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = tmp;
  }
  return deck;
}

export interface MemoryState {
  deck: CardDef[];
  up: string[];
  matched: Record<string, 0 | 1>;
  turn: 0 | 1;
  scores: [number, number];
  moves: number;
  done: boolean;
}

export function freshState(pairs: number, deck?: CardDef[]): MemoryState {
  return {
    deck: deck ?? buildDeck(pairs),
    up: [],
    matched: {},
    turn: 0,
    scores: [0, 0],
    moves: 0,
    done: false,
  };
}

/** What a friend joining mid-game needs besides the deck: the pairs found, the turn, the flips. */
export type MemoryProgress = Pick<MemoryState, 'matched' | 'turn' | 'moves'>;

/** The game at rest: a single turned card goes back down, a pending miss passes the turn. */
export function settleFlips(gs: MemoryState): MemoryState {
  if (gs.up.length === 0) return gs;
  return { ...gs, up: [], turn: gs.up.length === 2 ? (gs.turn === 0 ? 1 : 0) : gs.turn };
}

/** A freshly dealt game with a peer's progress on it; whatever does not fit the deck is dropped. */
export function resumeGame(fresh: MemoryState, progress: Partial<MemoryProgress>): MemoryState {
  const ids = new Set(fresh.deck.map((card) => card.id));
  const matched: Record<string, 0 | 1> = {};
  for (const [id, owner] of Object.entries(progress.matched ?? {})) {
    if (ids.has(id) && (owner === 0 || owner === 1)) matched[id] = owner;
  }
  const owners = Object.values(matched);
  const pairsOf = (player: 0 | 1) =>
    Math.floor(owners.filter((owner) => owner === player).length / 2);
  return {
    ...fresh,
    matched,
    turn: progress.turn === 1 ? 1 : 0,
    scores: [pairsOf(0), pairsOf(1)],
    moves: Number.isSafeInteger(progress.moves) ? Math.max(0, progress.moves ?? 0) : 0,
    done: owners.length === fresh.deck.length,
  };
}

/** Who won a finished game: player 0 alone, the higher score, or a tie; null while playing. */
export function matchWinner(gs: MemoryState, players: 1 | 2): 0 | 1 | 'tie' | null {
  return !gs.done
    ? null
    : players === 1
      ? 0
      : gs.scores[0] === gs.scores[1]
        ? 'tie'
        : gs.scores[0] > gs.scores[1]
          ? 0
          : 1;
}

/** The deck dealt row by row, each card face up while turned or matched. */
export function memoryNodes(gs: MemoryState, cols: number): CardFlowNode[] {
  return gs.deck.map((card, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      id: card.id,
      type: 'card',
      position: {
        x: MEMORY_MARGIN + col * (CARD_W + CARD_GAP),
        y: MEMORY_MARGIN + row * (CARD_H + CARD_GAP),
      },
      width: CARD_W,
      height: CARD_H,
      draggable: false,
      data: {
        face: card.face,
        up: gs.up.includes(card.id),
        matched: gs.matched[card.id] !== undefined,
        owner: gs.matched[card.id],
      },
    };
  });
}
