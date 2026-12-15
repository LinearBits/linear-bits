/**
 * Pure segmentation-DP engine for the Cut Table dojo game.
 * One row dp[0..n] over a strip of items. At each cell the player grows a
 * bracket back over every cut j whose segment still fits the limit, reads the
 * candidate dp[j] (+) cost(j..i) each cut prices, and seals the cell with the
 * cut that wins — the recurrence dp[i] = best over legal cuts j of
 * dp[j] (+) cost(j..i), performed by hand, one cut at a time.
 *
 * Three modes cover the three problems that run this loop:
 *  - 'or'        word break: cost is dictionary membership, cells combine by OR,
 *                the bracket is bounded by the longest dictionary word.
 *  - 'min-max'   bookcase shelves: cost is the tallest book on the shelf, cells
 *                combine by min, the bracket is bounded by the shelf width.
 *  - 'min-slack' word wrap: cost is the squared slack left on the line — free on
 *                the last line, whose trailing space ends the paragraph — cells
 *                combine by min, the bracket is bounded by the line width.
 *
 * Direction is the recurrence's own: word wrap's recipe fills from the right
 * (dp[i] over cuts j > i, next[i] a forward pointer), so a 'suffix' level runs
 * the cursor from cell n−1 down to 0 with the bracket growing rightward.
 */

export type SeamMode = 'or' | 'min-max' | 'min-slack';

type SeamDirection = 'prefix' | 'suffix';

export interface SeamItem {
  /** A letter, a word, or a book's name. */
  label: string;
  /** Letters are 1 wide; words and books carry their own width. */
  width: number;
  /** Books only; 0 elsewhere. */
  height: number;
}

export interface SeamLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: SeamMode;
  direction: SeamDirection;
  /** Shelf width, line width, or the longest dictionary word. */
  limit: number;
  items: SeamItem[];
  /** The dictionary ('or' mode only; empty otherwise). */
  words: string[];
  par: number;
}

export interface SeamState {
  /** The cell being sealed. */
  cursor: number;
  /** The farthest cut the bracket has reached (nearest cut when it has just arrived). */
  frontier: number;
  /** dp[0..n]; in 'or' mode 1 is reachable and 0 is not. null is unsealed. */
  dp: readonly (number | null)[];
  /** The cut each sealed cell was sealed with; null for a base cell or a dead cell. */
  cuts: readonly (number | null)[];
  done: boolean;
}

export type SeamMove = { kind: 'grow' } | { kind: 'seal'; cut: number } | { kind: 'dead' };

type SeamMoveError =
  | 'done'
  | 'edge'
  | 'overflow'
  | 'notACut'
  | 'unpriced'
  | 'unexplored'
  | 'notBest'
  | 'notWitness'
  | 'noWitness'
  | 'witnessExists'
  | 'notOrMode';

export interface SeamCandidate {
  cut: number;
  /** What the segment measures against the limit (letters, width, or width plus gaps). */
  measure: number;
  /** cost(j..i): membership (1/0), tallest book, or squared slack. */
  cost: number;
  /** dp[cut] (+) cost, or null while dp[cut] is unsealed. */
  value: number | null;
  fits: boolean;
}

export type SeamMoveResult =
  | {
      ok: true;
      state: SeamState;
      kind: SeamMove['kind'];
      /** Grow: the cut the bracket just reached. */
      reached?: SeamCandidate;
      /** Seal/dead: the value the cell was sealed with. */
      sealed?: number;
      /** Seal/dead: the cell that was sealed. */
      cell?: number;
    }
  | {
      ok: false;
      reason: SeamMoveError;
      /** The cut the refused key pointed at, or the cut that is still owed. */
      cut?: number;
      /** Overflow: what the widened segment would measure. */
      measure?: number;
      /** The best priced cut, when the refused seal was not it. */
      best?: number;
      /** The value that best cut prices. */
      bestValue?: number;
      /** The value the refused cut prices. */
      value?: number;
    };

/** The cell whose value is given, not computed. */
export function baseCell(level: SeamLevel): number {
  return level.direction === 'prefix' ? 0 : level.items.length;
}

/** The cell whose seal ends the level. */
export function finalCell(level: SeamLevel): number {
  return level.direction === 'prefix' ? level.items.length : 0;
}

/** The cell the cursor visits first. */
function firstCell(level: SeamLevel): number {
  return level.direction === 'prefix' ? 1 : level.items.length - 1;
}

/** The cut adjacent to a cell — a one-item segment. */
function nearestCut(level: SeamLevel, cell: number): number {
  return level.direction === 'prefix' ? cell - 1 : cell + 1;
}

/** Item range [lo, hi) between a cell and a cut. */
export function segmentOf(level: SeamLevel, cell: number, cut: number): [number, number] {
  return level.direction === 'prefix' ? [cut, cell] : [cell, cut];
}

/** How a segment measures against the level's limit. */
export function segmentMeasure(level: SeamLevel, lo: number, hi: number): number {
  const items = level.items.slice(lo, hi);
  if (level.mode === 'or') return items.length;
  const width = items.reduce((sum, item) => sum + item.width, 0);
  return level.mode === 'min-slack' ? width + Math.max(0, items.length - 1) : width;
}

export function segmentFits(level: SeamLevel, lo: number, hi: number): boolean {
  return segmentMeasure(level, lo, hi) <= level.limit;
}

/**
 * cost(j..i) as the level's mode prices it. In 'min-slack' the terminal segment
 * — the line that ends at the last word — is free: its trailing space is the end
 * of the paragraph, not padding, exactly as word wrap's recurrence guards it
 * (`if j < n-1 { cost = rem*rem + dp[j+1] }`).
 */
export function segmentCost(level: SeamLevel, lo: number, hi: number): number {
  const items = level.items.slice(lo, hi);
  if (level.mode === 'or') {
    return level.words.includes(items.map((item) => item.label).join('')) ? 1 : 0;
  }
  if (level.mode === 'min-max') return Math.max(0, ...items.map((item) => item.height));
  if (hi === level.items.length) return 0;
  const slack = level.limit - segmentMeasure(level, lo, hi);
  return slack * slack;
}

/** The text of a segment — the word a cut proposes in 'or' mode. */
export function segmentText(level: SeamLevel, lo: number, hi: number): string {
  return level.items
    .slice(lo, hi)
    .map((item) => item.label)
    .join(level.mode === 'or' ? '' : ' ');
}

/** What a cut prices for the cursor's cell. */
export function candidateAt(level: SeamLevel, state: SeamState, cut: number): SeamCandidate {
  const [lo, hi] = segmentOf(level, state.cursor, cut);
  const measure = segmentMeasure(level, lo, hi);
  const cost = segmentCost(level, lo, hi);
  const prior = state.dp[cut] ?? null;
  let value: number | null = null;
  if (prior !== null)
    value = level.mode === 'or' ? (prior === 1 && cost === 1 ? 1 : 0) : prior + cost;
  return { cut, measure, cost, value, fits: measure <= level.limit };
}

/** Is this cut on the cursor's side at all (a segment of at least one item)? */
function isCutFor(level: SeamLevel, cell: number, cut: number): boolean {
  if (!Number.isInteger(cut) || cut < 0 || cut > level.items.length) return false;
  return level.direction === 'prefix' ? cut < cell : cut > cell;
}

/** Has the bracket reached this cut? */
function isExplored(level: SeamLevel, state: SeamState, cut: number): boolean {
  if (!isCutFor(level, state.cursor, cut)) return false;
  return level.direction === 'prefix' ? cut >= state.frontier : cut <= state.frontier;
}

/** Every cut the bracket has reached, nearest first. */
export function exploredCuts(level: SeamLevel, state: SeamState): SeamCandidate[] {
  const out: SeamCandidate[] = [];
  if (state.done) return out;
  const step = level.direction === 'prefix' ? -1 : 1;
  for (let cut = nearestCut(level, state.cursor); isExplored(level, state, cut); cut += step) {
    out.push(candidateAt(level, state, cut));
  }
  return out;
}

/** The cut one item past the frontier, or null at the strip's edge. */
export function nextCut(level: SeamLevel, state: SeamState): number | null {
  const cut = level.direction === 'prefix' ? state.frontier - 1 : state.frontier + 1;
  return cut < 0 || cut > level.items.length ? null : cut;
}

/** Whether one more grow is legal: a cut exists past the frontier and its segment fits. */
export function canGrow(level: SeamLevel, state: SeamState): boolean {
  const cut = nextCut(level, state);
  return cut !== null && candidateAt(level, state, cut).fits;
}

/** The winning priced cut: the first witness in 'or' mode, the nearest minimum otherwise. */
export function bestCut(level: SeamLevel, state: SeamState): SeamCandidate | null {
  const priced = exploredCuts(level, state).filter((candidate) => candidate.value !== null);
  if (level.mode === 'or') return priced.find((candidate) => candidate.value === 1) ?? null;
  let best: SeamCandidate | null = null;
  for (const candidate of priced) {
    if (best === null || candidate.value! < best.value!) best = candidate;
  }
  return best;
}

export function createState(level: SeamLevel): SeamState {
  const n = level.items.length;
  const dp: (number | null)[] = Array.from({ length: n + 1 }, () => null);
  dp[baseCell(level)] = level.mode === 'or' ? 1 : 0;
  const cursor = firstCell(level);
  return {
    cursor,
    frontier: nearestCut(level, cursor),
    dp,
    cuts: Array.from({ length: n + 1 }, () => null),
    done: n === 0,
  };
}

export function isComplete(state: SeamState): boolean {
  return state.done;
}

function sealCell(
  level: SeamLevel,
  state: SeamState,
  value: number,
  cut: number | null,
): SeamState {
  const dp = [...state.dp];
  const cuts = [...state.cuts];
  dp[state.cursor] = value;
  cuts[state.cursor] = cut;
  if (state.cursor === finalCell(level)) {
    return { ...state, dp, cuts, done: true };
  }
  const cursor = level.direction === 'prefix' ? state.cursor + 1 : state.cursor - 1;
  return { cursor, frontier: nearestCut(level, cursor), dp, cuts, done: false };
}

export function applyMove(level: SeamLevel, state: SeamState, move: SeamMove): SeamMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (move.kind === 'grow') {
    const cut = nextCut(level, state);
    if (cut === null) return { ok: false, reason: 'edge', cut: state.frontier };
    const candidate = candidateAt(level, state, cut);
    if (!candidate.fits) {
      return { ok: false, reason: 'overflow', cut, measure: candidate.measure };
    }
    return {
      ok: true,
      kind: 'grow',
      reached: candidate,
      state: { ...state, frontier: cut },
    };
  }

  if (move.kind === 'dead') {
    if (level.mode !== 'or') return { ok: false, reason: 'notOrMode' };
    const witness = bestCut(level, state);
    if (witness) return { ok: false, reason: 'witnessExists', cut: witness.cut, best: witness.cut };
    if (canGrow(level, state)) {
      return { ok: false, reason: 'unexplored', cut: nextCut(level, state)! };
    }
    return {
      ok: true,
      kind: 'dead',
      sealed: 0,
      cell: state.cursor,
      state: sealCell(level, state, 0, null),
    };
  }

  const { cut } = move;
  if (!isCutFor(level, state.cursor, cut)) return { ok: false, reason: 'notACut', cut };
  if (!isExplored(level, state, cut)) return { ok: false, reason: 'unpriced', cut };
  const candidate = candidateAt(level, state, cut);
  // A cut whose own cell is still unsealed prices nothing — it cannot seal this one.
  if (candidate.value === null) return { ok: false, reason: 'unpriced', cut };
  const value = candidate.value;

  if (level.mode === 'or') {
    if (value === 1) {
      return {
        ok: true,
        kind: 'seal',
        sealed: 1,
        cell: state.cursor,
        state: sealCell(level, state, 1, cut),
      };
    }
    const witness = bestCut(level, state);
    if (witness) return { ok: false, reason: 'notWitness', cut, best: witness.cut, value };
    return { ok: false, reason: 'noWitness', cut, value };
  }

  if (canGrow(level, state)) {
    return { ok: false, reason: 'unexplored', cut: nextCut(level, state)! };
  }
  const best = bestCut(level, state)!;
  if (value > best.value!) {
    return { ok: false, reason: 'notBest', cut, value, best: best.cut, bestValue: best.value! };
  }
  return {
    ok: true,
    kind: 'seal',
    sealed: value,
    cell: state.cursor,
    state: sealCell(level, state, value, cut),
  };
}

export interface SeamSegment {
  lo: number;
  hi: number;
  cost: number;
}

/**
 * The cuts the sealed table records, read back from the final cell: the shelves,
 * the lines, or the words of the answer. Null while the table is unsealed or
 * when the final cell is dead.
 */
export function traceCuts(level: SeamLevel, state: SeamState): SeamSegment[] | null {
  if (!state.done) return null;
  const final = finalCell(level);
  if (level.mode === 'or' && state.dp[final] !== 1) return null;
  const segments: SeamSegment[] = [];
  let cell = final;
  for (let guard = 0; guard <= level.items.length; guard += 1) {
    if (cell === baseCell(level)) break;
    const cut = state.cuts[cell];
    if (cut === null || cut === undefined) return null;
    const [lo, hi] = segmentOf(level, cell, cut);
    segments.push({ lo, hi, cost: segmentCost(level, lo, hi) });
    cell = cut;
  }
  return level.direction === 'prefix' ? segments.reverse() : segments;
}

/** The value the recurrence puts in the final cell, computed outright — what the seal must agree with. */
export function solveFinal(level: SeamLevel): number {
  const n = level.items.length;
  const dp: number[] = Array.from({ length: n + 1 }, () => (level.mode === 'or' ? 0 : Infinity));
  dp[baseCell(level)] = level.mode === 'or' ? 1 : 0;
  const cells =
    level.direction === 'prefix'
      ? Array.from({ length: n }, (_, k) => k + 1)
      : Array.from({ length: n }, (_, k) => n - 1 - k);
  for (const cell of cells) {
    const step = level.direction === 'prefix' ? -1 : 1;
    for (let cut = nearestCut(level, cell); cut >= 0 && cut <= n; cut += step) {
      const [lo, hi] = segmentOf(level, cell, cut);
      if (!segmentFits(level, lo, hi)) break;
      const cost = segmentCost(level, lo, hi);
      if (level.mode === 'or') {
        if (dp[cut] === 1 && cost === 1) dp[cell] = 1;
      } else {
        dp[cell] = Math.min(dp[cell]!, dp[cut]! + cost);
      }
    }
  }
  return dp[finalCell(level)]!;
}

export interface CanonicalRun {
  actions: number;
  state: SeamState;
}

/**
 * The textbook run: at every cell grow the bracket over every cut that fits,
 * then seal with the winner — except in 'or' mode, where the first witness
 * short-circuits the OR and the bracket stops growing there.
 */
export function simulateCanonical(level: SeamLevel): CanonicalRun {
  const n = level.items.length;
  if (n === 0) throw new Error(`canonical seam run has no items on ${level.id}`);
  for (const item of level.items) {
    if (segmentMeasure(level, 0, 1) > level.limit || item.width > level.limit) {
      throw new Error(`canonical seam run cannot fit an item on ${level.id}`);
    }
  }
  let state = createState(level);
  let actions = 0;
  const limit = n * (n + 2) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: SeamMove;
    if (level.mode === 'or') {
      const witness = bestCut(level, state);
      move = witness
        ? { kind: 'seal', cut: witness.cut }
        : canGrow(level, state)
          ? { kind: 'grow' }
          : { kind: 'dead' };
    } else if (canGrow(level, state)) {
      move = { kind: 'grow' };
    } else {
      move = { kind: 'seal', cut: bestCut(level, state)!.cut };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical seam run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical seam run did not finish ${level.id}`);
}

function letters(text: string): SeamItem[] {
  return [...text].map((label) => ({ label, width: 1, height: 0 }));
}

function books(pairs: readonly [number, number][]): SeamItem[] {
  return pairs.map(([width, height], index) => ({
    label: `book ${index + 1}`,
    width,
    height,
  }));
}

function words(list: readonly string[]): SeamItem[] {
  return list.map((label) => ({ label, width: label.length, height: 0 }));
}

export const LEVELS: SeamLevel[] = [
  {
    id: 'se-01',
    title: 'First shelf',
    objective:
      'Seal dp[1]…dp[5]: at each cell grow the shelf back over every book that fits, then seal with the cheapest cut.',
    lesson:
      'A shelf is a segment of consecutive books and costs its tallest book. dp[i] asks: over every cut j whose books j..i fit the width, which dp[j] + tallest is smallest? Grow the bracket until the next book overflows, then seal the minimum.',
    mode: 'min-max',
    direction: 'prefix',
    limit: 4,
    items: books([
      [1, 1],
      [2, 3],
      [2, 3],
      [1, 1],
      [1, 2],
    ]),
    words: [],
    par: 10,
  },
  {
    id: 'se-02',
    title: 'Line breaks',
    objective:
      'Seal dp[5] down to dp[0] from the right: each cell prices every line that starts at its word, paying slack squared — the last line is free.',
    lesson:
      'Word wrap fills from the right: dp[i] = min over j of slack² + dp[j], where j is the cut after the line that starts at word i. Every line but the last costs its slack squared — the last line’s trailing space ends the paragraph, so it costs 0. next[i] records the winning cut, so the answer reads forward from dp[0]. A line fits when its words plus the spaces between them stay within the width.',
    mode: 'min-slack',
    direction: 'suffix',
    limit: 8,
    items: words(['the', 'cut', 'is', 'in', 'a', 'row']),
    words: [],
    par: 13,
  },
  {
    id: 'se-03',
    title: 'Word break',
    objective:
      'Seal dp[1]…dp[6] as reachable or not: a cut is a witness when dp[j] is reachable and s[j:i] is a word.',
    lesson:
      'dp[i] is true if some cut j leaves dp[j] true and s[j:i] in the dictionary. OR short-circuits — seal the first witness you price — but ruling a cell out means growing to the longest word first. The bracket never needs to reach past that length.',
    mode: 'or',
    direction: 'prefix',
    limit: 3,
    items: letters('catand'),
    words: ['cat', 'and', 'tan', 'ca'],
    par: 15,
  },
  {
    id: 'se-04',
    title: 'Tall order',
    objective:
      'Seven books, width 5: seal every cell after every fitting cut is priced, and let a tall book pull its neighbours onto its shelf.',
    lesson:
      'The nearest cut is rarely the cheapest: a shelf that already pays for a tall book can absorb shorter neighbours for free. Only pricing every legal cut reveals that — a seal with a fitting cut still unpriced is a guess, not a recurrence.',
    mode: 'min-max',
    direction: 'prefix',
    limit: 5,
    items: books([
      [2, 2],
      [1, 4],
      [2, 1],
      [1, 1],
      [3, 3],
      [1, 2],
      [2, 2],
    ]),
    words: [],
    par: 16,
  },
  {
    id: 'se-05',
    title: 'Full justification',
    objective:
      'Eight words, width 9: fill dp[7] down to dp[0], recording the cut that wins so the lines read back from the front.',
    lesson:
      'Slack squared punishes one very ragged line more than two slightly ragged ones, so the cheapest wrap is rarely the greedy one — and because the last line is free, packing the front tightly is not automatically right. The cut table settles it: every cell keeps the best of every fitting line, and next[] turns the table back into text.',
    mode: 'min-slack',
    direction: 'suffix',
    limit: 9,
    items: words(['we', 'wrap', 'the', 'line', 'so', 'no', 'rag', 'is']),
    words: [],
    par: 17,
  },
];
