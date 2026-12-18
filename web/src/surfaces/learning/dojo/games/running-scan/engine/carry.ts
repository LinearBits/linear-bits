/**
 * Pure one-pass engine for the Carry Line dojo game.
 * A cursor walks the row left to right exactly once, carrying a register or
 * two, and at every cell the player presses the ONE update the algorithm makes
 * there. Three problems share the walk:
 * - stock:   minP = min(minP, p); best = max(best, p − minP)
 * - product: on a negative swap hi and lo; hi = max(v, hi·v);
 *            lo = min(v, lo·v); best = max(best, hi)
 * - reach:   while i ≤ reach: reach = max(reach, i + nums[i]);
 *            answer reach ≥ n − 1
 * Every key is legal only where the recipe would make that very update, so the
 * registers on the board are always the registers the textbook loop holds.
 */

export type CarryMode = 'stock' | 'product' | 'reach';

export interface CarryLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: CarryMode;
  /** Prices, values or jump lengths — read left to right, once. */
  nums: number[];
  par: number;
}

interface CarrySpan {
  lo: number;
  hi: number;
}

export interface CarryState {
  /** The cell the loop reads next; nums.length once a scan has run off the end. */
  i: number;
  /** stock: the cheapest price behind the cursor; null before day 0 — the recipe's +∞. */
  minP: number | null;
  /** stock: the day that set minP; -1 before day 0. */
  minDay: number;
  /** stock: best profit · product: best product. */
  best: number;
  /** stock: the buy and sell days of best; null while no trade has made a profit. */
  trade: { buy: number; sell: number } | null;
  /** product: the largest and smallest product of a run ending on the last cell read. */
  hi: number;
  lo: number;
  /** product: where the runs behind hi and lo start. */
  hiFrom: number;
  loFrom: number;
  /** product: the run that made best. */
  bestSpan: CarrySpan;
  /** product: hi and lo have traded places for the negative under the cursor. */
  swapped: boolean;
  /** reach: the farthest index any jump read so far lands on. */
  reach: number;
  /** reach: the answer once y or n has been pressed. */
  verdict: boolean | null;
  done: boolean;
}

export type CarryMoveKind =
  | 'low'
  | 'sell'
  | 'hold'
  | 'swap'
  | 'extend'
  | 'restart'
  | 'stretch'
  | 'walk'
  | 'yes'
  | 'no';

export type CarryMove = { kind: CarryMoveKind };

/** The moves each mode is played with; any other kind is not this level's loop. */
const MODE_MOVES: Record<CarryMode, readonly CarryMoveKind[]> = {
  stock: ['low', 'sell', 'hold'],
  product: ['swap', 'extend', 'restart'],
  reach: ['stretch', 'walk', 'yes', 'no'],
};

export type CarryMoveError =
  | 'done'
  | 'otherMode'
  // stock
  | 'notLower'
  | 'newLow'
  | 'noGain'
  | 'betterSell'
  // product
  | 'swapFirst'
  | 'notNegative'
  | 'alreadySwapped'
  | 'extendLoses'
  | 'restartLoses'
  // reach
  | 'pastReach'
  | 'scanOver'
  | 'noStretch'
  | 'lostReach'
  | 'notYet'
  | 'notStuck'
  | 'endReachable';

export type CarryMoveResult =
  | { ok: true; state: CarryState; kind: CarryMoveKind }
  | { ok: false; reason: CarryMoveError };

export function createState(level: CarryLevel): CarryState {
  const first = level.nums[0] ?? 0;
  const product = level.mode === 'product';
  return {
    // Index 0 seeds hi, lo and best, so the product loop starts reading at 1.
    i: product ? 1 : 0,
    minP: null,
    minDay: -1,
    best: product ? first : 0,
    trade: null,
    hi: product ? first : 0,
    lo: product ? first : 0,
    hiFrom: 0,
    loFrom: 0,
    bestSpan: { lo: 0, hi: 0 },
    swapped: false,
    reach: 0,
    verdict: null,
    done: product && level.nums.length <= 1,
  };
}

export function isComplete(state: CarryState): boolean {
  return state.done;
}

/** The last index of the row — what a jump-game reach has to cover. */
export function lastIndex(level: CarryLevel): number {
  return level.nums.length - 1;
}

/** stock: the one update this day makes — the min first, then the sell. */
function stockMove(level: CarryLevel, state: CarryState): 'low' | 'sell' | 'hold' {
  const p = level.nums[state.i]!;
  if (state.minP === null || p < state.minP) return 'low';
  return p - state.minP > state.best ? 'sell' : 'hold';
}

function applyStock(level: CarryLevel, state: CarryState, kind: CarryMoveKind): CarryMoveResult {
  const legal = stockMove(level, state);
  if (kind !== legal) {
    if (kind === 'low') return { ok: false, reason: 'notLower' };
    if (legal === 'low') return { ok: false, reason: 'newLow' };
    return { ok: false, reason: kind === 'sell' ? 'noGain' : 'betterSell' };
  }
  const day = state.i;
  const p = level.nums[day]!;
  const next: CarryState = { ...state, i: day + 1, done: day + 1 >= level.nums.length };
  if (kind === 'low') {
    next.minP = p;
    next.minDay = day;
  } else if (kind === 'sell') {
    next.best = p - state.minP!;
    next.trade = { buy: state.minDay, sell: day };
  }
  return { ok: true, kind, state: next };
}

/** a × b with -0 folded into 0 — a zero times a negative is still just 0 on the board. */
export function times(a: number, b: number): number {
  return a * b || 0;
}

function applyProduct(level: CarryLevel, state: CarryState, kind: CarryMoveKind): CarryMoveResult {
  const v = level.nums[state.i]!;
  if (kind === 'swap') {
    if (v >= 0) return { ok: false, reason: 'notNegative' };
    if (state.swapped) return { ok: false, reason: 'alreadySwapped' };
    // Multiplying by a negative flips the order: the smallest product times v
    // is now the biggest candidate, so hi and lo trade places — runs and all.
    return {
      ok: true,
      kind,
      state: {
        ...state,
        hi: state.lo,
        lo: state.hi,
        hiFrom: state.loFrom,
        loFrom: state.hiFrom,
        swapped: true,
      },
    };
  }
  if (v < 0 && !state.swapped) return { ok: false, reason: 'swapFirst' };
  const extended = times(state.hi, v);
  if (kind === 'extend' && extended < v) return { ok: false, reason: 'extendLoses' };
  if (kind === 'restart' && v < extended) return { ok: false, reason: 'restartLoses' };

  const at = state.i;
  const hi = kind === 'extend' ? extended : v;
  const hiFrom = kind === 'extend' ? state.hiFrom : at;
  // lo follows the same rule mirrored; on a tie the run keeps its start.
  const loExtended = times(state.lo, v);
  const lo = Math.min(v, loExtended);
  const loFrom = loExtended <= v ? state.loFrom : at;
  const improves = hi > state.best;
  return {
    ok: true,
    kind,
    state: {
      ...state,
      i: at + 1,
      hi,
      lo,
      hiFrom,
      loFrom,
      best: improves ? hi : state.best,
      bestSpan: improves ? { lo: hiFrom, hi: at } : state.bestSpan,
      swapped: false,
      done: at + 1 >= level.nums.length,
    },
  };
}

function applyReach(level: CarryLevel, state: CarryState, kind: CarryMoveKind): CarryMoveResult {
  const last = lastIndex(level);
  if (kind === 'yes') {
    if (state.reach < last) return { ok: false, reason: 'notYet' };
    return { ok: true, kind, state: { ...state, verdict: true, done: true } };
  }
  if (kind === 'no') {
    // Once i runs off the end, i > reach holds too — but reach covered the end.
    if (state.reach >= last) return { ok: false, reason: 'endReachable' };
    if (state.i <= state.reach) return { ok: false, reason: 'notStuck' };
    return { ok: true, kind, state: { ...state, verdict: false, done: true } };
  }
  if (state.i > last) return { ok: false, reason: 'scanOver' };
  if (state.i > state.reach) return { ok: false, reason: 'pastReach' };
  const lands = state.i + level.nums[state.i]!;
  if (kind === 'stretch' && lands <= state.reach) return { ok: false, reason: 'noStretch' };
  if (kind === 'walk' && lands > state.reach) return { ok: false, reason: 'lostReach' };
  return {
    ok: true,
    kind,
    state: { ...state, i: state.i + 1, reach: Math.max(state.reach, lands) },
  };
}

export function applyMove(level: CarryLevel, state: CarryState, move: CarryMove): CarryMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  if (!MODE_MOVES[level.mode].includes(move.kind)) return { ok: false, reason: 'otherMode' };
  if (level.mode === 'stock') return applyStock(level, state, move.kind);
  if (level.mode === 'product') return applyProduct(level, state, move.kind);
  return applyReach(level, state, move.kind);
}

/**
 * The textbook key at this cell. Product ties prefer extending; jump game
 * answers the moment reach covers the end (or the moment i falls past reach).
 */
export function canonicalMove(level: CarryLevel, state: CarryState): CarryMoveKind | null {
  if (state.done) return null;
  if (level.mode === 'stock') return stockMove(level, state);
  if (level.mode === 'product') {
    const v = level.nums[state.i]!;
    if (v < 0 && !state.swapped) return 'swap';
    return times(state.hi, v) >= v ? 'extend' : 'restart';
  }
  if (state.reach >= lastIndex(level)) return 'yes';
  if (state.i > state.reach) return 'no';
  return state.i + level.nums[state.i]! > state.reach ? 'stretch' : 'walk';
}

export interface CanonicalRun {
  actions: number;
  state: CarryState;
}

/** The textbook run: the canonical key at every cell. Its action count is par. */
export function simulateCanonical(level: CarryLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = 2 * level.nums.length + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const kind = canonicalMove(level, state)!;
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`canonical carry run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical carry run did not finish ${level.id}`);
}

/** Every buy day against every later sell day — the O(n²) answer. */
export function bruteMaxProfit(prices: readonly number[]): number {
  let best = 0;
  for (let buy = 0; buy < prices.length; buy += 1) {
    for (let sell = buy + 1; sell < prices.length; sell += 1) {
      best = Math.max(best, prices[sell]! - prices[buy]!);
    }
  }
  return best;
}

/** Every non-empty subarray multiplied out — the O(n²) answer. */
export function bruteMaxProduct(nums: readonly number[]): number {
  let best = Number.NEGATIVE_INFINITY;
  for (let from = 0; from < nums.length; from += 1) {
    let product = 1;
    for (let to = from; to < nums.length; to += 1) {
      product = times(product, nums[to]!);
      best = Math.max(best, product);
    }
  }
  return best;
}

/** Breadth-first over every jump from every reachable index. */
export function bruteCanReach(nums: readonly number[]): boolean {
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const at = queue.shift()!;
    if (at >= nums.length - 1) return true;
    for (let step = 1; step <= nums[at]!; step += 1) {
      const to = at + step;
      if (!seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return false;
}

/** What the problem asks for, computed the slow way and independently of the walk. */
export function referenceAnswer(level: CarryLevel): number | boolean {
  if (level.mode === 'stock') return bruteMaxProfit(level.nums);
  if (level.mode === 'product') return bruteMaxProduct(level.nums);
  return bruteCanReach(level.nums);
}

/** What the walk returned; null until the level is complete. */
export function answerOf(level: CarryLevel, state: CarryState): number | boolean | null {
  if (!state.done) return null;
  return level.mode === 'reach' ? state.verdict : state.best;
}

export const LEVELS: CarryLevel[] = [
  {
    id: 'cl-01',
    title: 'Buy low, sell high',
    objective:
      'Walk six prices once: b on a new low, s when today beats the best trade, h otherwise.',
    lesson:
      'Max profit is one pass with two registers: the cheapest price behind you and the best gain so far. Each day either lowers minP, raises best, or changes nothing — never both.',
    mode: 'stock',
    nums: [7, 4, 2, 5, 8, 6],
    par: 6,
  },
  {
    id: 'cl-02',
    title: 'A cheaper day later',
    objective:
      'A new low after the first trade only matters if a later sell beats the old best — carry both and see.',
    lesson:
      'Moving minP never erases best: the old trade stays on the books until a sell measured from the new low beats it. That is why the recipe keeps them as two separate registers.',
    mode: 'stock',
    nums: [5, 9, 6, 2, 4, 10, 7],
    par: 7,
  },
  {
    id: 'cl-03',
    title: 'Two negatives',
    objective:
      'Carry hi and lo through two negatives: swap on each one, then choose hi = hi × v or v alone.',
    lesson:
      'A negative turns the smallest product into the biggest, so the loop keeps lo as well as hi and swaps them before multiplying. The second negative is what turns the deep lo into the answer.',
    mode: 'product',
    nums: [2, -3, 1, -2, 2],
    par: 6,
  },
  {
    id: 'cl-04',
    title: 'Zeros inside reach',
    objective:
      'Scan while i ≤ reach: e stretches reach to i + nums[i], w walks on, y once reach covers the last index.',
    lesson:
      'A zero only traps you when reach stops on it. Here every zero sits inside a reach some earlier jump already paid for, so the scan walks straight over it.',
    mode: 'reach',
    nums: [2, 0, 2, 0, 1, 1],
    par: 6,
  },
  {
    id: 'cl-05',
    title: 'The zero trap',
    objective:
      'Every jump before the zero lands on or before it — find out where the scan has to stop and answer.',
    lesson:
      'When i walks past reach the loop is over: no index behind i can jump further, so the last index is out of reach and the answer is false.',
    mode: 'reach',
    nums: [3, 2, 1, 0, 4],
    par: 5,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
