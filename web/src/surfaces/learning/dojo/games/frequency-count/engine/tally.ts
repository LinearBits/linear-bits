/**
 * Pure frequency-tally engine for the Tally Rack dojo game.
 * Every level runs the same two-beat loop the counting problems run: a first
 * pass that touches one count cell per input item, then a second pass that
 * either spends those counts against a demand or emits keys in the order the
 * rack dictates. Which second pass runs is the level's mode.
 */

export type TallyMode =
  /** Is anagram: ++ for every s letter, -- for every t letter, all counts zero. */
  | 'cancel'
  /** Ransom note / subset words: count the source, each demand letter spends one, 0 is short. */
  | 'spend'
  /** Top-k frequent: count, sweep the count buckets high to low, stop at k. */
  | 'buckets'
  /** First unique character: count, then scan the original for count 1. */
  | 'unique'
  /** Most popular cost books: count costs, pick the max-count cost, collect at that cost. */
  | 'mode'
  /** Custom sort string: count s, emit the order's letters by count, then the rest. */
  | 'custom';

type TallyPhase = 'tally' | 'cancel' | 'spend' | 'sweep' | 'pick' | 'scan' | 'done';

export interface TallyLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: TallyMode;
  /** The rail tallied in the first pass, item by item (letters, numbers or costs). */
  source: string[];
  /** cancel: the one string to cancel against; spend: every demand checked against the source. */
  demands: string[][];
  /** buckets: how many keys to collect from the top. */
  k: number;
  /** custom: the order string, distinct keys. */
  order: string[];
  /**
   * spend: which language this level's rails are named in. A ransom note holds
   * one demand and calls its rails magazine / note; a subset-words board checks
   * words against a text and calls them that even on a rung that holds one word.
   */
  railFraming?: 'note' | 'words';
  par: number;
}

export interface TallyState {
  phase: TallyPhase;
  /** One count per rack cell, in rack order. */
  counts: readonly number[];
  /** The counts as they stood when the first pass ended: what each demand is checked against. */
  stock: readonly number[];
  /** Cursor on the live rail. */
  at: number;
  /** spend: which demand is being spent. */
  demandAt: number;
  /** cancel / spend: one verdict per settled demand. */
  verdicts: readonly boolean[];
  /** buckets / mode / custom: what the second pass has put out. */
  emitted: readonly string[];
  /** mode: the rack cell picked as the most popular cost. */
  picked: number | null;
  /** unique: the rail index of the first unique item, -1 when none, null until settled. */
  answer: number | null;
  done: boolean;
}

export type TallyMove =
  | { kind: 'touch'; cell: number }
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'stop' };

type TallyMoveError =
  | 'done'
  | 'noCell'
  | 'wrongCell'
  | 'lengthMismatch'
  | 'lengthsMatch'
  | 'notTouching'
  | 'railDone'
  | 'cellEmpty'
  | 'cellHasStock'
  | 'railLeft'
  | 'notZero'
  | 'allZero'
  | 'kReached'
  | 'kNotReached'
  | 'notMax'
  | 'notFirstMax'
  | 'notPicked'
  | 'isPicked'
  | 'notUnique'
  | 'isUnique'
  | 'noStock'
  | 'hasStock'
  | 'noStop'
  | 'noVerdict';

export type TallyMoveResult =
  | {
      ok: true;
      state: TallyState;
      kind: TallyMove['kind'];
      /** The rail item this key handled, if it handled one. */
      item?: string;
      /** cancel / spend: the verdict this key settled. */
      verdict?: boolean;
    }
  | {
      ok: false;
      reason: TallyMoveError;
      /** The rack cell the rule points at (0-based). */
      expected?: number;
      /** The rail item under the cursor. */
      item?: string;
      /** The count the rule read. */
      value?: number;
    };

function uniqueInOrder(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/**
 * The rack: one cell per distinct key, in first-appearance order — the source
 * first, then any demand or order key the source never held, so every key the
 * second pass reads has a cell (holding 0) to read from.
 */
export function rackKeys(level: TallyLevel): string[] {
  return uniqueInOrder([...level.source, ...level.demands.flat(), ...level.order]);
}

export function cellOf(level: TallyLevel, item: string): number {
  return rackKeys(level).indexOf(item);
}

/**
 * buckets: the keys as a sweep from the top bucket down reads them — highest
 * count first, and inside one bucket in the order the map first met them.
 */
export function sweepOrder(level: TallyLevel, counts: readonly number[]): string[] {
  const keys = rackKeys(level);
  return keys
    .map((key, index) => ({ key, index, count: counts[index] ?? 0 }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .map((entry) => entry.key);
}

/** spend: which language this level's rails are named in, for boards and cards. */
export function spendFraming(level: TallyLevel): 'note' | 'words' {
  return level.railFraming ?? (level.demands.length > 1 ? 'words' : 'note');
}

/** custom: the order's keys first, then every source key the order never named, in rack order. */
export function customRail(level: TallyLevel): string[] {
  const named = new Set(level.order);
  return [...level.order, ...rackKeys(level).filter((key) => !named.has(key))];
}

/** The rail the cursor is walking in this phase. */
export function currentRail(level: TallyLevel, state: TallyState): readonly string[] {
  switch (state.phase) {
    case 'tally':
      return level.source;
    case 'cancel':
      return level.demands[0] ?? [];
    case 'spend':
      return level.demands[state.demandAt] ?? [];
    case 'sweep':
      return sweepOrder(level, state.counts);
    case 'scan':
      return level.mode === 'custom' ? customRail(level) : level.source;
    default:
      return [];
  }
}

export function createState(level: TallyLevel): TallyState {
  const counts = rackKeys(level).map(() => 0);
  return {
    phase: 'tally',
    counts,
    stock: counts,
    at: 0,
    demandAt: 0,
    verdicts: [],
    emitted: [],
    picked: null,
    answer: null,
    done: false,
  };
}

export function isComplete(state: TallyState): boolean {
  return state.done;
}

function finish(state: TallyState): TallyState {
  return { ...state, phase: 'done', done: true };
}

/** Where the first pass hands over, mode by mode. */
function enterSecondPass(level: TallyLevel, state: TallyState): TallyState {
  const handed = { ...state, stock: state.counts, at: 0 };
  switch (level.mode) {
    case 'cancel':
      return { ...handed, phase: 'cancel' };
    case 'spend':
      return level.demands.length === 0 ? finish(handed) : { ...handed, phase: 'spend' };
    case 'buckets':
      return { ...handed, phase: 'sweep' };
    case 'mode':
      return { ...handed, phase: 'pick' };
    case 'unique':
    case 'custom':
      return { ...handed, phase: 'scan' };
  }
}

/** spend: record one demand's verdict and restock the rack for the next. */
function settleDemand(level: TallyLevel, state: TallyState, verdict: boolean): TallyState {
  const verdicts = [...state.verdicts, verdict];
  const demandAt = state.demandAt + 1;
  const next = { ...state, verdicts, demandAt, at: 0, counts: state.stock };
  return demandAt >= level.demands.length ? finish(next) : next;
}

export function applyMove(level: TallyLevel, state: TallyState, move: TallyMove): TallyMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const keys = rackKeys(level);
  const rail = currentRail(level, state);
  const item = rail[state.at];

  if (move.kind === 'touch') {
    if (move.cell < 0 || move.cell >= keys.length) return { ok: false, reason: 'noCell' };

    if (state.phase === 'tally') {
      // Is anagram opens with the length check: strings of different lengths
      // are never anagrams, and counting them would be work for nothing.
      if (level.mode === 'cancel' && level.source.length !== (level.demands[0]?.length ?? 0)) {
        return { ok: false, reason: 'lengthMismatch' };
      }
      const counted = item!;
      const expected = cellOf(level, counted);
      if (move.cell !== expected)
        return { ok: false, reason: 'wrongCell', expected, item: counted };
      const counts = state.counts.map((count, index) => (index === expected ? count + 1 : count));
      const at = state.at + 1;
      const next = { ...state, counts, at };
      return {
        ok: true,
        kind: move.kind,
        item: counted,
        state: at >= level.source.length ? enterSecondPass(level, next) : next,
      };
    }

    if (state.phase === 'cancel') {
      if (item === undefined) return { ok: false, reason: 'railDone' };
      const expected = cellOf(level, item);
      if (move.cell !== expected) return { ok: false, reason: 'wrongCell', expected, item };
      const counts = state.counts.map((count, index) => (index === expected ? count - 1 : count));
      return { ok: true, kind: move.kind, item, state: { ...state, counts, at: state.at + 1 } };
    }

    if (state.phase === 'spend') {
      if (item === undefined) return { ok: false, reason: 'railDone' };
      const expected = cellOf(level, item);
      if (move.cell !== expected) return { ok: false, reason: 'wrongCell', expected, item };
      const value = state.counts[expected]!;
      if (value <= 0) return { ok: false, reason: 'cellEmpty', expected, item, value };
      const counts = state.counts.map((count, index) => (index === expected ? count - 1 : count));
      return { ok: true, kind: move.kind, item, state: { ...state, counts, at: state.at + 1 } };
    }

    if (state.phase === 'pick') {
      const max = Math.max(...state.counts);
      const value = state.counts[move.cell]!;
      if (value !== max) {
        return { ok: false, reason: 'notMax', expected: state.counts.indexOf(max), value };
      }
      // Two cells can hold the same top count, and both are honest modes — but
      // the level has one answer to grade against, so the rack breaks the tie
      // the way the map met the costs, exactly as the bucket sweep does.
      const first = state.counts.indexOf(max);
      if (move.cell !== first) {
        return { ok: false, reason: 'notFirstMax', expected: first, value };
      }
      return {
        ok: true,
        kind: move.kind,
        item: keys[move.cell]!,
        state: { ...state, picked: move.cell, phase: 'scan', at: 0 },
      };
    }

    return { ok: false, reason: 'notTouching' };
  }

  if (move.kind === 'stop') {
    if (state.phase !== 'sweep') return { ok: false, reason: 'noStop' };
    if (state.emitted.length < level.k && item !== undefined) {
      return { ok: false, reason: 'kNotReached', value: state.emitted.length };
    }
    return { ok: true, kind: move.kind, state: finish(state) };
  }

  // yes / no
  if (state.phase === 'tally') {
    if (level.mode !== 'cancel' || state.at > 0) return { ok: false, reason: 'noVerdict' };
    const mismatch = level.source.length !== (level.demands[0]?.length ?? 0);
    if (move.kind === 'yes') return { ok: false, reason: 'noVerdict' };
    if (!mismatch) return { ok: false, reason: 'lengthsMatch' };
    return {
      ok: true,
      kind: move.kind,
      verdict: false,
      state: finish({ ...state, verdicts: [false] }),
    };
  }

  if (state.phase === 'cancel') {
    if (item !== undefined) return { ok: false, reason: 'railLeft', item };
    const zero = state.counts.every((count) => count === 0);
    if (move.kind === 'yes') {
      if (!zero) {
        const off = state.counts.findIndex((count) => count !== 0);
        return { ok: false, reason: 'notZero', expected: off, value: state.counts[off]! };
      }
      return {
        ok: true,
        kind: move.kind,
        verdict: true,
        state: finish({ ...state, verdicts: [true] }),
      };
    }
    if (zero) return { ok: false, reason: 'allZero' };
    return {
      ok: true,
      kind: move.kind,
      verdict: false,
      state: finish({ ...state, verdicts: [false] }),
    };
  }

  if (state.phase === 'spend') {
    if (move.kind === 'yes') {
      if (item !== undefined) return { ok: false, reason: 'railLeft', item };
      return { ok: true, kind: move.kind, verdict: true, state: settleDemand(level, state, true) };
    }
    if (item === undefined) return { ok: false, reason: 'railDone' };
    const expected = cellOf(level, item);
    const value = state.counts[expected]!;
    if (value > 0) return { ok: false, reason: 'cellHasStock', expected, item, value };
    return { ok: true, kind: move.kind, verdict: false, state: settleDemand(level, state, false) };
  }

  if (state.phase === 'sweep') {
    if (move.kind === 'no') return { ok: false, reason: 'noVerdict' };
    if (state.emitted.length >= level.k || item === undefined) {
      return { ok: false, reason: 'kReached', value: state.emitted.length };
    }
    return {
      ok: true,
      kind: move.kind,
      item,
      state: { ...state, emitted: [...state.emitted, item], at: state.at + 1 },
    };
  }

  if (state.phase === 'pick') return { ok: false, reason: 'noVerdict' };

  // scan
  if (item === undefined) return { ok: false, reason: 'railDone' };
  const cell = cellOf(level, item);
  const value = state.counts[cell]!;
  const at = state.at + 1;
  const last = at >= rail.length;

  if (level.mode === 'unique') {
    if (move.kind === 'yes') {
      if (value !== 1) return { ok: false, reason: 'notUnique', item, value };
      return { ok: true, kind: move.kind, item, state: finish({ ...state, answer: state.at, at }) };
    }
    if (value === 1) return { ok: false, reason: 'isUnique', item, value };
    const next = { ...state, at };
    return {
      ok: true,
      kind: move.kind,
      item,
      state: last ? finish({ ...next, answer: -1 }) : next,
    };
  }

  if (level.mode === 'mode') {
    const hit = cell === state.picked;
    if (move.kind === 'yes' && !hit) return { ok: false, reason: 'notPicked', item, value };
    if (move.kind === 'no' && hit) return { ok: false, reason: 'isPicked', item, value };
    const emitted = hit ? [...state.emitted, `#${state.at + 1}`] : state.emitted;
    const next = { ...state, emitted, at };
    return { ok: true, kind: move.kind, item, state: last ? finish(next) : next };
  }

  // custom
  if (move.kind === 'yes') {
    if (value <= 0) return { ok: false, reason: 'noStock', item, value };
    const emitted = [...state.emitted, ...Array.from({ length: value }, () => item)];
    const counts = state.counts.map((count, index) => (index === cell ? 0 : count));
    const next = { ...state, emitted, counts, at };
    return { ok: true, kind: move.kind, item, state: last ? finish(next) : next };
  }
  if (value > 0) return { ok: false, reason: 'hasStock', item, value };
  const next = { ...state, at };
  return { ok: true, kind: move.kind, item, state: last ? finish(next) : next };
}

export interface CanonicalRun {
  actions: number;
  state: TallyState;
}

/** The one move the rules leave open from this position. */
export function canonicalMove(level: TallyLevel, state: TallyState): TallyMove {
  const rail = currentRail(level, state);
  const item = rail[state.at];
  switch (state.phase) {
    case 'tally':
      if (
        level.mode === 'cancel' &&
        state.at === 0 &&
        level.source.length !== (level.demands[0]?.length ?? 0)
      ) {
        return { kind: 'no' };
      }
      return { kind: 'touch', cell: cellOf(level, item!) };
    case 'cancel':
      if (item !== undefined) return { kind: 'touch', cell: cellOf(level, item) };
      return state.counts.every((count) => count === 0) ? { kind: 'yes' } : { kind: 'no' };
    case 'spend': {
      if (item === undefined) return { kind: 'yes' };
      const cell = cellOf(level, item);
      return state.counts[cell]! > 0 ? { kind: 'touch', cell } : { kind: 'no' };
    }
    case 'sweep':
      return state.emitted.length < level.k && item !== undefined
        ? { kind: 'yes' }
        : { kind: 'stop' };
    case 'pick':
      return { kind: 'touch', cell: state.counts.indexOf(Math.max(...state.counts)) };
    case 'scan': {
      const value = state.counts[cellOf(level, item!)]!;
      if (level.mode === 'unique') return value === 1 ? { kind: 'yes' } : { kind: 'no' };
      if (level.mode === 'mode') {
        return cellOf(level, item!) === state.picked ? { kind: 'yes' } : { kind: 'no' };
      }
      return value > 0 ? { kind: 'yes' } : { kind: 'no' };
    }
    default:
      throw new Error(`no canonical move in phase ${state.phase}`);
  }
}

/**
 * The textbook run: tally every item, then take whichever second-pass move the
 * rack leaves open. Throws when a level cannot be played through.
 */
export function simulateCanonical(level: TallyLevel): CanonicalRun {
  if (rackKeys(level).length > 9) throw new Error(`rack too wide on ${level.id}`);
  let state = createState(level);
  let actions = 0;
  const limit =
    level.source.length * 2 + level.demands.flat().length + level.order.length + level.k + 24;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`canonical tally run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical tally run did not finish ${level.id}`);
}

/** Brute-force answers the second pass must reproduce, for tests and level checks. */
export function expectedOutcome(
  level: TallyLevel,
): { verdicts: boolean[] } | { emitted: string[] } | { answer: number } {
  const counts = new Map<string, number>();
  for (const item of level.source) counts.set(item, (counts.get(item) ?? 0) + 1);
  const keys = rackKeys(level);
  switch (level.mode) {
    case 'cancel': {
      const t = level.demands[0] ?? [];
      if (t.length !== level.source.length) return { verdicts: [false] };
      const left = new Map(counts);
      for (const item of t) left.set(item, (left.get(item) ?? 0) - 1);
      return { verdicts: [[...left.values()].every((count) => count === 0)] };
    }
    case 'spend':
      return {
        verdicts: level.demands.map((demand) => {
          const need = new Map<string, number>();
          for (const item of demand) need.set(item, (need.get(item) ?? 0) + 1);
          return [...need].every(([key, count]) => (counts.get(key) ?? 0) >= count);
        }),
      };
    case 'buckets':
      return {
        emitted: sweepOrder(
          level,
          keys.map((key) => counts.get(key) ?? 0),
        ).slice(0, level.k),
      };
    case 'unique':
      return { answer: level.source.findIndex((item) => counts.get(item) === 1) };
    case 'mode': {
      const max = Math.max(...counts.values());
      const cost = keys.find((key) => counts.get(key) === max);
      return {
        emitted: level.source.flatMap((item, index) => (item === cost ? [`#${index + 1}`] : [])),
      };
    }
    case 'custom':
      return {
        emitted: customRail(level).flatMap((key) =>
          Array.from({ length: counts.get(key) ?? 0 }, () => key),
        ),
      };
  }
}

const chars = (text: string): string[] => [...text];

export const LEVELS: TallyLevel[] = [
  {
    id: 'ty-01',
    title: 'Spend the magazine',
    objective: 'Tally the magazine, then spend one counted letter per note letter.',
    lesson:
      'A ransom note is a spending problem: count what the magazine offers once, then let every note letter draw one from its cell. A cell that reads 0 when a letter asks for it is the whole verdict — the note cannot be built.',
    mode: 'spend',
    source: chars('abcab'),
    demands: [chars('cab')],
    k: 0,
    order: [],
    par: 9,
  },
  {
    id: 'ty-02',
    title: 'Cancel to zero',
    objective: 'Count s up, count t down, then read the rack: all zero means anagram.',
    lesson:
      'Two strings are anagrams when the same tally comes out of both. One rack does it: every s letter adds one, every t letter takes one, and a rack that reads all zero at the end proves the multisets match — no sorting needed.',
    mode: 'cancel',
    source: chars('listen'),
    demands: [chars('silent')],
    k: 0,
    order: [],
    par: 13,
  },
  {
    id: 'ty-03',
    title: 'Sweep the buckets',
    objective: 'Tally the numbers, then collect from the top count bucket down until k are out.',
    lesson:
      'Top-k by frequency does not sort the keys — it buckets them by count. A count can only run from 1 to n, so the buckets are an array, and sweeping it from the top hands over the k most frequent in linear time.',
    mode: 'buckets',
    source: ['4', '1', '4', '2', '1', '4', '7'],
    demands: [],
    k: 2,
    order: [],
    par: 10,
  },
  {
    id: 'ty-04',
    title: 'First of its kind',
    objective: 'Count the string, then walk the original until a letter whose cell reads 1.',
    lesson:
      'The first unique character needs two passes and no more: the count pass cannot know a letter is unique until the string ends, and the second pass walks the original order so "first" means first. The rack answers each step in O(1).',
    mode: 'unique',
    source: chars('abacabad'),
    demands: [],
    k: 0,
    order: [],
    par: 12,
  },
  {
    id: 'ty-05',
    title: 'Custom order',
    objective:
      'Count s, emit each order letter by its count, then everything the order never named.',
    lesson:
      'Custom sort string is counting sort with a hand-written key order: the rack holds how many of each letter s has, the order string says which cells to empty first, and whatever is left in the rack comes out after. No comparisons, just counts.',
    mode: 'custom',
    source: chars('abcdcba'),
    demands: [],
    k: 0,
    order: chars('cbx'),
    par: 12,
  },
];
