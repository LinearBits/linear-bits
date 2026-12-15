/**
 * Pure bit engine for the Bit Smith dojo game.
 * Three honest tools forge every answer: n AND (n-1) snuffs exactly the lowest
 * lit lamp, XOR folding cancels pairs, and a right shift slides a bit toward
 * lamp 0. Every op in the smithy is one of those identities, played by hand —
 * the exact identities the bit-manipulation problems are built on.
 */

type BitOpKind = 'count' | 'power' | 'single' | 'extract';

export type BitOp =
  | { kind: 'count'; n: number }
  | { kind: 'power'; n: number }
  | { kind: 'single'; values: readonly number[] }
  | { kind: 'extract'; n: number; bit: number };

export interface BitsLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** How many bit lamps the forge shows. */
  width: number;
  ops: BitOp[];
  par: number;
}

export interface BitsState {
  /** Value on the lamps: the working register, or the XOR accumulator. */
  register: number;
  /** count: successful strikes so far — when the lamps go dark, this IS the answer. */
  cleared: number;
  /** power: whether the single n AND (n-1) probe has been struck. */
  probed: boolean;
  /** single: how many stream values are already folded into the accumulator. */
  folded: number;
  /** extract: right shifts done so far. */
  shifted: number;
  /** extract: whether the final AND-with-1 mask has been applied. */
  masked: boolean;
  opAt: number;
  done: boolean;
}

export type BitsMove =
  | { kind: 'and' }
  | { kind: 'xor' }
  | { kind: 'shift' }
  | { kind: 'digit'; digit: number }
  | { kind: 'claim' }
  | { kind: 'reject' };

type BitsMoveError =
  | 'done'
  | 'wrongTool'
  | 'countSpent'
  | 'stillGlowing'
  | 'wrongCount'
  | 'alreadyProbed'
  | 'notProbed'
  | 'notPower'
  | 'isPower'
  | 'streamSpent'
  | 'stillFolding'
  | 'wrongSurvivor'
  | 'shiftFirst'
  | 'noMoreShifts'
  | 'alreadyMasked'
  | 'maskFirst'
  | 'bitDark'
  | 'bitLit'
  | 'needDigit';

export type BitsMoveResult =
  | { ok: true; state: BitsState; kind: BitsMove['kind']; opKind: BitOpKind; settled: boolean }
  | { ok: false; reason: BitsMoveError; expected?: string };

export function popcount(n: number): number {
  let value = n;
  let count = 0;
  while (value !== 0) {
    value &= value - 1;
    count += 1;
  }
  return count;
}

/** Lamp values, most significant first, for a register of `width` lamps. */
export function lampBits(value: number, width: number): boolean[] {
  return Array.from({ length: width }, (_, i) => ((value >> (width - 1 - i)) & 1) === 1);
}

function initialRegister(op: BitOp | undefined): number {
  if (!op) return 0;
  // The XOR accumulator starts dark; every other tool works on the op's number.
  return op.kind === 'single' ? 0 : op.n;
}

export function createState(level: BitsLevel): BitsState {
  return {
    register: initialRegister(level.ops[0]),
    cleared: 0,
    probed: false,
    folded: 0,
    shifted: 0,
    masked: false,
    opAt: 0,
    done: level.ops.length === 0,
  };
}

export function currentOp(level: BitsLevel, state: BitsState): BitOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: BitsState): boolean {
  return state.done;
}

/** True once the current op only waits for its number — the popcount or the survivor. */
export function awaitingDigit(level: BitsLevel, state: BitsState): boolean {
  const op = currentOp(level, state);
  if (!op) return false;
  if (op.kind === 'count') return state.register === 0;
  if (op.kind === 'single') return state.folded >= op.values.length;
  return false;
}

/** True once the current op only waits for its ↵ / - verdict. */
export function awaitingVerdict(level: BitsLevel, state: BitsState): boolean {
  const op = currentOp(level, state);
  if (!op) return false;
  if (op.kind === 'power') return state.probed;
  if (op.kind === 'extract') return state.masked;
  return false;
}

/** The tool key the canonical run would strike now, or null when a claim is due. */
export function canonicalToolKey(level: BitsLevel, state: BitsState): '&' | '^' | '>' | null {
  const op = currentOp(level, state);
  if (!op || state.done) return null;
  if (op.kind === 'count') return state.register !== 0 ? '&' : null;
  if (op.kind === 'power') return state.probed ? null : '&';
  if (op.kind === 'single') return state.folded < op.values.length ? '^' : null;
  if (state.masked) return null;
  return state.shifted < op.bit ? '>' : '&';
}

function advanceOp(level: BitsLevel, state: BitsState): BitsState {
  const opAt = state.opAt + 1;
  return {
    register: initialRegister(level.ops[opAt]),
    cleared: 0,
    probed: false,
    folded: 0,
    shifted: 0,
    masked: false,
    opAt,
    done: opAt >= level.ops.length,
  };
}

function okMove(
  move: BitsMove,
  op: BitOp,
  state: BitsState,
  settled: boolean,
): Extract<BitsMoveResult, { ok: true }> {
  return { ok: true, state, kind: move.kind, opKind: op.kind, settled };
}

export function applyMove(level: BitsLevel, state: BitsState, move: BitsMove): BitsMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;

  if (move.kind === 'and') {
    if (op.kind === 'count') {
      if (state.register === 0) return { ok: false, reason: 'countSpent' };
      return okMove(
        move,
        op,
        { ...state, register: state.register & (state.register - 1), cleared: state.cleared + 1 },
        false,
      );
    }
    if (op.kind === 'power') {
      if (state.probed) return { ok: false, reason: 'alreadyProbed' };
      return okMove(
        move,
        op,
        { ...state, register: state.register & (state.register - 1), probed: true },
        false,
      );
    }
    if (op.kind === 'extract') {
      if (state.masked) return { ok: false, reason: 'alreadyMasked' };
      if (state.shifted < op.bit) return { ok: false, reason: 'shiftFirst', expected: '>' };
      return okMove(move, op, { ...state, register: state.register & 1, masked: true }, false);
    }
    return { ok: false, reason: 'wrongTool', expected: '^' };
  }

  if (move.kind === 'xor') {
    if (op.kind !== 'single') return { ok: false, reason: 'wrongTool', expected: '&' };
    if (state.folded >= op.values.length) return { ok: false, reason: 'streamSpent' };
    return okMove(
      move,
      op,
      {
        ...state,
        register: state.register ^ op.values[state.folded]!,
        folded: state.folded + 1,
      },
      false,
    );
  }

  if (move.kind === 'shift') {
    if (op.kind !== 'extract') return { ok: false, reason: 'wrongTool' };
    if (state.shifted >= op.bit) return { ok: false, reason: 'noMoreShifts', expected: '&' };
    return okMove(
      move,
      op,
      { ...state, register: state.register >> 1, shifted: state.shifted + 1 },
      false,
    );
  }

  if (move.kind === 'digit') {
    if (op.kind === 'count') {
      if (state.register !== 0) return { ok: false, reason: 'stillGlowing', expected: '&' };
      if (move.digit !== state.cleared) return { ok: false, reason: 'wrongCount' };
      return okMove(move, op, advanceOp(level, state), true);
    }
    if (op.kind === 'single') {
      if (state.folded < op.values.length)
        return { ok: false, reason: 'stillFolding', expected: '^' };
      if (move.digit !== state.register) return { ok: false, reason: 'wrongSurvivor' };
      return okMove(move, op, advanceOp(level, state), true);
    }
    return { ok: false, reason: 'wrongTool' };
  }

  if (move.kind === 'claim') {
    if (op.kind === 'power') {
      if (!state.probed) return { ok: false, reason: 'notProbed', expected: '&' };
      if (state.register !== 0) return { ok: false, reason: 'notPower' };
      return okMove(move, op, advanceOp(level, state), true);
    }
    if (op.kind === 'extract') {
      if (!state.masked) return { ok: false, reason: 'maskFirst' };
      if (state.register === 0) return { ok: false, reason: 'bitDark' };
      return okMove(move, op, advanceOp(level, state), true);
    }
    return { ok: false, reason: 'needDigit' };
  }

  // reject: only a probe that stayed lit, or a masked lamp that stayed dark.
  if (op.kind === 'power') {
    if (!state.probed) return { ok: false, reason: 'notProbed', expected: '&' };
    if (state.register === 0) return { ok: false, reason: 'isPower' };
    return okMove(move, op, advanceOp(level, state), true);
  }
  if (op.kind === 'extract') {
    if (!state.masked) return { ok: false, reason: 'maskFirst' };
    if (state.register !== 0) return { ok: false, reason: 'bitLit' };
    return okMove(move, op, advanceOp(level, state), true);
  }
  return { ok: false, reason: 'needDigit' };
}

function opCost(op: BitOp): number {
  if (op.kind === 'count') return popcount(op.n) + 1;
  if (op.kind === 'power') return 2;
  if (op.kind === 'single') return op.values.length + 1;
  return op.bit + 2;
}

function canonicalMove(level: BitsLevel, state: BitsState): BitsMove {
  const op = level.ops[state.opAt]!;
  if (op.kind === 'count') {
    return state.register !== 0 ? { kind: 'and' } : { kind: 'digit', digit: state.cleared };
  }
  if (op.kind === 'power') {
    if (!state.probed) return { kind: 'and' };
    return state.register === 0 ? { kind: 'claim' } : { kind: 'reject' };
  }
  if (op.kind === 'single') {
    return state.folded < op.values.length
      ? { kind: 'xor' }
      : { kind: 'digit', digit: state.register };
  }
  if (state.shifted < op.bit) return { kind: 'shift' };
  if (!state.masked) return { kind: 'and' };
  return state.register === 1 ? { kind: 'claim' } : { kind: 'reject' };
}

export interface CanonicalRun {
  actions: number;
  state: BitsState;
}

/** The textbook run: the right tool every time, then the verdict the lamps proved. */
export function simulateCanonical(level: BitsLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.reduce((total, op) => total + opCost(op), 8);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`canonical forge run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical forge run did not finish ${level.id}`);
}

export const LEVELS: BitsLevel[] = [
  {
    id: 'bw-01',
    title: 'Snuff the lamps',
    objective: 'Strike 13 dark with &, then name how many strikes it took.',
    lesson:
      'n AND (n-1) erases exactly the lowest set bit and touches nothing else. Count the strikes it takes to reach zero and you have counted the set bits — without ever looking at a lamp twice.',
    width: 4,
    ops: [{ kind: 'count', n: 13 }],
    par: 4,
  },
  {
    id: 'bw-02',
    title: 'The lone lamp',
    objective: 'Probe 8 and 6 — claim the power of two, reject the impostor.',
    lesson:
      'A power of two keeps exactly one lamp lit, so a single n AND (n-1) strike darkens it completely. Anything left glowing after the probe proves a second bit was there all along.',
    width: 4,
    ops: [
      { kind: 'power', n: 8 },
      { kind: 'power', n: 6 },
    ],
    par: 4,
  },
  {
    id: 'bw-03',
    title: 'Pairs cancel',
    objective: 'Fold the stream with ^ until the pairs cancel, then name the survivor.',
    lesson:
      'XOR is its own inverse: folding a value in twice is the same as never folding it at all. Run the whole stream and every pair vanishes into darkness, leaving only the value that came alone.',
    width: 4,
    ops: [{ kind: 'single', values: [2, 7, 2, 5, 7] }],
    par: 6,
  },
  {
    id: 'bw-04',
    title: 'Read one lamp',
    objective: 'Shift each wanted bit down to lamp 0, mask it, and call it lit or dark.',
    lesson:
      'Shifting right is dividing by two: each strike slides every lamp one place down. Move the wanted bit to lamp 0, mask with 1, and the whole number reduces to a single honest answer.',
    width: 5,
    ops: [
      { kind: 'extract', n: 22, bit: 2 },
      { kind: 'extract', n: 9, bit: 1 },
    ],
    par: 7,
  },
  {
    id: 'bw-05',
    title: 'The full toolbox',
    objective: 'Run the full toolbox — count, probe, fold, and read, one op each.',
    lesson:
      'Every tool is one identity: AND with n-1 to snuff, XOR to cancel, shift to divide. The forge never loops over lamps it does not need — that economy is the whole point of bit tricks.',
    width: 6,
    ops: [
      { kind: 'count', n: 45 },
      { kind: 'power', n: 32 },
      { kind: 'single', values: [4, 9, 4] },
      { kind: 'extract', n: 44, bit: 3 },
    ],
    par: 16,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
