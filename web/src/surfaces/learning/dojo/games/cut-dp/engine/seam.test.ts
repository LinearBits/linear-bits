import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  applyMove,
  bestCut,
  canGrow,
  createState,
  exploredCuts,
  finalCell,
  isComplete,
  segmentCost,
  segmentMeasure,
  simulateCanonical,
  solveFinal,
  traceCuts,
  type SeamLevel,
  type SeamMove,
  type SeamState,
} from './seam';

function play(level: SeamLevel, moves: SeamMove[], from?: SeamState): SeamState {
  let state = from ?? createState(level);
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`refused ${JSON.stringify(move)}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refuse(level: SeamLevel, state: SeamState, move: SeamMove) {
  const result = applyMove(level, state, move);
  expect(result.ok).toBe(false);
  return result.ok ? null : result;
}

const shelf = LEVELS[0]!;
const lines = LEVELS[1]!;
const words = LEVELS[2]!;

describe('seam engine — authored ladder', () => {
  it.each(LEVELS)('$id completes under the canonical run at par', (level) => {
    const run = simulateCanonical(level);
    expect(run.actions).toBe(level.par);
    expect(isComplete(run.state)).toBe(true);
    // The table the player seals is the recurrence's own answer.
    expect(run.state.dp[finalCell(level)]).toBe(solveFinal(level));
    // Every cell is sealed; no cell is skipped.
    expect(run.state.dp.every((value) => value !== null)).toBe(true);
  });

  it('par is the count of legal cuts: one grow per extra cut plus one seal per cell', () => {
    // First shelf, width 4, books widths 1,2,2,1,1: legal cuts per cell are
    // dp[1]:1, dp[2]:2, dp[3]:2, dp[4]:2, dp[5]:3 → 10 actions.
    expect(shelf.par).toBe(1 + 2 + 2 + 2 + 3);
  });

  it('records a traceback that tiles the whole strip with fitting segments', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      const trace = traceCuts(level, run.state)!;
      expect(trace).not.toBeNull();
      expect(trace[0]!.lo).toBe(0);
      expect(trace[trace.length - 1]!.hi).toBe(level.items.length);
      trace.forEach((segment, index) => {
        if (index > 0) expect(segment.lo).toBe(trace[index - 1]!.hi);
        expect(segmentMeasure(level, segment.lo, segment.hi)).toBeLessThanOrEqual(level.limit);
      });
      if (level.mode !== 'or') {
        const total = trace.reduce((sum, segment) => sum + segment.cost, 0);
        expect(total).toBe(run.state.dp[finalCell(level)]);
      }
    }
  });
});

describe('seam engine — bookcase (min over tallest book)', () => {
  it('starts on dp[1] with the base sealed and the nearest cut priced', () => {
    const state = createState(shelf);
    expect(state.cursor).toBe(1);
    expect(state.frontier).toBe(0);
    expect(state.dp[0]).toBe(0);
    expect(exploredCuts(shelf, state)).toHaveLength(1);
    expect(canGrow(shelf, state)).toBe(false);
  });

  it('refuses a grow past the shelf width with the overflow measure', () => {
    // dp[1] sealed via cut 0; dp[2]: cut 1 fits (2), cut 0 fits (3); dp[3]: cut 2 (2), cut 1 (4), cut 0 (5 > 4).
    const state = play(shelf, [
      { kind: 'seal', cut: 0 },
      { kind: 'grow' },
      { kind: 'seal', cut: 0 },
      { kind: 'grow' },
    ]);
    expect(state.cursor).toBe(3);
    const result = refuse(shelf, state, { kind: 'grow' })!;
    expect(result.reason).toBe('overflow');
    expect(result.cut).toBe(0);
    expect(result.measure).toBe(5);
  });

  it('refuses a grow at the edge of the strip', () => {
    const result = refuse(shelf, createState(shelf), { kind: 'grow' })!;
    expect(result.reason).toBe('edge');
  });

  it('refuses a seal while a fitting cut is still unpriced', () => {
    const state = play(shelf, [{ kind: 'seal', cut: 0 }]);
    expect(state.cursor).toBe(2);
    const result = refuse(shelf, state, { kind: 'seal', cut: 1 })!;
    expect(result.reason).toBe('unexplored');
    expect(result.cut).toBe(0);
  });

  it('refuses a seal with a cut the bracket has not reached, and a digit that is no cut', () => {
    const state = play(shelf, [{ kind: 'seal', cut: 0 }]);
    expect(refuse(shelf, state, { kind: 'seal', cut: 0 })!.reason).toBe('unpriced');
    expect(refuse(shelf, state, { kind: 'seal', cut: 2 })!.reason).toBe('notACut');
    expect(refuse(shelf, state, { kind: 'seal', cut: 9 })!.reason).toBe('notACut');
  });

  it('refuses sealing a priced cut that loses to a cheaper one, naming the winner', () => {
    // dp[2]: cut 1 prices dp[1] + 3 = 4; cut 0 prices 0 + max(1,3) = 3.
    const state = play(shelf, [{ kind: 'seal', cut: 0 }, { kind: 'grow' }]);
    const result = refuse(shelf, state, { kind: 'seal', cut: 1 })!;
    expect(result.reason).toBe('notBest');
    expect(result.best).toBe(0);
    expect(result.bestValue).toBe(3);
    expect(result.value).toBe(4);
    const sealed = play(shelf, [{ kind: 'seal', cut: 0 }], state);
    expect(sealed.dp[2]).toBe(3);
    expect(sealed.cuts[2]).toBe(0);
  });

  it('accepts any cut that ties the minimum', () => {
    const level: SeamLevel = {
      ...shelf,
      id: 'tie',
      items: [
        { label: 'a', width: 1, height: 2 },
        { label: 'b', width: 1, height: 2 },
      ],
      limit: 2,
    };
    // dp[1] = 2. dp[2]: cut 1 → 2 + 2 = 4; cut 0 → max(2,2) = 2. Not a tie — use a real one:
    const tie: SeamLevel = {
      ...level,
      items: [
        { label: 'a', width: 1, height: 0 },
        { label: 'b', width: 1, height: 2 },
      ],
    };
    // dp[1] = 0. dp[2]: cut 1 → 0 + 2 = 2; cut 0 → max(0,2) = 2. Either seals.
    const state = play(tie, [{ kind: 'seal', cut: 0 }, { kind: 'grow' }]);
    expect(applyMove(tie, state, { kind: 'seal', cut: 1 }).ok).toBe(true);
    expect(applyMove(tie, state, { kind: 'seal', cut: 0 }).ok).toBe(true);
  });

  it('refuses x outside word break', () => {
    expect(refuse(shelf, createState(shelf), { kind: 'dead' })!.reason).toBe('notOrMode');
  });

  it('refuses every key once the final cell is sealed', () => {
    const { state } = simulateCanonical(shelf);
    expect(refuse(shelf, state, { kind: 'grow' })!.reason).toBe('done');
    expect(refuse(shelf, state, { kind: 'seal', cut: 0 })!.reason).toBe('done');
  });

  it('prices a shelf by its tallest book', () => {
    expect(segmentCost(shelf, 1, 3)).toBe(3);
    expect(segmentCost(shelf, 3, 5)).toBe(2);
    expect(segmentMeasure(shelf, 1, 3)).toBe(4);
  });
});

describe('seam engine — word break (OR over dictionary cuts)', () => {
  // catand / {cat, and, tan, ca}: dp = [1, 0, 1, 1, 0, 1, 1].
  const toCell4: SeamMove[] = [
    { kind: 'dead' },
    { kind: 'grow' },
    { kind: 'seal', cut: 0 },
    { kind: 'grow' },
    { kind: 'grow' },
    { kind: 'seal', cut: 0 },
  ];

  it('starts reachable at dp[0] and bounds the bracket by the longest word', () => {
    const state = createState(words);
    expect(state.dp[0]).toBe(1);
    expect(words.limit).toBe(3);
    const at4 = play(words, toCell4);
    expect(at4.cursor).toBe(4);
    expect(at4.dp.slice(0, 4)).toEqual([1, 0, 1, 1]);
    // dp[4]: cuts 3, 2, 1 fit (one to three letters); cut 0 would be four.
    const grown = play(words, [{ kind: 'grow' }, { kind: 'grow' }], at4);
    const result = refuse(words, grown, { kind: 'grow' })!;
    expect(result.reason).toBe('overflow');
    expect(result.cut).toBe(0);
    expect(result.measure).toBe(4);
  });

  it('a one-letter cell with no word is sealed dead at the edge', () => {
    const state = createState(words);
    expect(refuse(words, state, { kind: 'seal', cut: 0 })!.reason).toBe('noWitness');
    const sealed = play(words, [{ kind: 'dead' }]);
    expect(sealed.dp[1]).toBe(0);
    expect(sealed.cuts[1]).toBeNull();
  });

  it('lets the first witness short-circuit the OR before the bracket is exhausted', () => {
    // dp[3]: cut 2 ('t', dp[2] reachable, not a word) → no; cut 1 ('at') → no; cut 0 ('cat') → yes.
    const state = play(words, toCell4.slice(0, 3));
    expect(state.cursor).toBe(3);
    expect(refuse(words, state, { kind: 'seal', cut: 2 })!.reason).toBe('noWitness');
    const grown = play(words, [{ kind: 'grow' }, { kind: 'grow' }], state);
    expect(bestCut(words, grown)?.cut).toBe(0);
    const notWitness = refuse(words, grown, { kind: 'seal', cut: 1 })!;
    expect(notWitness.reason).toBe('notWitness');
    expect(notWitness.best).toBe(0);
    expect(refuse(words, grown, { kind: 'dead' })!.reason).toBe('witnessExists');
    const sealed = play(words, [{ kind: 'seal', cut: 0 }], grown);
    expect(sealed.dp[3]).toBe(1);
    expect(sealed.cuts[3]).toBe(0);
  });

  it('dp[2] is reachable through the two-letter word, found by growing once', () => {
    const state = play(words, [{ kind: 'dead' }]);
    expect(state.cursor).toBe(2);
    expect(bestCut(words, state)).toBeNull();
    const grown = play(words, [{ kind: 'grow' }], state);
    expect(bestCut(words, grown)?.cut).toBe(0);
  });

  it('refuses x while a fitting cut is still unpriced, and accepts it only when none is left', () => {
    const at4 = play(words, toCell4);
    expect(refuse(words, at4, { kind: 'dead' })!.reason).toBe('unexplored');
    const grown = play(words, [{ kind: 'grow' }, { kind: 'grow' }], at4);
    expect(bestCut(words, grown)).toBeNull();
    const sealed = play(words, [{ kind: 'dead' }], grown);
    expect(sealed.dp[4]).toBe(0);
    expect(sealed.cursor).toBe(5);
  });

  it('a cut whose dp[j] is dead prices false even when the segment is a word', () => {
    const level: SeamLevel = {
      ...words,
      id: 'dead-prior',
      items: [...'ba'].map((label) => ({ label, width: 1, height: 0 })),
      words: ['a'],
      limit: 2,
    };
    // dp[1] is dead ('b' is no word); dp[2] via cut 1 is 'a' — a word — but dp[1] is dead.
    const state = play(level, [{ kind: 'dead' }]);
    const cut = exploredCuts(level, state)[0]!;
    expect(cut.cut).toBe(1);
    expect(cut.cost).toBe(1);
    expect(cut.value).toBe(0);
    expect(refuse(level, state, { kind: 'seal', cut: 1 })!.reason).toBe('noWitness');
  });

  it('a strip no dictionary tiles ends dead with no traceback', () => {
    const dead: SeamLevel = {
      ...words,
      id: 'dead',
      items: [...'catx'].map((label) => ({ label, width: 1, height: 0 })),
    };
    const run = simulateCanonical(dead);
    expect(run.state.dp[4]).toBe(0);
    expect(solveFinal(dead)).toBe(0);
    expect(traceCuts(dead, run.state)).toBeNull();
  });
});

describe('seam engine — word wrap (suffix table, slack squared)', () => {
  it('runs the cursor from the right with the base at dp[n]', () => {
    const state = createState(lines);
    expect(state.dp[6]).toBe(0);
    expect(state.cursor).toBe(5);
    expect(state.frontier).toBe(6);
  });

  it('measures a line as its words plus the gaps between them', () => {
    // 'the cut' = 3 + 1 + 3 = 7 ≤ 8; 'the cut is' = 10.
    expect(segmentMeasure(lines, 0, 2)).toBe(7);
    expect(segmentMeasure(lines, 0, 3)).toBe(10);
    expect(segmentCost(lines, 0, 2)).toBe(1);
  });

  it('grows rightward and refuses the overflowing line', () => {
    // dp[5]: 'row' alone. dp[4]: 'a' (cut 5), 'a row' (cut 6, 5 wide).
    const state = play(lines, [{ kind: 'seal', cut: 6 }]);
    expect(state.cursor).toBe(4);
    const grown = play(lines, [{ kind: 'grow' }], state);
    expect(grown.frontier).toBe(6);
    expect(refuse(lines, grown, { kind: 'grow' })!.reason).toBe('edge');
    // dp[3]: 'in' (cut 4), 'in a' (cut 5), 'in a row' (cut 6, 8 wide — fits exactly).
    const at3 = play(lines, [{ kind: 'seal', cut: 6 }], grown);
    // 'a row' ends at the last word, so that line is free: dp[4] = 0 + dp[6].
    expect(at3.dp[4]).toBe(0);
    const full = play(lines, [{ kind: 'grow' }, { kind: 'grow' }], at3);
    expect(exploredCuts(lines, full).map((cut) => cut.cut)).toEqual([4, 5, 6]);
    expect(refuse(lines, full, { kind: 'seal', cut: 4 })!.reason).toBe('notBest');
  });

  it('reads the traceback forward from dp[0]', () => {
    const run = simulateCanonical(lines);
    const trace = traceCuts(lines, run.state)!;
    expect(trace[0]!.lo).toBe(0);
    expect(trace.map((segment) => [segment.lo, segment.hi])).toEqual([
      [0, 2],
      [2, 5],
      [5, 6],
    ]);
  });

  it('charges no slack on the last line, matching word wrap’s own recurrence', () => {
    const wrap = (list: readonly string[], limit: number): SeamLevel => ({
      ...lines,
      id: 'wrap-probe',
      limit,
      items: list.map((label) => ({ label, width: label.length, height: 0 })),
    });
    // The problem's own worked examples: dp[0] = 10 over three lines, and 0 over two.
    expect(solveFinal(wrap(['aaa', 'bb', 'cc', 'ddddd'], 6))).toBe(10);
    expect(solveFinal(wrap(['a', 'b', 'c', 'd'], 5))).toBe(0);
    // A terminal segment is free however ragged it is; the same words mid-paragraph are not.
    const level = wrap(['aaa', 'bb', 'cc', 'ddddd'], 6);
    expect(segmentCost(level, 3, 4)).toBe(0);
    expect(segmentCost(level, 0, 1)).toBe(9);
  });
});

describe('seam engine — canonical guard', () => {
  it('throws on a strip an item cannot fit', () => {
    const level: SeamLevel = { ...shelf, id: 'wide', items: [{ label: 'x', width: 9, height: 1 }] };
    expect(() => simulateCanonical(level)).toThrow();
  });
});
