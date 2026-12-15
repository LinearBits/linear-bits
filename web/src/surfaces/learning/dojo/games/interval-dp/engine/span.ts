/**
 * Pure interval-DP engine for the Span Hall dojo game.
 * An arch of width w can only be raised once every narrower arch beneath it
 * stands, so the table fills in order of increasing span — never row by row.
 * dp[l][r] reads only spans strictly shorter than itself, and that dependency
 * is the entire reason interval DP loops the way it does.
 */

/** `lps` = longest palindromic subsequence; `insert` = insertions to a palindrome. */
export type SpanMode = 'lps' | 'insert';

export interface SpanLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: SpanMode;
  /** The characters the triangle is indexed by — read off the axes, never typed. */
  text: string;
  par: number;
}

export interface SpanCell {
  l: number;
  r: number;
}

export interface SpanState {
  /** Upper triangle by [l][r]; null is a span no arch stands on yet. */
  dp: readonly (readonly (number | null)[])[];
  /** How many cells of span two or wider are already written. */
  at: number;
  done: boolean;
}

/**
 * The three reads a cell can take, which is the whole recurrence:
 * `match` keeps the pair and reaches into dp[l+1][r-1]; the other two name
 * WHICH span one character shorter this cell stands on — dropping the left end
 * is dp[l+1][r] (the cell one row below on the board), dropping the right end
 * is dp[l][r-1] (the cell one column to its left).
 */
export type SpanMove = { kind: 'match' } | { kind: 'dropLeftEnd' } | { kind: 'dropRightEnd' };

/**
 * `endsDiffer`/`endsMatch` are misread ends; `shorterSpanLoses` is the right
 * branch with the wrong shorter span named — the half of the recurrence the
 * player is actually here to choose.
 */
export type SpanRejection =
  | { ok: false; reason: 'done' }
  | { ok: false; reason: 'endsDiffer' | 'endsMatch'; left: string; right: string }
  | {
      ok: false;
      reason: 'shorterSpanLoses';
      picked: SpanCell;
      pickedValue: number;
      winner: SpanCell;
      winnerValue: number;
    };

export type SpanMoveResult =
  | {
      ok: true;
      state: SpanState;
      cell: SpanCell;
      value: number;
      matched: boolean;
      /** The shorter span the value came from, or null when the ends matched. */
      took: SpanCell | null;
      /** Both shorter spans held the same number, so either key was legal. */
      tied: boolean;
    }
  | SpanRejection;

/**
 * Every cell of span two or wider, in the only order that is ever legal: all of
 * span two first, then span three, and so on, left to right inside each span.
 */
export function walkOrder(length: number): SpanCell[] {
  const cells: SpanCell[] = [];
  for (let span = 2; span <= length; span += 1) {
    for (let l = 0; l + span - 1 < length; l += 1) cells.push({ l, r: l + span - 1 });
  }
  return cells;
}

export function spanOf(cell: SpanCell): number {
  return cell.r - cell.l + 1;
}

/** How many arches this hall asks for — the count that par is made of. */
export function cellCount(level: SpanLevel): number {
  return walkOrder(level.text.length).length;
}

export function createState(level: SpanLevel): SpanState {
  const size = level.text.length;
  // Span one is the base case, pre-filled and shown: a single character is a
  // one-long palindrome, and needs nothing inserted to become one.
  const base = level.mode === 'lps' ? 1 : 0;
  const dp = Array.from({ length: size }, (_, l) =>
    Array.from({ length: size }, (_, r) => (l === r ? base : null)),
  );
  return { dp, at: 0, done: walkOrder(size).length === 0 };
}

export function currentCell(level: SpanLevel, state: SpanState): SpanCell | null {
  return walkOrder(level.text.length)[state.at] ?? null;
}

export function isComplete(state: SpanState): boolean {
  return state.done;
}

/** The value in a written cell, or null while its arch is still down. */
export function cellValue(state: SpanState, l: number, r: number): number | null {
  return state.dp[l]?.[r] ?? null;
}

/** The answer, once the full-width span at (0, n-1) has been raised. */
export function answer(level: SpanLevel, state: SpanState): number | null {
  return cellValue(state, 0, level.text.length - 1);
}

export interface SpanBranches {
  /** dp[l+1][r] — the left end dropped; one row BELOW the cursor on the board. */
  dropLeftEnd: SpanCell;
  /** dp[l][r-1] — the right end dropped; one column LEFT of the cursor. */
  dropRightEnd: SpanCell;
  /** dp[l+1][r-1] — the span tucked inside, or null for a span of two. */
  inner: SpanCell | null;
}

/** The three shorter spans a cell can read, laid out the way the board draws them. */
export function branchesOf(cell: SpanCell): SpanBranches {
  return {
    dropLeftEnd: { l: cell.l + 1, r: cell.r },
    dropRightEnd: { l: cell.l, r: cell.r - 1 },
    inner: cell.l + 1 <= cell.r - 1 ? { l: cell.l + 1, r: cell.r - 1 } : null,
  };
}

/**
 * The strictly shorter spans the current cell stands on: the two spans one
 * character shorter, plus the span two characters shorter tucked inside them.
 * All of them are already written by the time the walk arrives — which is the
 * whole reason the table fills by span. The board marks these rather than only
 * the branch that wins, so the shape of the dependency stays visible without
 * announcing which key is right.
 */
export function dependsOn(level: SpanLevel, state: SpanState): SpanCell[] {
  const cell = currentCell(level, state);
  if (!cell) return [];
  const { dropLeftEnd, dropRightEnd, inner } = branchesOf(cell);
  const cells: SpanCell[] = [dropLeftEnd, dropRightEnd];
  if (inner) cells.push(inner);
  return cells;
}

/** An empty range holds no subsequence and costs no insertion. */
function inside(state: SpanState, l: number, r: number): number {
  if (l > r) return 0;
  return state.dp[l]![r]!;
}

export function applyMove(level: SpanLevel, state: SpanState, move: SpanMove): SpanMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const cell = currentCell(level, state);
  if (!cell) return { ok: false, reason: 'done' };
  const left = level.text[cell.l]!;
  const right = level.text[cell.r]!;
  const matched = left === right;

  // A wrong key never writes: it is a misread of this cell, not a state change.
  if (move.kind === 'match' && !matched) return { ok: false, reason: 'endsDiffer', left, right };
  if (move.kind !== 'match' && matched) return { ok: false, reason: 'endsMatch', left, right };

  const branches = branchesOf(cell);
  const shorterLeft = state.dp[branches.dropLeftEnd.l]![branches.dropLeftEnd.r]!;
  const shorterRight = state.dp[branches.dropRightEnd.l]![branches.dropRightEnd.r]!;

  let value: number;
  let took: SpanCell | null = null;
  let tied = false;

  if (matched) {
    const innerValue = inside(state, cell.l + 1, cell.r - 1);
    value = level.mode === 'lps' ? innerValue + 2 : innerValue;
  } else {
    // Which shorter span carries is the player's call, and it is the half of
    // the recurrence worth drilling: `lps` keeps the longer of the two,
    // `insert` pays one insertion on top of the cheaper one. When the two hold
    // the same number neither key is a misread, so both are accepted.
    const droppingLeft = move.kind === 'dropLeftEnd';
    const picked = droppingLeft ? shorterLeft : shorterRight;
    const other = droppingLeft ? shorterRight : shorterLeft;
    tied = shorterLeft === shorterRight;
    const wins = tied || (level.mode === 'lps' ? picked > other : picked < other);
    if (!wins) {
      return {
        ok: false,
        reason: 'shorterSpanLoses',
        picked: droppingLeft ? branches.dropLeftEnd : branches.dropRightEnd,
        pickedValue: picked,
        winner: droppingLeft ? branches.dropRightEnd : branches.dropLeftEnd,
        winnerValue: other,
      };
    }
    took = droppingLeft ? branches.dropLeftEnd : branches.dropRightEnd;
    value = level.mode === 'lps' ? picked : picked + 1;
  }

  const dp = state.dp.map((row, l) =>
    l === cell.l ? row.map((held, r) => (r === cell.r ? value : held)) : row,
  );
  const at = state.at + 1;
  return {
    ok: true,
    cell,
    value,
    matched,
    took,
    tied,
    state: { dp, at, done: at >= walkOrder(level.text.length).length },
  };
}

export interface CanonicalRun {
  actions: number;
  state: SpanState;
}

/**
 * The textbook run: one key per cell, in span order, reading the ends off the
 * text and — where they differ — the two shorter spans off the table. Its
 * action count is what par means for this game.
 */
export function simulateCanonical(level: SpanLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  for (const cell of walkOrder(level.text.length)) {
    const matched = level.text[cell.l] === level.text[cell.r];
    const move: SpanMove = matched ? { kind: 'match' } : { kind: 'dropLeftEnd' };
    let result = applyMove(level, state, move);
    // Which shorter span wins is the engine's ruling, so the walk asks rather
    // than re-deriving the max/min here: try the span below, and take the one
    // to the left when that is refused. A refusal writes nothing and costs the
    // run no action, so par stays exactly one key per cell.
    if (!result.ok && !matched) result = applyMove(level, state, { kind: 'dropRightEnd' });
    if (!result.ok) throw new Error(`canonical span walk blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  if (!isComplete(state)) throw new Error(`canonical span walk did not finish ${level.id}`);
  return { actions, state };
}

/** What the widest arch will be holding, in words, for headers and copy. */
export function modeGoal(mode: SpanMode): string {
  return mode === 'lps' ? 'longest palindromic subsequence' : 'insertions to a palindrome';
}

export const LEVELS: SpanLevel[] = [
  {
    id: 'iv-01',
    title: 'The first arches',
    objective: 'Raise all six arches over “baab” — span two, then three, then the whole width.',
    lesson:
      'Interval DP fills dp[l][r] in order of increasing span, because a span can only be answered once every shorter span inside it is answered. Matching ends collapse the problem two characters at a time: keep the pair, and add two to whatever the span strictly inside them already holds.',
    mode: 'lps',
    text: 'baab',
    par: 6,
  },
  {
    id: 'iv-02',
    title: 'Ends that disagree',
    objective: 'Fill ten arches over “abacc”, where most spans have ends that do not match.',
    lesson:
      'When the two ends of a span disagree, one of them cannot be in the answer — so the span keeps the longer of the two spans one character shorter, and never both at once. Naming which of those two cells carries, the one below the cursor or the one to its left, is the max: both were written before the walk arrived.',
    mode: 'lps',
    // Four of its eight mismatched spans have a strict winner, so the max is a
    // real choice here and not a pair of cells that happen to tie.
    text: 'abacc',
    par: 10,
  },
  {
    id: 'iv-03',
    title: 'Count what is missing',
    objective: 'Raise six arches over “aabb” — this hall counts insertions, not characters.',
    lesson:
      'Minimum insertions to a palindrome is the same triangle read in a different key. Equal ends cost nothing at all, so the value passes straight through from the span inside; the base case starts at zero because a single character is already a palindrome.',
    mode: 'insert',
    text: 'aabb',
    par: 6,
  },
  {
    id: 'iv-04',
    title: 'The cheaper neighbour',
    objective: 'Fill fifteen arches over “adbcba” and read the insertion cost off the widest one.',
    lesson:
      'Unequal ends force exactly one insertion — mirror one end past the other — on top of the cheaper of the two spans one character shorter. Min replaces max, the walk does not change, and the table still climbs span by span.',
    mode: 'insert',
    text: 'adbcba',
    par: 15,
  },
  {
    id: 'iv-05',
    title: 'The whole hall',
    objective: 'Raise the full triangle over “cabbadc” — twenty-one arches, six spans deep.',
    lesson:
      'This is the whole method in one hall: every cell reads only spans strictly shorter than itself, so the loop is over span first and start index second. Row-major order would ask for the widest arch long before the arches holding it up exist.',
    mode: 'lps',
    text: 'cabbadc',
    par: 21,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
