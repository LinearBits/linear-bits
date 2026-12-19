/**
 * Pure front-desk engine for the Front Desk dojo game.
 * A tiny hotel keeps one invariant perfectly: an arrival always takes the
 * LOWEST-numbered free slot. Every op is an API call against that rule —
 * which is exactly what a design problem is: one invariant, held under
 * every call order.
 */

export type DeskOp =
  | { kind: 'arrive'; guest: string }
  | { kind: 'leave'; guest: string }
  | { kind: 'vacancy' };

export interface DeskLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Number of rooms on the shelf behind the desk. */
  slots: number;
  ops: DeskOp[];
  par: number;
}

export interface DeskState {
  /** Slot -> guest name, or null while the room is free. */
  rooms: readonly (string | null)[];
  /** Slot the clerk is standing at. */
  cursor: number;
  opAt: number;
  done: boolean;
}

export type DeskMove =
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'claim' }
  | { kind: 'reject' };

type DeskSettle = 'checkedIn' | 'turnedAway' | 'checkedOut' | 'vacancyOpen' | 'vacancyFull';

type DeskMoveError =
  | 'done'
  | 'occupied'
  | 'notLowest'
  | 'deskFull'
  | 'roomOpen'
  | 'wrongRoom'
  | 'noTurnAway'
  | 'vacancyYes'
  | 'vacancyNo';

export type DeskMoveResult =
  | {
      ok: true;
      state: DeskState;
      kind: DeskMove['kind'];
      free: boolean;
      settled: DeskSettle | null;
    }
  | { ok: false; reason: DeskMoveError; slot?: number };

export function createState(level: DeskLevel): DeskState {
  return {
    rooms: Array.from({ length: level.slots }, () => null),
    cursor: 0,
    opAt: 0,
    done: level.ops.length === 0,
  };
}

export function currentOp(level: DeskLevel, state: DeskState): DeskOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: DeskState): boolean {
  return state.done;
}

/** The slot the invariant hands to the next arrival, or null when the desk is full. */
export function lowestFreeSlot(state: DeskState): number | null {
  const index = state.rooms.indexOf(null);
  return index === -1 ? null : index;
}

/** The slot holding this guest, or null if they are not checked in. */
export function guestSlot(state: DeskState, guest: string): number | null {
  const index = state.rooms.indexOf(guest);
  return index === -1 ? null : index;
}

export function occupiedCount(state: DeskState): number {
  return state.rooms.reduce((count, room) => count + (room === null ? 0 : 1), 0);
}

/** Guests currently in house, in slot order, for the complete card and tests. */
export function guestsIn(state: DeskState): string[] {
  return state.rooms.filter((room): room is string => room !== null);
}

function advanceOp(
  level: DeskLevel,
  state: DeskState,
  rooms: readonly (string | null)[],
): DeskState {
  const opAt = state.opAt + 1;
  return { ...state, rooms, opAt, done: opAt >= level.ops.length };
}

export function applyMove(level: DeskLevel, state: DeskState, move: DeskMove): DeskMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  // Walking the desk is free: it repositions the clerk and settles nothing.
  if (move.kind === 'left' || move.kind === 'right') {
    const dir = move.kind === 'left' ? -1 : 1;
    const cursor = (state.cursor + dir + level.slots) % level.slots;
    return { ok: true, kind: move.kind, free: true, settled: null, state: { ...state, cursor } };
  }

  const op = level.ops[state.opAt]!;
  const lowest = lowestFreeSlot(state);

  if (op.kind === 'arrive') {
    if (move.kind === 'claim') {
      if (lowest === null) return { ok: false, reason: 'deskFull' };
      if (state.rooms[state.cursor] !== null)
        return { ok: false, reason: 'occupied', slot: lowest };
      // Free, but the invariant is not "a free slot" — it is THE lowest one.
      if (state.cursor !== lowest) return { ok: false, reason: 'notLowest', slot: lowest };
      const rooms = [...state.rooms];
      rooms[state.cursor] = op.guest;
      return {
        ok: true,
        kind: move.kind,
        free: false,
        settled: 'checkedIn',
        state: advanceOp(level, state, rooms),
      };
    }
    // reject: a turn-away is only honest when no room is free.
    if (lowest !== null) return { ok: false, reason: 'roomOpen', slot: lowest };
    return {
      ok: true,
      kind: move.kind,
      free: false,
      settled: 'turnedAway',
      state: advanceOp(level, state, state.rooms),
    };
  }

  if (op.kind === 'leave') {
    const slot = guestSlot(state, op.guest);
    if (move.kind === 'claim') {
      if (slot === null || state.cursor !== slot) {
        return slot === null
          ? { ok: false, reason: 'wrongRoom' }
          : { ok: false, reason: 'wrongRoom', slot };
      }
      const rooms = [...state.rooms];
      rooms[state.cursor] = null;
      return {
        ok: true,
        kind: move.kind,
        free: false,
        settled: 'checkedOut',
        state: advanceOp(level, state, rooms),
      };
    }
    return slot === null
      ? { ok: false, reason: 'noTurnAway' }
      : { ok: false, reason: 'noTurnAway', slot };
  }

  // vacancy: the structure itself holds the answer — claim only what is true.
  if (move.kind === 'claim') {
    if (lowest === null) return { ok: false, reason: 'vacancyNo' };
    return {
      ok: true,
      kind: move.kind,
      free: false,
      settled: 'vacancyOpen',
      state: advanceOp(level, state, state.rooms),
    };
  }
  if (lowest !== null) return { ok: false, reason: 'vacancyYes', slot: lowest };
  return {
    ok: true,
    kind: move.kind,
    free: false,
    settled: 'vacancyFull',
    state: advanceOp(level, state, state.rooms),
  };
}

export interface CanonicalRun {
  actions: number;
  state: DeskState;
}

/**
 * The textbook shift: walk (free) to the slot the invariant picked, then settle
 * every call with exactly one action — so par is always the number of calls.
 */
export function simulateCanonical(level: DeskLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.length * (level.slots + 2) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    let target: number | null = null;
    let settle: DeskMove;
    if (op.kind === 'arrive') {
      const lowest = lowestFreeSlot(state);
      if (lowest === null) {
        settle = { kind: 'reject' };
      } else {
        target = lowest;
        settle = { kind: 'claim' };
      }
    } else if (op.kind === 'leave') {
      const slot = guestSlot(state, op.guest);
      if (slot === null)
        throw new Error(`canonical desk shift blocked on ${level.id}: guest missing`);
      target = slot;
      settle = { kind: 'claim' };
    } else {
      settle = lowestFreeSlot(state) === null ? { kind: 'reject' } : { kind: 'claim' };
    }
    if (target !== null && state.cursor !== target) {
      const walked = applyMove(level, state, {
        kind: target > state.cursor ? 'right' : 'left',
      });
      if (!walked.ok)
        throw new Error(`canonical desk shift blocked on ${level.id}: ${walked.reason}`);
      state = walked.state;
      continue;
    }
    const result = applyMove(level, state, settle);
    if (!result.ok)
      throw new Error(`canonical desk shift blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical desk shift did not finish ${level.id}`);
}

const arrive = (guest: string): DeskOp => ({ kind: 'arrive', guest });
const leave = (guest: string): DeskOp => ({ kind: 'leave', guest });
const vacancy = (): DeskOp => ({ kind: 'vacancy' });

export const LEVELS: DeskLevel[] = [
  {
    id: 'fd-01',
    title: 'Opening shift',
    objective: 'Check three guests in, one per call, low rooms first.',
    lesson:
      'The front desk has one rule: an arrival takes the lowest-numbered free slot. That rule is not a style choice — it is the API contract every later call will be judged against.',
    slots: 3,
    ops: [arrive('Al'), arrive('Bo'), arrive('Cy')],
    par: 3,
  },
  {
    id: 'fd-02',
    title: 'The low room opens',
    objective: 'Reuse the freed low room before any higher empty slot.',
    lesson:
      'When a low room frees up, the next arrival must take it before any higher empty. A design structure is only correct if old state feeds new answers — a freed slot is live state, not history.',
    slots: 3,
    ops: [arrive('Al'), arrive('Bo'), leave('Al'), arrive('Cy'), arrive('Di')],
    par: 5,
  },
  {
    id: 'fd-03',
    title: 'Vacancy calls',
    objective: 'Answer vacancy calls straight from the shelf of rooms.',
    lesson:
      'A vacancy call never gets a guess. The structure itself holds the answer: claim yes only while a slot is truly free, and full only when every room is taken. Reads are promises too.',
    slots: 3,
    ops: [arrive('Al'), vacancy(), arrive('Bo'), arrive('Cy'), vacancy(), leave('Bo'), vacancy()],
    par: 7,
  },
  {
    id: 'fd-04',
    title: 'Full house',
    objective: 'Run a full house: turn guests away only when no slot is free.',
    lesson:
      'A full desk has exactly one honest move: turn the guest away. The invariant does not bend under pressure — and the moment a room frees, the very next arrival takes the lowest one again.',
    slots: 3,
    ops: [
      arrive('Al'),
      arrive('Bo'),
      arrive('Cy'),
      arrive('Di'),
      leave('Al'),
      arrive('Ed'),
      arrive('Jo'),
    ],
    par: 7,
  },
  {
    id: 'fd-05',
    title: 'The whole shift',
    objective: 'Hold the invariant through a whole shift of mixed calls.',
    lesson:
      'Every design problem is this shift: one invariant, held across arrivals, departures, and reads in any order. If the rule survives the whole call log, the structure is correct.',
    slots: 6,
    ops: [
      arrive('Al'),
      arrive('Bo'),
      arrive('Cy'),
      leave('Bo'),
      arrive('Di'),
      vacancy(),
      arrive('Ed'),
      arrive('Jo'),
      leave('Al'),
      arrive('Lu'),
      vacancy(),
    ],
    par: 11,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
