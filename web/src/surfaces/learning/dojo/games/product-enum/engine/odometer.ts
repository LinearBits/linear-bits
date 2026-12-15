/**
 * Pure product-enumeration engine for the Odometer Roll dojo game.
 * A fixed row of wheels, each with its own menu of candidates. Setting a wheel
 * opens the next one fresh; setting the last wheel emits one reading; a wheel
 * whose whole menu is tried under the current prefix carries back — through
 * every spent wheel behind it at once — the way an odometer rolls 0199 over to
 * 0200. The walk is done when every reading of the product has been visited.
 */

/**
 * The most candidates one wheel may list: the digit keys 1..4 are what name
 * them, so a fifth candidate would be a move no key and no touch button can
 * make — an unwinnable level rather than a hard one.
 */
export const MAX_MENU = 4;

export interface OdometerSlot {
  /** What this wheel stands for: a bit, a digit's letters, one of the arrays. */
  label: string;
  /** The candidates this wheel can be set to, in the order the loop tries them. */
  menu: string[];
}

export interface OdometerLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  slots: OdometerSlot[];
  /**
   * How many readings the odometer has already rolled past when the level
   * opens. 0 is a fresh walk; anything else drops the player mid-roll, standing
   * on the wheel that emitted the last reading.
   */
  start: number;
  /** Put between candidates when a reading is spelled out — arrays of items need one, letters do not. */
  joiner?: string;
  par: number;
}

export interface OdometerState {
  /** Candidate index set on each closed wheel — always shorter than the row. */
  path: readonly number[];
  /**
   * tried[d] is the list of candidate indices the loop at wheel d has already
   * run under the current prefix; tried has one entry per closed wheel plus
   * one for the open wheel.
   */
  tried: readonly (readonly number[])[];
  /** How many readings the walk has visited, duplicates included. */
  visited: number;
  /** Every distinct reading emitted so far, in emission order. */
  emitted: readonly string[];
  /** Readings that were visited a second time and dropped by the key set. */
  dupes: number;
  commits: number;
  carries: number;
  done: boolean;
}

export type OdometerMove = { kind: 'commit'; index: number } | { kind: 'carry' };

type OdometerMoveError = 'done' | 'noSuchCandidate' | 'alreadyTried' | 'notExhausted';

export type OdometerMoveResult =
  | {
      ok: true;
      state: OdometerState;
      kind: OdometerMove['kind'];
      /** Commit: the wheel that was set (0-based). Carry: the wheel it landed on. */
      wheel: number;
      /** Commit on the last wheel: the reading it produced. */
      reading?: string;
      /** That reading was already on the ledger, so the key set dropped it. */
      duplicate?: boolean;
      /** Carry: how many spent wheels rolled over in this one move. */
      rolled?: number;
    }
  | {
      ok: false;
      reason: OdometerMoveError;
      /** The open wheel, 0-based. */
      wheel: number;
      /** The candidate the key named, when it named one. */
      candidate?: string;
      /** Which key named it (0-based), when the key named a candidate at all. */
      candidateIndex?: number;
      /**
       * Menu positions the open wheel has not run under this prefix, 0-based.
       * Positions, not names: a wheel may list the same name twice — two arrays
       * that share an item — and each listing is its own key, so a message built
       * from names alone cannot say which key is still owed.
       */
      untried: number[];
    };

/** One reading spelled out the way the ledger shows it. */
function spell(level: OdometerLevel, parts: readonly string[]): string {
  return parts.join(level.joiner ?? '');
}

/** Every reading the row can produce, in the order the loop visits them. */
export function allReadings(level: OdometerLevel): string[] {
  let out: string[][] = [[]];
  for (const slot of level.slots) {
    const next: string[][] = [];
    for (const prefix of out) for (const candidate of slot.menu) next.push([...prefix, candidate]);
    out = next;
  }
  return out.map((parts) => spell(level, parts));
}

/** How many readings the walk visits — the menu sizes multiplied out. */
export function readingCount(level: OdometerLevel): number {
  return level.slots.reduce((total, slot) => total * slot.menu.length, 1);
}

/** How many readings the ledger holds once the walk is done: duplicates fold away. */
export function ledgerTotal(level: OdometerLevel): number {
  return new Set(allReadings(level)).size;
}

/** The wheel the player is standing on. */
export function openWheel(state: OdometerState): number {
  return state.path.length;
}

/** The open wheel's candidates the loop has not run yet, in menu order. */
export function untriedIndices(level: OdometerLevel, state: OdometerState): number[] {
  const wheel = openWheel(state);
  const tried = new Set(state.tried[wheel] ?? []);
  const menu = level.slots[wheel]?.menu ?? [];
  return menu.map((_, index) => index).filter((index) => !tried.has(index));
}

export function isExhausted(level: OdometerLevel, state: OdometerState): boolean {
  return untriedIndices(level, state).length === 0;
}

/** The reading the closed wheels spell so far. */
function prefixParts(level: OdometerLevel, state: OdometerState): string[] {
  return state.path.map((index, wheel) => level.slots[wheel]!.menu[index]!);
}

export function prefixOf(level: OdometerLevel, state: OdometerState): string {
  return spell(level, prefixParts(level, state));
}

export function isComplete(state: OdometerState): boolean {
  return state.done;
}

function freshState(): OdometerState {
  return {
    path: [],
    tried: [[]],
    visited: 0,
    emitted: [],
    dupes: 0,
    commits: 0,
    carries: 0,
    done: false,
  };
}

/** The textbook next move from this state: the first untried candidate, else the carry. */
export function canonicalMove(level: OdometerLevel, state: OdometerState): OdometerMove {
  const untried = untriedIndices(level, state);
  return untried.length > 0 ? { kind: 'commit', index: untried[0]! } : { kind: 'carry' };
}

function moveLimit(level: OdometerLevel): number {
  return readingCount(level) * (level.slots.length + 1) * 2 + 8;
}

/**
 * Roll a fresh odometer forward until `start` readings have been visited. A
 * start the row cannot reach, or one that leaves nothing to roll, is not a
 * level, and says so.
 */
export function replayTo(level: OdometerLevel, start: number): OdometerState {
  const total = readingCount(level);
  if (level.slots.length === 0 || level.slots.some((slot) => slot.menu.length === 0)) {
    throw new Error(`odometer level ${level.id} has an empty wheel`);
  }
  const wide = level.slots.find((slot) => slot.menu.length > MAX_MENU);
  if (wide) {
    throw new Error(
      `odometer level ${level.id} lists ${wide.menu.length} candidates on ${wide.label}, and only ${MAX_MENU} keys name them`,
    );
  }
  if (!Number.isInteger(start) || start < 0 || start >= total) {
    throw new Error(`odometer level ${level.id} cannot start at reading ${start} of ${total}`);
  }
  let state = freshState();
  const limit = moveLimit(level);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (state.visited >= start) return state;
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`odometer replay blocked on ${level.id}: ${result.reason}`);
    state = result.state;
  }
  throw new Error(`odometer replay did not reach reading ${start} on ${level.id}`);
}

export function createState(level: OdometerLevel): OdometerState {
  return replayTo(level, level.start);
}

export function applyMove(
  level: OdometerLevel,
  state: OdometerState,
  move: OdometerMove,
): OdometerMoveResult {
  const wheel = openWheel(state);
  const slot = level.slots[wheel]!;
  const untried = untriedIndices(level, state);
  if (state.done) return { ok: false, reason: 'done', wheel, untried };
  const tried = state.tried[wheel] ?? [];

  if (move.kind === 'commit') {
    const candidate = slot.menu[move.index];
    if (candidate === undefined) {
      return { ok: false, reason: 'noSuchCandidate', wheel, untried };
    }
    // The loop at this wheel runs each candidate once under one prefix: a second
    // run would walk the same subtree again and visit every reading under it twice.
    if (tried.includes(move.index)) {
      return {
        ok: false,
        reason: 'alreadyTried',
        wheel,
        candidate,
        candidateIndex: move.index,
        untried,
      };
    }
    const nextTried = state.tried.map((set, index) =>
      index === wheel ? [...set, move.index] : set,
    );
    const commits = state.commits + 1;
    if (wheel === level.slots.length - 1) {
      // The last wheel is the base case: the reading is emitted and the frame
      // returns at once, so the player stays on this wheel with one more tried.
      const reading = spell(level, [...prefixParts(level, state), candidate]);
      const duplicate = state.emitted.includes(reading);
      const emitted = duplicate ? state.emitted : [...state.emitted, reading];
      const visited = state.visited + 1;
      return {
        ok: true,
        kind: 'commit',
        wheel,
        reading,
        duplicate,
        state: {
          ...state,
          tried: nextTried,
          visited,
          emitted,
          dupes: state.dupes + (duplicate ? 1 : 0),
          commits,
          done: visited === readingCount(level),
        },
      };
    }
    return {
      ok: true,
      kind: 'commit',
      wheel,
      state: { ...state, path: [...state.path, move.index], tried: [...nextTried, []], commits },
    };
  }

  // Carry: the loop at this wheel returns only once it has run every candidate,
  // and it keeps returning through every wheel behind it that is spent too.
  if (untried.length > 0) {
    return { ok: false, reason: 'notExhausted', wheel, untried };
  }
  let path = state.path;
  let triedStack = state.tried;
  let rolled = 0;
  while (path.length > 0) {
    path = path.slice(0, -1);
    triedStack = triedStack.slice(0, -1);
    rolled += 1;
    const landed: OdometerState = { ...state, path, tried: triedStack };
    if (!isExhausted(level, landed)) break;
  }
  // Every wheel spent down to the root means the product is fully visited, and
  // that state is already marked done — so a carry always lands somewhere.
  return {
    ok: true,
    kind: 'carry',
    wheel: path.length,
    rolled,
    state: { ...state, path, tried: triedStack, carries: state.carries + 1 },
  };
}

export interface CanonicalRun {
  actions: number;
  state: OdometerState;
}

/**
 * The textbook run from the level's starting reading: set the first untried
 * candidate, carry when the wheel is spent, stop when the product is visited.
 */
export function simulateCanonical(level: OdometerLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = moveLimit(level);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok)
      throw new Error(`canonical odometer run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical odometer run did not finish ${level.id}`);
}

const BITS: OdometerSlot['menu'] = ['0', '1'];

export const LEVELS: OdometerLevel[] = [
  {
    id: 'od-01',
    title: 'Two wheels',
    objective: 'Set the first wheel, run the second through its menu, carry once, and finish.',
    lesson:
      'A product is a row of wheels, not a pile of choices: wheel one holds still while wheel two runs its whole menu, and only a spent wheel sends you back. On this two-wheel row every key is one line of the recursion; further up the ladder a single carry will stand for a whole run of returns.',
    slots: [
      { label: 'wheel 1', menu: ['a', 'b'] },
      { label: 'wheel 2', menu: ['x', 'y'] },
    ],
    start: 0,
    par: 7,
  },
  {
    id: 'od-02',
    title: 'Wider menus',
    objective: 'Three candidates a wheel: nine readings, and every one of them visited once.',
    lesson:
      'The count is the menus multiplied out — 3 × 3 = 9 readings — and the loop at each wheel is what guarantees no reading is skipped or repeated. A candidate already tried under this prefix is refused: the loop never runs it twice.',
    slots: [
      { label: 'wheel 1', menu: ['p', 'q', 'r'] },
      { label: 'wheel 2', menu: ['1', '2', '3'] },
    ],
    start: 0,
    par: 14,
  },
  {
    id: 'od-03',
    title: 'Three wheels',
    objective: 'Roll all eight binary readings off three bit wheels.',
    lesson:
      'With a third wheel the carry can chain: 011 spends wheel three, and wheel two is spent as well, so one carry rolls both and lands you back on wheel one. That chain is the odometer rolling 0199 to 0200.',
    slots: [
      { label: 'bit 1', menu: BITS },
      { label: 'bit 2', menu: BITS },
      { label: 'bit 3', menu: BITS },
    ],
    start: 0,
    par: 17,
  },
  {
    id: 'od-04',
    title: 'Pick it up mid-roll',
    objective:
      'Thirteen of the 27 readings are already visited — finish the roll from where it stands.',
    lesson:
      'The state of the walk is nothing but the row and what each wheel has tried under its prefix. Read it off the board, and the next move is fixed: an untried candidate if the open wheel has one, the carry if it does not.',
    slots: [
      { label: 'digit 2', menu: ['a', 'b', 'c'] },
      { label: 'digit 3', menu: ['d', 'e', 'f'] },
      { label: 'digit 4', menu: ['g', 'h', 'i'] },
    ],
    start: 13,
    par: 23,
  },
  {
    id: 'od-05',
    title: 'The long carry',
    objective:
      'Four bit wheels, three readings in: roll the last thirteen home through a triple carry.',
    lesson:
      'Four wheels of two make sixteen readings, and 0111 spends three wheels at once — one carry rolls all three before wheel one moves. Every product problem is this same row: fixed wheels, one menu each, emit at the end, carry when spent.',
    slots: [
      { label: 'bit 1', menu: BITS },
      { label: 'bit 2', menu: BITS },
      { label: 'bit 3', menu: BITS },
      { label: 'bit 4', menu: BITS },
    ],
    start: 3,
    par: 29,
  },
];
