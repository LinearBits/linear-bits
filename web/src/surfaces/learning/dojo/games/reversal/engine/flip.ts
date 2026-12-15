/**
 * Pure in-place reversal engine for the Mirror Swap dojo game.
 * Two markers stand on the ends of a segment; the player swaps the tiles under
 * them, closes both markers in by one, and seals the segment once they meet.
 * A plain reversal is one segment. Rotating right by k is three of them —
 * reverse(0, n-1), reverse(0, k-1), reverse(k, n-1) — and reversing words is
 * the whole row followed by every word span of the mirrored row. No move ever
 * reads a tile's value: the loop is the same for every input, which is exactly
 * why it is O(n) with O(1) extra space.
 */

export type FlipMode = 'reverse' | 'rotate' | 'words';

/** Where the markers stand relative to the pair they are on. */
export type FlipPhase = 'swap' | 'close' | 'seal' | 'done';

/** What one tile of the row is called in this level's copy. */
type FlipNoun = 'value' | 'byte' | 'character' | 'tile';

export interface FlipSegment {
  lo: number;
  hi: number;
  label: string;
}

export interface FlipLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: FlipMode;
  /** The row as it stands before any swap: numbers, bytes or characters. */
  tiles: string[];
  /** Rotate only: the right-rotation count as given, before k %= n. */
  rotateBy?: number;
  /**
   * What the tiles stand for, for the copy that names them. The level knows;
   * the tiles do not — a row of letters can be array elements or file bytes.
   */
  noun?: FlipNoun;
  par: number;
}

export interface FlipState {
  row: readonly string[];
  /** Index into segmentsFor(level) of the segment the markers stand on. */
  seg: number;
  i: number;
  j: number;
  /** The pair under the markers has been swapped and is waiting to be closed over. */
  swapped: boolean;
  done: boolean;
}

export type FlipMove = { kind: 'swap' } | { kind: 'close' } | { kind: 'seal' };

type FlipMoveError = 'done' | 'markersMet' | 'alreadySwapped' | 'skippedPair' | 'segmentOpen';

export type FlipMoveResult =
  | {
      ok: true;
      state: FlipState;
      kind: FlipMove['kind'];
      /** Seal: the index of the segment just sealed. */
      sealed?: number;
    }
  | {
      ok: false;
      reason: FlipMoveError;
      /** The tiles under i and j at the moment of refusal. */
      left?: string;
      right?: string;
    };

function isSpace(tile: string): boolean {
  return tile === ' ';
}

/** The row after the whole-row reversal — where the word spans of a words level live. */
function mirrored(tiles: readonly string[]): string[] {
  return [...tiles].reverse();
}

/** Maximal runs of non-space tiles, left to right. */
export function wordSpans(row: readonly string[]): Array<{ lo: number; hi: number }> {
  const spans: Array<{ lo: number; hi: number }> = [];
  let start = -1;
  for (let index = 0; index <= row.length; index += 1) {
    const inWord = index < row.length && !isSpace(row[index]!);
    if (inWord && start === -1) start = index;
    if (!inWord && start !== -1) {
      spans.push({ lo: start, hi: index - 1 });
      start = -1;
    }
  }
  return spans;
}

/** The effective rotation once k %= n has been applied. */
export function effectiveRotation(level: FlipLevel): number {
  const n = level.tiles.length;
  if (n === 0) return 0;
  return (((level.rotateBy ?? 0) % n) + n) % n;
}

/**
 * The ladder of segments this level reverses, in order. Reversal is one
 * segment, rotation is the recipe's three, and reverse-words is the whole row
 * followed by each word span as it lies after that first mirror.
 */
export function segmentsFor(level: FlipLevel): FlipSegment[] {
  const n = level.tiles.length;
  const whole: FlipSegment = { lo: 0, hi: n - 1, label: `whole row 0..${n - 1}` };
  if (level.mode === 'reverse') return [whole];
  if (level.mode === 'rotate') {
    const k = effectiveRotation(level);
    // A k that reduces to 0 would cut an empty piece: it covers no tile, so it
    // is no segment at all. Dropping it here keeps every segment the player is
    // handed a real one — and makes such a level fail the three-segment check
    // rather than charging a seal for nothing.
    return [
      { ...whole, label: `reverse(0, ${n - 1})` },
      { lo: 0, hi: k - 1, label: `reverse(0, ${k - 1})` },
      { lo: k, hi: n - 1, label: `reverse(${k}, ${n - 1})` },
    ].filter((segment) => segment.hi >= segment.lo);
  }
  const spans = wordSpans(mirrored(level.tiles));
  return [
    { ...whole, label: 'rev(all)' },
    ...spans.map((span, index) => ({
      ...span,
      label: `word ${index + 1} · ${span.lo}..${span.hi}`,
    })),
  ];
}

function reversedSlice(row: readonly string[], lo: number, hi: number): string[] {
  const out = [...row];
  let a = lo;
  let b = hi;
  while (a < b) {
    [out[a], out[b]] = [out[b]!, out[a]!];
    a += 1;
    b -= 1;
  }
  return out;
}

/** What the row reads once every segment of the ladder has been reversed. */
export function goalRow(level: FlipLevel): string[] {
  return segmentsFor(level).reduce(
    (row, segment) => reversedSlice(row, segment.lo, segment.hi),
    [...level.tiles],
  );
}

/**
 * What the problem itself asks for, computed the slow way and independently of
 * the ladder — so a level whose segments do not add up to its own problem is
 * caught rather than played.
 */
export function expectedRow(level: FlipLevel): string[] {
  const tiles = level.tiles;
  if (level.mode === 'reverse') return mirrored(tiles);
  if (level.mode === 'rotate') {
    const n = tiles.length;
    const k = effectiveRotation(level);
    return tiles.map((_, index) => tiles[(index - k + n) % n]!);
  }
  return tiles.join('').split(' ').reverse().join(' ').split('');
}

/**
 * floor(len/2) swaps, as many closes, and one seal — for every segment, whatever
 * its tiles. A segment that covers nothing costs nothing: there is no seal to
 * press for a piece the board never stands on.
 */
export function segmentPar(segment: FlipSegment): number {
  const len = Math.max(0, segment.hi - segment.lo + 1);
  if (len === 0) return 0;
  return 2 * Math.floor(len / 2) + 1;
}

export function ladderPar(level: FlipLevel): number {
  return segmentsFor(level).reduce((total, segment) => total + segmentPar(segment), 0);
}

export function phaseOf(state: FlipState): FlipPhase {
  if (state.done) return 'done';
  if (state.i >= state.j) return 'seal';
  return state.swapped ? 'close' : 'swap';
}

function standOn(state: FlipState, segments: readonly FlipSegment[], seg: number): FlipState {
  const segment = segments[seg]!;
  return { ...state, seg, i: segment.lo, j: segment.hi, swapped: false };
}

export function createState(level: FlipLevel): FlipState {
  const segments = segmentsFor(level);
  return standOn(
    { row: [...level.tiles], seg: 0, i: 0, j: 0, swapped: false, done: false },
    segments,
    0,
  );
}

export function isComplete(state: FlipState): boolean {
  return state.done;
}

export function applyMove(level: FlipLevel, state: FlipState, move: FlipMove): FlipMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const left = state.row[state.i] ?? '';
  const right = state.row[state.j] ?? '';

  if (move.kind === 'swap') {
    // Once the markers meet (or cross on an even segment) every pair is swapped.
    // On an odd segment the tile they meet on is its own mirror and stays put.
    if (state.i >= state.j) return { ok: false, reason: 'markersMet', left, right };
    if (state.swapped) return { ok: false, reason: 'alreadySwapped', left, right };
    const row = [...state.row];
    row[state.i] = right;
    row[state.j] = left;
    return { ok: true, kind: 'swap', state: { ...state, row, swapped: true } };
  }

  if (move.kind === 'close') {
    if (state.i >= state.j) return { ok: false, reason: 'markersMet', left, right };
    // Closing over an unswapped pair would leave it in its original order
    // forever: nothing later in the loop ever comes back for it.
    if (!state.swapped) return { ok: false, reason: 'skippedPair', left, right };
    return {
      ok: true,
      kind: 'close',
      state: { ...state, i: state.i + 1, j: state.j - 1, swapped: false },
    };
  }

  if (state.i < state.j) return { ok: false, reason: 'segmentOpen', left, right };
  const segments = segmentsFor(level);
  const sealed = state.seg;
  if (sealed + 1 >= segments.length) {
    return { ok: true, kind: 'seal', sealed, state: { ...state, done: true } };
  }
  return { ok: true, kind: 'seal', sealed, state: standOn(state, segments, sealed + 1) };
}

export interface CanonicalRun {
  actions: number;
  state: FlipState;
}

/**
 * The textbook run: on every segment, swap and close until the markers meet,
 * then seal. There is only one legal key at every moment, so this is also the
 * only run that is never refused.
 */
export function simulateCanonical(level: FlipLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = ladderPar(level) + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const phase = phaseOf(state);
    const move: FlipMove =
      phase === 'swap'
        ? { kind: 'swap' }
        : phase === 'close'
          ? { kind: 'close' }
          : { kind: 'seal' };
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical flip run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical flip run did not finish ${level.id}`);
}

const chars = (text: string): string[] => text.split('');

export const LEVELS: FlipLevel[] = [
  {
    id: 'fp-01',
    title: 'Mirror the row',
    objective:
      'Swap the tiles under i and j, close both markers in, and seal when they meet or cross.',
    lesson:
      'Reversing in place is two pointers marching toward each other: swap what they hold, step both, repeat. Every tile is touched once and no second array is ever allocated.',
    mode: 'reverse',
    noun: 'value',
    tiles: ['4', '8', '1', '5'],
    par: 5,
  },
  {
    id: 'fp-02',
    title: 'The middle stays',
    objective: 'Reverse a row with an odd count — the tile in the middle never moves.',
    lesson:
      'On an odd length the markers land on the same tile. It is its own mirror image, so the loop stops at i < j without touching it: three swaps handle seven tiles.',
    mode: 'reverse',
    noun: 'value',
    tiles: ['3', '9', '2', '7', '6', '1', '8'],
    par: 7,
  },
  {
    id: 'fp-03',
    title: 'Three reversals',
    objective: 'Rotate right by 2: reverse everything, then un-reverse the first 2 and the last 4.',
    lesson:
      'Rotation is reversal used three times. Mirroring the whole row puts the tail at the front — backwards — and mirroring each piece on its own turns them the right way round again.',
    mode: 'rotate',
    noun: 'value',
    tiles: ['1', '2', '3', '4', '5', '6'],
    rotateBy: 2,
    par: 15,
  },
  {
    id: 'fp-04',
    title: 'k wraps around',
    objective: 'Rotate right by 13 on 9 tiles — that is 13 % 9 = 4, so the segments split at 4.',
    lesson:
      'Rotating by n brings the row back to itself, so only k % n matters. Reduce k first: the three segments are cut at the reduced k, never at the number you were handed.',
    mode: 'rotate',
    // Letters standing in for array elements, not for bytes of a file.
    noun: 'tile',
    tiles: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
    rotateBy: 13,
    par: 19,
  },
  {
    id: 'fp-05',
    title: 'Words swap places',
    objective: 'Reverse the whole string, then reverse each word span back into readable order.',
    lesson:
      'Mirroring the whole string puts the words in the right order and spells each one backwards. One more reversal per word span fixes the spelling — still in place, still O(n).',
    mode: 'words',
    noun: 'character',
    tiles: chars('sky is blue'),
    par: 22,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
