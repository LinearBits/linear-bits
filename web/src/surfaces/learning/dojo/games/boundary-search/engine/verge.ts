/**
 * Pure boundary-bisect engine for the Verge Finder dojo game.
 * A sorted row of face-down cards and one rule that lights a lamp under any
 * card it is held to. Because the rule is monotone along the row, the lamps
 * read FALSE…FALSE TRUE…TRUE (or the mirror), so one flip rules out half the
 * row and a TRUE card is worth remembering: it may be the boundary. The
 * candidate slot holds the best TRUE card seen; the answer is whatever the slot
 * holds once the range has run down to empty.
 */

export type VergeLaw = 'greater' | 'smaller' | 'apGap' | 'reach' | 'atMost' | 'atLeast';

export interface VergeLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Which rule lights the lamp, and so which end of the TRUE run is wanted. */
  law: VergeLaw;
  /**
   * The sorted row. For `greater` these are letter ranks (1 = a … 26 = z); for
   * `atLeast` they are the interval starts.
   */
  cards: number[];
  /**
   * The query: the target letter's rank (`greater`), the search key
   * (`smaller`), the common difference (`apGap`), the ticket (`reach`), the
   * snapshot id asked for (`atMost`) or the end of the interval whose right
   * interval is wanted (`atLeast`).
   */
  key: number;
  /** `atMost` only: the value written at each snap, card for card. */
  values?: number[];
  /**
   * `atLeast` only: the input index of the interval each start belongs to,
   * card for card. Sorting the starts scrambles those indices, and the input
   * index is what the problem hands back.
   */
  owners?: number[];
  par: number;
}

export interface VergeState {
  /** The live range cards[lo..hi], inclusive; empty once lo > hi. */
  lo: number;
  hi: number;
  /** The middle card flipped for THIS range, or null until it is. */
  flipped: number | null;
  /** Every card ever turned face up, for display. */
  revealed: readonly number[];
  /** The flipped card has already been moved into the slot. */
  filed: boolean;
  /** The best TRUE card seen so far — the slot. */
  candidate: number | null;
  verdict: 'emit' | 'none' | null;
  done: boolean;
}

export type VergeMove =
  | { kind: 'flip' }
  | { kind: 'file' }
  | { kind: 'cutRight' }
  | { kind: 'cutLeft' }
  | { kind: 'emit' }
  | { kind: 'none' };

type VergeMoveError =
  | 'done'
  | 'rangeEmpty'
  | 'alreadyFlipped'
  | 'noFlip'
  | 'lampFalse'
  | 'alreadyFiled'
  | 'unfiled'
  | 'wrongHalf'
  | 'rangeOpen'
  | 'slotEmpty'
  | 'slotFilled';

export type VergeMoveResult =
  | {
      ok: true;
      state: VergeState;
      kind: VergeMove['kind'];
      /** flip: what the lamp under the flipped card reads. */
      lamp?: boolean;
    }
  | {
      ok: false;
      reason: VergeMoveError;
      /** The index the refused move concerned. */
      index?: number;
      lamp?: boolean;
    };

export interface VergeLawInfo {
  /** Which end of the TRUE run the answer is: the first TRUE or the last. */
  end: 'first' | 'last';
  /** Short name of the rule, e.g. "card > key". */
  rule: string;
  /** What the key is called on this board. */
  keyName: string;
  /** What a filled slot hands back. */
  payloadName: string;
  /** What an empty slot means once the range is empty — null when it cannot happen. */
  noneMeaning: string | null;
  /** How a card or the key is printed: as a letter (rank 1 = a) or as the number itself. */
  faces: 'letter' | 'number';
}

export const LAW_INFO: Record<VergeLaw, VergeLawInfo> = {
  greater: {
    end: 'first',
    rule: 'card > target',
    keyName: 'target',
    payloadName: 'the letter',
    // The letters wrap around: with nothing above the target the solution
    // hands back letters[0], so an empty range still ends on a letter.
    noneMeaning: 'no letter beats the target: wrap around and return the first letter',
    faces: 'letter',
  },
  smaller: {
    end: 'last',
    rule: 'card < key',
    keyName: 'key',
    payloadName: 'the value',
    noneMeaning: 'nothing sits below the key: return -1',
    faces: 'number',
  },
  apGap: {
    end: 'first',
    rule: 'card ≠ a[0] + i·d',
    keyName: 'd',
    payloadName: 'the expected term',
    noneMeaning: null,
    faces: 'number',
  },
  reach: {
    end: 'first',
    rule: 'prefix ≥ ticket',
    keyName: 'ticket',
    payloadName: 'the index',
    noneMeaning: null,
    faces: 'number',
  },
  atMost: {
    end: 'last',
    rule: 'snap ≤ query',
    keyName: 'query',
    payloadName: 'the value',
    // The constructor seeds every slot with the (0, 0) write, so snap 0 is
    // always the first card of a history and a read can never come before all
    // of them: the solution's Get has no empty-result branch, and neither has
    // this law.
    noneMeaning: null,
    faces: 'number',
  },
  atLeast: {
    end: 'first',
    rule: 'start ≥ end',
    keyName: 'end',
    payloadName: "the right interval's index",
    noneMeaning: 'no interval starts at or after this end: return -1',
    faces: 'number',
  },
};

export function isFirstTrue(law: VergeLaw): boolean {
  return LAW_INFO[law].end === 'first';
}

/** The expected term at a slot of the progression, when the row is one. */
export function expectedTerm(level: VergeLevel, index: number): number {
  return level.cards[0]! + index * level.key;
}

/** What the lamp under a card reads under this level's rule. */
export function lampAt(level: VergeLevel, index: number): boolean {
  const card = level.cards[index]!;
  switch (level.law) {
    case 'greater':
      return card > level.key;
    case 'smaller':
      return card < level.key;
    case 'apGap':
      return card !== expectedTerm(level, index);
    case 'reach':
      return card >= level.key;
    case 'atMost':
      return card <= level.key;
    case 'atLeast':
      return card >= level.key;
  }
}

/** The lamps are monotone: FALSE…TRUE for a first-TRUE law, TRUE…FALSE for a last-TRUE one. */
export function lampsMonotone(level: VergeLevel): boolean {
  const lamps = level.cards.map((_, index) => lampAt(level, index));
  const first = isFirstTrue(level.law);
  for (let index = 1; index < lamps.length; index += 1) {
    const prev = lamps[index - 1]!;
    const here = lamps[index]!;
    if (first ? prev && !here : !prev && here) return false;
  }
  return true;
}

/** Ground truth by a full scan: the boundary card's index, or null when no card lights. */
export function boundaryIndex(level: VergeLevel): number | null {
  const lit = level.cards.map((_, index) => index).filter((index) => lampAt(level, index));
  if (lit.length === 0) return null;
  return isFirstTrue(level.law) ? lit[0]! : lit[lit.length - 1]!;
}

/** A card value or a key as this law prints it. */
export function faceText(law: VergeLaw, value: number): string {
  return LAW_INFO[law].faces === 'letter' ? String.fromCharCode(96 + value) : String(value);
}

export function faceOf(level: VergeLevel, index: number): string {
  return faceText(level.law, level.cards[index]!);
}

export function keyFace(level: VergeLevel): string {
  return faceText(level.law, level.key);
}

/** What the answer is once a card sits in the slot. */
export function payloadOf(level: VergeLevel, index: number): string {
  switch (level.law) {
    case 'greater':
      return faceOf(level, index);
    case 'smaller':
      return String(level.cards[index]);
    case 'apGap':
      return String(expectedTerm(level, index));
    case 'reach':
      return String(index);
    case 'atMost':
      return String(level.values?.[index] ?? 0);
    case 'atLeast':
      return String(level.owners?.[index] ?? index);
  }
}

export function mid(lo: number, hi: number): number {
  return Math.floor((lo + hi) / 2);
}

export function createState(level: VergeLevel): VergeState {
  return {
    lo: 0,
    hi: level.cards.length - 1,
    flipped: null,
    revealed: [],
    filed: false,
    candidate: null,
    verdict: null,
    done: false,
  };
}

export function rangeEmpty(state: VergeState): boolean {
  return state.lo > state.hi;
}

export function isComplete(state: VergeState): boolean {
  return state.done;
}

export function applyMove(level: VergeLevel, state: VergeState, move: VergeMove): VergeMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const first = isFirstTrue(level.law);

  if (move.kind === 'flip') {
    if (rangeEmpty(state)) return { ok: false, reason: 'rangeEmpty' };
    if (state.flipped !== null)
      return { ok: false, reason: 'alreadyFlipped', index: state.flipped };
    const index = mid(state.lo, state.hi);
    const lamp = lampAt(level, index);
    const revealed = state.revealed.includes(index) ? state.revealed : [...state.revealed, index];
    return {
      ok: true,
      kind: 'flip',
      lamp,
      state: { ...state, flipped: index, revealed, filed: false },
    };
  }

  if (move.kind === 'emit' || move.kind === 'none') {
    if (!rangeEmpty(state)) return { ok: false, reason: 'rangeOpen' };
    if (move.kind === 'emit') {
      if (state.candidate === null) return { ok: false, reason: 'slotEmpty' };
      return { ok: true, kind: 'emit', state: { ...state, verdict: 'emit', done: true } };
    }
    if (state.candidate !== null) {
      return { ok: false, reason: 'slotFilled', index: state.candidate };
    }
    return { ok: true, kind: 'none', state: { ...state, verdict: 'none', done: true } };
  }

  if (rangeEmpty(state)) return { ok: false, reason: 'rangeEmpty' };
  if (state.flipped === null) return { ok: false, reason: 'noFlip' };
  const index = state.flipped;
  const lamp = lampAt(level, index);

  if (move.kind === 'file') {
    if (!lamp) return { ok: false, reason: 'lampFalse', index, lamp };
    if (state.filed) return { ok: false, reason: 'alreadyFiled', index, lamp };
    return { ok: true, kind: 'file', state: { ...state, filed: true, candidate: index } };
  }

  // A TRUE card is the only kind that can be the boundary, so the half that
  // keeps it is the half the search drops: first-TRUE hunts leftwards past a
  // TRUE card, last-TRUE hunts rightwards. A FALSE card drags its whole side
  // with it, so the search moves the other way.
  const cutRightIsRight = first ? lamp : !lamp;
  if ((move.kind === 'cutRight') !== cutRightIsRight) {
    return { ok: false, reason: 'wrongHalf', index, lamp };
  }
  if (lamp && !state.filed) return { ok: false, reason: 'unfiled', index, lamp };
  const next: VergeState =
    move.kind === 'cutRight'
      ? { ...state, hi: index - 1, flipped: null, filed: false }
      : { ...state, lo: index + 1, flipped: null, filed: false };
  return { ok: true, kind: move.kind, state: next };
}

export interface CanonicalRun {
  actions: number;
  state: VergeState;
}

/**
 * The textbook run through the same reducers the player faces: flip the middle,
 * file it when its lamp is lit, drop the half the lamp rules out, and read the
 * slot once the range is empty.
 */
export function simulateCanonical(level: VergeLevel): CanonicalRun {
  if (!lampsMonotone(level)) {
    throw new Error(`lamps are not monotone on ${level.id}: no boundary to bisect`);
  }
  if (boundaryIndex(level) === null && LAW_INFO[level.law].noneMeaning === null) {
    throw new Error(`no card lights on ${level.id}, yet its law promises an answer`);
  }
  let state = createState(level);
  let actions = 0;
  const first = isFirstTrue(level.law);
  const limit = 4 * level.cards.length + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: VergeMove;
    if (rangeEmpty(state)) {
      move = { kind: state.candidate === null ? 'none' : 'emit' };
    } else if (state.flipped === null) {
      move = { kind: 'flip' };
    } else {
      const lamp = lampAt(level, state.flipped);
      if (lamp && !state.filed) move = { kind: 'file' };
      else move = { kind: (first ? lamp : !lamp) ? 'cutRight' : 'cutLeft' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical verge run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical verge run did not finish ${level.id}`);
}

export const LEVELS: VergeLevel[] = [
  {
    id: 'vg-01',
    title: 'First past the letter',
    objective: 'Find the first letter after k among 7 face-down letters.',
    lesson:
      'The target is not in the row, and that is the point: a flip never asks "is this it?", it asks "does this card beat k?". Because the row is sorted, every card right of a lit lamp is lit too, so the first lit card is the answer — file it, then keep hunting left in case an earlier card is lit as well.',
    law: 'greater',
    cards: [3, 5, 6, 10, 13, 18, 20],
    key: 11,
    par: 9,
  },
  {
    id: 'vg-02',
    title: 'Ticket to prefix',
    objective: 'Find the first prefix total that reaches ticket 7 among 8 cards.',
    lesson:
      'A weighted pick draws a ticket and asks the running totals which bucket it fell in: the first prefix ≥ ticket. The ticket almost never equals a total, so the search is a boundary hunt, not a lookup — file every lit card and cut right, until the range is gone.',
    law: 'reach',
    cards: [2, 5, 6, 10, 14, 15, 19, 24],
    key: 7,
    par: 8,
  },
  {
    id: 'vg-03',
    title: 'Gap in the ladder',
    objective: 'Find the first card that has drifted off a[0] + i·3 among 9 cards.',
    lesson:
      'One term of an evenly spaced sequence is missing, so every card after the gap sits one step high. The lamp compares the card with where it should be: FALSE before the gap, TRUE from the gap on. The first TRUE card marks the gap, and the missing term is what that slot should have held.',
    law: 'apGap',
    cards: [4, 7, 10, 13, 19, 22, 25, 28, 31],
    key: 3,
    par: 10,
  },
  {
    id: 'vg-04',
    title: 'Largest below',
    objective: 'Find the last card below 13 among 11 cards.',
    lesson:
      'Now the lamps run TRUE…TRUE FALSE…FALSE and you want the LAST lit card, so the roles mirror: a lit card is filed and the search moves right (l), a dark card sends it left (h). A card equal to the key is dark — the rule is strictly below — so an equal card sends you left like any other dark one.',
    law: 'smaller',
    cards: [2, 5, 8, 11, 13, 17, 20, 23, 26, 29, 33],
    key: 13,
    par: 11,
  },
  {
    id: 'vg-05',
    title: 'Last snapshot',
    objective: 'Read one slot at snapshot 13: the last write with snap ≤ 13 among 19 cards.',
    lesson:
      'A snapshot array keeps, per slot, the list of (snap, value) writes in snap order, opening with the (0, 0) write the constructor seeds. Reading a slot at snapshot q is the last write whose snap ≤ q — a last-TRUE boundary — so some card always answers, even if it is only that seeded first one. The slot is still only trusted once the range has run to empty.',
    law: 'atMost',
    cards: [0, 1, 3, 4, 6, 9, 11, 12, 15, 17, 19, 22, 24, 27, 30, 32, 35, 38, 40],
    values: [5, 8, 2, 9, 4, 7, 1, 6, 3, 9, 2, 8, 5, 4, 7, 3, 6, 1, 9],
    key: 13,
    par: 14,
  },
  {
    id: 'vg-06',
    title: 'Nothing beats z',
    objective: 'Find the first letter after z among 13 face-down letters.',
    lesson:
      'Sometimes there is no boundary at all: every letter here is z or below, so no lamp can light and the slot stays bare. The bisect still runs to the end — a half is only ruled out by a lamp you read — and once the range is empty an empty slot is itself the verdict. Press x to declare it: nothing beats z, so the letters wrap around and the solution returns the first one, b.',
    law: 'greater',
    cards: [2, 4, 5, 8, 11, 14, 16, 18, 20, 22, 23, 25, 26],
    key: 26,
    par: 9,
  },
];
