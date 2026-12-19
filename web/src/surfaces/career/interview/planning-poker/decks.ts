/**
 * Estimation deck presets for Planning Poker.
 *
 * A deck is just an ordered list of card faces. Faces are rendered verbatim, so
 * they can be numbers, T-shirt sizes, or special glyphs. The special faces
 * `?` (unsure), `☕` (need a break) and `∞` (too big to estimate) never count
 * towards numeric stats — see {@link parseCardValue} in `./logic`.
 */

export type PokerDeckId =
  | 'fibonacci'
  | 'modified-fibonacci'
  | 'tshirt'
  | 'powers-of-two'
  | 'sequential'
  | 'custom';

/** Non-numeric utility cards appended to most decks. */
export const SPECIAL_CARDS = {
  unsure: '?',
  break: '☕',
  infinity: '∞',
} as const;

export interface PokerDeck {
  id: PokerDeckId;
  /** Short label shown in the deck picker. */
  label: string;
  /** One-line description of when to reach for it. */
  hint: string;
  /** Ordered card faces. */
  cards: string[];
  /** T-shirt / abstract decks have no meaningful average. */
  numeric: boolean;
}

const FIB = ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89'];
const MOD_FIB = ['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100'];
const POW2 = ['0', '1', '2', '4', '8', '16', '32', '64'];
const SEQ = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const TSHIRT = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const withSpecials = (cards: string[], infinity = false): string[] => [
  ...cards,
  ...(infinity ? [SPECIAL_CARDS.infinity] : []),
  SPECIAL_CARDS.unsure,
  SPECIAL_CARDS.break,
];

export const POKER_DECKS: Record<Exclude<PokerDeckId, 'custom'>, PokerDeck> = {
  fibonacci: {
    id: 'fibonacci',
    label: 'Fibonacci',
    hint: 'The classic story-point ladder.',
    cards: withSpecials(FIB, true),
    numeric: true,
  },
  'modified-fibonacci': {
    id: 'modified-fibonacci',
    label: 'Scrum (mod. Fib)',
    hint: 'Rounded ladder used by many Scrum teams.',
    cards: withSpecials(MOD_FIB, true),
    numeric: true,
  },
  'powers-of-two': {
    id: 'powers-of-two',
    label: 'Powers of 2',
    hint: 'Doubling scale for complexity-heavy work.',
    cards: withSpecials(POW2, true),
    numeric: true,
  },
  sequential: {
    id: 'sequential',
    label: 'Linear 0–10',
    hint: 'Simple whole-number scale.',
    cards: withSpecials(SEQ),
    numeric: true,
  },
  tshirt: {
    id: 'tshirt',
    label: 'T-shirt sizes',
    hint: 'Relative sizing without false precision.',
    cards: withSpecials(TSHIRT),
    numeric: false,
  },
};

export const DEFAULT_DECK_ID: PokerDeckId = 'fibonacci';

/**
 * A custom deck's own faces, once each. `?` and `☕` are appended by
 * {@link withSpecials}: typed in as well, they showed twice (one React key for
 * two cards) and read as non-numeric, which hid the average and median.
 */
function customFaces(customCards: string[] | undefined): string[] {
  const seen = new Set<string>();
  for (const card of customCards ?? []) {
    const face = card.trim();
    if (face && face !== SPECIAL_CARDS.unsure && face !== SPECIAL_CARDS.break) seen.add(face);
  }
  return [...seen];
}

/** Resolve a deck id (+ optional custom faces) to its ordered card faces. */
export function deckCards(deckId: PokerDeckId, customCards?: string[]): string[] {
  if (deckId === 'custom') {
    const faces = customFaces(customCards);
    return faces.length ? withSpecials(faces) : withSpecials(FIB, true);
  }
  return POKER_DECKS[deckId]?.cards ?? POKER_DECKS.fibonacci.cards;
}

/** Whether a deck yields meaningful numeric stats (average / spread). */
export function deckIsNumeric(deckId: PokerDeckId, customCards?: string[]): boolean {
  if (deckId === 'custom') {
    // Custom decks are numeric only if every non-special face parses to a number.
    const faces = customFaces(customCards).filter((f) => f !== SPECIAL_CARDS.infinity);
    return (
      faces.length > 0 && faces.every((f) => Number.isFinite(Number(f)) || f === '½' || f === '1/2')
    );
  }
  return POKER_DECKS[deckId]?.numeric ?? true;
}
