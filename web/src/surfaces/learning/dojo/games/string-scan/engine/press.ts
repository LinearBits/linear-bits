/**
 * Pure string-scan engine for the Letter Press dojo game.
 * Every op is the same discipline: one left-to-right pass with O(1) working
 * state. Run-length encoding carries a single open run; a palindrome check
 * carries two pointers — which is exactly why neither ever re-reads a tile.
 */

type PressOpKind = 'rle' | 'mirror';

export interface PressOp {
  kind: PressOpKind;
  text: string;
}

export interface PressLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  ops: PressOp[];
  par: number;
}

/** A run of identical letters — the only memory an rle pass ever carries. */
interface PressRun {
  char: string;
  count: number;
}

type PressVerdict = 'mirror' | 'broken';

export interface PressState {
  opAt: number;
  /** rle: index of the next unread tile; the open run covers the tiles before it. */
  cursor: number;
  /** rle: the run currently under the press, or null during a mirror op. */
  run: PressRun | null;
  /** mirror: the two pointers closing in from the ends. */
  left: number;
  right: number;
  /** Runs stamped to the output tray, across every rle op of the level. */
  tray: readonly PressRun[];
  /** One verdict per settled mirror op. */
  verdicts: readonly PressVerdict[];
  done: boolean;
}

export type PressMove =
  | { kind: 'absorb' }
  | { kind: 'match' }
  | { kind: 'mismatch' }
  | { kind: 'settle' };

type PressMoveError =
  | 'done'
  | 'runBoundary'
  | 'pastEnd'
  | 'splitRun'
  | 'noPointers'
  | 'noCursor'
  | 'notEqual'
  | 'reallyEqual'
  | 'crossed'
  | 'stillChecking';

export type PressMoveResult =
  | {
      ok: true;
      state: PressState;
      kind: PressMove['kind'];
      /** The run just committed to the tray, when the move was an rle stamp. */
      stamped?: PressRun;
      /** The verdict just recorded, when the move settled a mirror op. */
      verdict?: PressVerdict;
    }
  | { ok: false; reason: PressMoveError; expected?: string };

/** Per-op working state: an rle op auto-opens its first run; mirror sets pointers. */
function opEntry(
  level: PressLevel,
  opAt: number,
): Pick<PressState, 'cursor' | 'run' | 'left' | 'right'> {
  const op = level.ops[opAt];
  if (!op) return { cursor: 0, run: null, left: 0, right: 0 };
  if (op.kind === 'rle')
    return { cursor: 1, run: { char: op.text[0]!, count: 1 }, left: 0, right: 0 };
  return { cursor: 0, run: null, left: 0, right: op.text.length - 1 };
}

export function createState(level: PressLevel): PressState {
  return {
    opAt: 0,
    ...opEntry(level, 0),
    tray: [],
    verdicts: [],
    done: level.ops.length === 0,
  };
}

export function currentOp(level: PressLevel, state: PressState): PressOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: PressState): boolean {
  return state.done;
}

/** The tile the rle cursor faces next, or null past the end / during a mirror op. */
export function nextTile(level: PressLevel, state: PressState): string | null {
  const op = currentOp(level, state);
  if (!op || op.kind !== 'rle') return null;
  return op.text[state.cursor] ?? null;
}

/** The pair under the two pointers, or null once they have met or crossed. */
export function mirrorPair(
  level: PressLevel,
  state: PressState,
): { left: string; right: string } | null {
  const op = currentOp(level, state);
  if (!op || op.kind !== 'mirror' || state.left >= state.right) return null;
  return { left: op.text[state.left]!, right: op.text[state.right]! };
}

/** The tray as classic run-length output, e.g. "p3 r2 e1 s2". */
export function encodedTray(state: PressState): string {
  return state.tray.map((run) => `${run.char}${run.count}`).join(' ');
}

function advanceOp(level: PressLevel, state: PressState): PressState {
  const opAt = state.opAt + 1;
  return { ...state, opAt, ...opEntry(level, opAt), done: opAt >= level.ops.length };
}

export function applyMove(level: PressLevel, state: PressState, move: PressMove): PressMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;

  if (op.kind === 'rle') {
    const run = state.run!;
    const next = op.text[state.cursor] ?? null;
    if (move.kind === 'absorb') {
      if (next === null) return { ok: false, reason: 'pastEnd' };
      if (next !== run.char) return { ok: false, reason: 'runBoundary', expected: next };
      return {
        ok: true,
        kind: move.kind,
        state: {
          ...state,
          cursor: state.cursor + 1,
          run: { char: run.char, count: run.count + 1 },
        },
      };
    }
    if (move.kind === 'settle') {
      // Stamping while the same letter is still ahead would split the run.
      if (next !== null && next === run.char)
        return { ok: false, reason: 'splitRun', expected: run.char };
      const stamped: PressRun = { char: run.char, count: run.count };
      const tray = [...state.tray, stamped];
      if (next === null) {
        return { ok: true, kind: move.kind, stamped, state: advanceOp(level, { ...state, tray }) };
      }
      // The stamp closes one run and auto-opens the next at the cursor.
      return {
        ok: true,
        kind: move.kind,
        stamped,
        state: { ...state, tray, cursor: state.cursor + 1, run: { char: next, count: 1 } },
      };
    }
    // match / mismatch: a stamping op has no pointers to move.
    return { ok: false, reason: 'noPointers' };
  }

  // mirror
  if (move.kind === 'absorb') return { ok: false, reason: 'noCursor' };
  const crossed = state.left >= state.right;

  if (move.kind === 'match') {
    if (crossed) return { ok: false, reason: 'crossed' };
    const a = op.text[state.left]!;
    const b = op.text[state.right]!;
    if (a !== b) return { ok: false, reason: 'notEqual', expected: b };
    return {
      ok: true,
      kind: move.kind,
      state: { ...state, left: state.left + 1, right: state.right - 1 },
    };
  }

  if (move.kind === 'mismatch') {
    if (crossed) return { ok: false, reason: 'crossed' };
    const a = op.text[state.left]!;
    const b = op.text[state.right]!;
    if (a === b) return { ok: false, reason: 'reallyEqual', expected: a };
    // One honest unequal pair settles the whole op — no second look needed.
    const verdict: PressVerdict = 'broken';
    return {
      ok: true,
      kind: move.kind,
      verdict,
      state: advanceOp(level, { ...state, verdicts: [...state.verdicts, verdict] }),
    };
  }

  // settle: claim the palindrome — only once the pointers have met or crossed.
  if (!crossed) return { ok: false, reason: 'stillChecking', expected: op.text[state.left]! };
  const verdict: PressVerdict = 'mirror';
  return {
    ok: true,
    kind: move.kind,
    verdict,
    state: advanceOp(level, { ...state, verdicts: [...state.verdicts, verdict] }),
  };
}

export interface CanonicalRun {
  actions: number;
  state: PressState;
}

/** The textbook run: absorb to each boundary, stamp there; match until the pointers cross or a pair differs. */
export function simulateCanonical(level: PressLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.reduce((total, op) => total + op.text.length + 2, 8);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    let move: PressMove;
    if (op.kind === 'rle') {
      const next = op.text[state.cursor] ?? null;
      move = next !== null && next === state.run!.char ? { kind: 'absorb' } : { kind: 'settle' };
    } else if (state.left >= state.right) {
      move = { kind: 'settle' };
    } else {
      move =
        op.text[state.left] === op.text[state.right] ? { kind: 'match' } : { kind: 'mismatch' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical press run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical press run did not finish ${level.id}`);
}

const rle = (text: string): PressOp => ({ kind: 'rle', text });
const mirror = (text: string): PressOp => ({ kind: 'mirror', text });

export const LEVELS: PressLevel[] = [
  {
    id: 'lp-01',
    title: 'First stamp',
    objective: 'Stamp one short word into two runs — absorb with →, stamp with ↵.',
    lesson:
      'Run-length encoding never looks back: one cursor, one open run, and every tile is read exactly once. A letter and a count are the only memory the pass needs, no matter how long the text grows.',
    ops: [rle('lllooo')],
    par: 6,
  },
  {
    id: 'lp-02',
    title: 'The long galley',
    objective: 'Encode a four-run text in a single left-to-right pass.',
    lesson:
      'Four runs, one pass. The cursor never revisits a tile, because the open run already remembers everything the pass has seen — the letter and how many times. That is O(1) extra state doing the work of a rescan.',
    ops: [rle('ppprreess')],
    par: 9,
  },
  {
    id: 'lp-03',
    title: 'Mirror proof',
    objective: 'Verify a palindrome with two pointers — claim each equal pair.',
    lesson:
      'Two pointers meet in the middle: each pair is checked once, and the moment they cross, every pair has been checked — the claim is already proved. Half a pass, constant state, and no reversed copy of the string.',
    ops: [mirror('racecar')],
    par: 4,
  },
  {
    id: 'lp-04',
    title: 'The broken mirror',
    objective: 'Catch a mismatch the moment it appears, then verify a true mirror.',
    lesson:
      'One honest mismatch settles the whole question — the verdict needs no second look at the rest of the text. Where the pointers stopped is all the proof a "no" ever needs, which is why early exits keep scans cheap.',
    ops: [mirror('roper'), mirror('noon')],
    par: 5,
  },
  {
    id: 'lp-05',
    title: 'The whole shop',
    objective: 'Run the full shop — stamp a text, then verify a mirror.',
    lesson:
      'Stamping and mirroring are the same discipline: touch each character once, carry only a run or a pair of pointers, and settle the moment the state proves the answer. That is the string family’s core move.',
    ops: [rle('ppprress'), mirror('level')],
    par: 11,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
