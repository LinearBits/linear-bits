import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  applyMove,
  canonicalMove,
  cellOf,
  createState,
  customRail,
  expectedOutcome,
  isComplete,
  rackKeys,
  simulateCanonical,
  sweepOrder,
  type TallyLevel,
  type TallyMove,
  type TallyState,
} from './tally';

const chars = (text: string): string[] => [...text];

function level(partial: Partial<TallyLevel> & Pick<TallyLevel, 'mode' | 'source'>): TallyLevel {
  return {
    id: 'ty-test',
    title: 'test',
    objective: 'test',
    lesson: 'test',
    demands: [],
    k: 0,
    order: [],
    par: 0,
    ...partial,
  };
}

function play(lvl: TallyLevel, moves: TallyMove[]): TallyState {
  let state = createState(lvl);
  for (const move of moves) {
    const result = applyMove(lvl, state, move);
    if (!result.ok) throw new Error(`refused ${JSON.stringify(move)}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

/** Run the canonical moves until the given phase is reached. */
function reach(lvl: TallyLevel, phase: TallyState['phase'], extra = 0): TallyState {
  let state = createState(lvl);
  while (state.phase !== phase) {
    const result = applyMove(lvl, state, canonicalMove(lvl, state));
    if (!result.ok) throw new Error(`blocked reaching ${phase}: ${result.reason}`);
    state = result.state;
  }
  for (let count = 0; count < extra; count += 1) {
    const result = applyMove(lvl, state, canonicalMove(lvl, state));
    if (!result.ok) throw new Error(`blocked stepping in ${phase}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refuse(lvl: TallyLevel, state: TallyState, move: TallyMove) {
  const result = applyMove(lvl, state, move);
  expect(result.ok).toBe(false);
  return result.ok ? null : result;
}

describe('tally engine — authored ladder', () => {
  it('completes every authored level under the canonical run at exactly par', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      expect(run.actions, authored.id).toBe(authored.par);
      expect(isComplete(run.state), authored.id).toBe(true);
      expect(rackKeys(authored).length, authored.id).toBeLessThanOrEqual(9);
    }
  });

  it('ends on the answer a brute-force count would give', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      const want = expectedOutcome(authored);
      if ('verdicts' in want) expect(run.state.verdicts, authored.id).toEqual(want.verdicts);
      if ('emitted' in want) expect(run.state.emitted, authored.id).toEqual(want.emitted);
      if ('answer' in want) expect(run.state.answer, authored.id).toBe(want.answer);
    }
  });

  it('never refuses the canonical move and refuses everything after done', () => {
    for (const authored of LEVELS) {
      const run = simulateCanonical(authored);
      expect(applyMove(authored, run.state, { kind: 'yes' })).toEqual({
        ok: false,
        reason: 'done',
      });
    }
  });
});

describe('tally engine — the first pass', () => {
  const ransom = level({ mode: 'spend', source: chars('abcab'), demands: [chars('cab')] });

  it('lays one cell per distinct key, source first, then keys only the demand holds', () => {
    expect(rackKeys(ransom)).toEqual(['a', 'b', 'c']);
    const short = level({ mode: 'spend', source: chars('aab'), demands: [chars('abz')] });
    expect(rackKeys(short)).toEqual(['a', 'b', 'z']);
    expect(createState(short).counts).toEqual([0, 0, 0]);
  });

  it('refuses the wrong cell and names the right one', () => {
    const state = createState(ransom);
    const result = refuse(ransom, state, { kind: 'touch', cell: 1 });
    expect(result?.reason).toBe('wrongCell');
    expect(result?.expected).toBe(0);
    expect(result?.item).toBe('a');
    expect(refuse(ransom, state, { kind: 'touch', cell: 9 })?.reason).toBe('noCell');
  });

  it('counts one per touch and hands over when the rail is empty', () => {
    const state = play(ransom, [
      { kind: 'touch', cell: 0 },
      { kind: 'touch', cell: 1 },
      { kind: 'touch', cell: 2 },
      { kind: 'touch', cell: 0 },
    ]);
    expect(state.phase).toBe('tally');
    expect(state.counts).toEqual([2, 1, 1]);
    const handed = play(ransom, [
      ...chars('abcab').map((item) => ({ kind: 'touch' as const, cell: cellOf(ransom, item) })),
    ]);
    expect(handed.phase).toBe('spend');
    expect(handed.stock).toEqual([2, 2, 1]);
    expect(handed.at).toBe(0);
  });

  it('has no verdict, stop or emit to offer while counting', () => {
    const state = createState(ransom);
    expect(refuse(ransom, state, { kind: 'yes' })?.reason).toBe('noVerdict');
    expect(refuse(ransom, state, { kind: 'no' })?.reason).toBe('noVerdict');
    expect(refuse(ransom, state, { kind: 'stop' })?.reason).toBe('noStop');
  });
});

describe('tally engine — spend (ransom note, subset words)', () => {
  const ransom = level({ mode: 'spend', source: chars('abcab'), demands: [chars('cab')] });

  it('spends one count per demand letter and settles yes when the demand is exhausted', () => {
    const start = reach(ransom, 'spend');
    const spent = play(
      ransom,
      chars('abcab').map((item) => ({ kind: 'touch' as const, cell: cellOf(ransom, item) })),
    );
    expect(spent).toEqual(start);
    const state = reach(ransom, 'spend', 3);
    expect(state.counts).toEqual([1, 1, 0]);
    expect(refuse(ransom, state, { kind: 'no' })?.reason).toBe('railDone');
    expect(refuse(ransom, state, { kind: 'touch', cell: 0 })?.reason).toBe('railDone');
    const settled = applyMove(ransom, state, { kind: 'yes' });
    expect(settled.ok && settled.verdict).toBe(true);
    expect(settled.ok && settled.state.done).toBe(true);
    expect(settled.ok && settled.state.verdicts).toEqual([true]);
  });

  it('refuses a yes while the demand still has letters', () => {
    const state = reach(ransom, 'spend', 1);
    expect(refuse(ransom, state, { kind: 'yes' })?.reason).toBe('railLeft');
  });

  it('refuses spending an empty cell and refuses calling short on a stocked one', () => {
    const short = level({ mode: 'spend', source: chars('aab'), demands: [chars('abb')] });
    const state = reach(short, 'spend', 2);
    expect(state.counts).toEqual([1, 0]);
    const result = refuse(short, state, { kind: 'touch', cell: 1 });
    expect(result?.reason).toBe('cellEmpty');
    expect(result?.item).toBe('b');
    const early = reach(short, 'spend');
    expect(refuse(short, early, { kind: 'no' })?.reason).toBe('cellHasStock');
    const called = applyMove(short, state, { kind: 'no' });
    expect(called.ok && called.verdict).toBe(false);
    expect(called.ok && called.state.verdicts).toEqual([false]);
    expect(simulateCanonical(short).actions).toBe(3 + 2 + 1);
  });

  it('checks every word against a fresh copy of the text tally', () => {
    const subset = level({
      mode: 'spend',
      source: chars('atach'),
      demands: [chars('cat'), chars('hat'), chars('tat')],
    });
    const afterFirst = reach(subset, 'spend', 4);
    expect(afterFirst.demandAt).toBe(1);
    expect(afterFirst.counts).toEqual(afterFirst.stock);
    expect(afterFirst.verdicts).toEqual([true]);
    const run = simulateCanonical(subset);
    expect(run.state.verdicts).toEqual([true, true, false]);
    expect(expectedOutcome(subset)).toEqual({ verdicts: [true, true, false] });
    // 5 tallies, cat 3+1, hat 3+1, tat 2 spent then short.
    expect(run.actions).toBe(5 + 4 + 4 + 3);
  });
});

describe('tally engine — cancel (is anagram)', () => {
  const anagram = level({ mode: 'cancel', source: chars('listen'), demands: [chars('silent')] });

  it('counts s up, t down, and settles yes only on an all-zero rack', () => {
    const state = reach(anagram, 'cancel', 6);
    expect(state.counts.every((count) => count === 0)).toBe(true);
    expect(refuse(anagram, state, { kind: 'no' })?.reason).toBe('allZero');
    expect(refuse(anagram, state, { kind: 'touch', cell: 0 })?.reason).toBe('railDone');
    const settled = applyMove(anagram, state, { kind: 'yes' });
    expect(settled.ok && settled.verdict).toBe(true);
  });

  it('waits for the whole of t before any verdict', () => {
    const state = reach(anagram, 'cancel', 2);
    expect(refuse(anagram, state, { kind: 'yes' })?.reason).toBe('railLeft');
    expect(refuse(anagram, state, { kind: 'no' })?.reason).toBe('railLeft');
  });

  it('lets counts go negative and refuses yes when any cell is off zero', () => {
    const off = level({ mode: 'cancel', source: chars('aab'), demands: [chars('abb')] });
    const state = reach(off, 'cancel', 3);
    expect(state.counts).toEqual([1, -1]);
    const result = refuse(off, state, { kind: 'yes' });
    expect(result?.reason).toBe('notZero');
    expect(result?.expected).toBe(0);
    const settled = applyMove(off, state, { kind: 'no' });
    expect(settled.ok && settled.verdict).toBe(false);
    expect(simulateCanonical(off).state.verdicts).toEqual([false]);
    expect(expectedOutcome(off)).toEqual({ verdicts: [false] });
  });

  it('opens with the length check: unequal lengths settle no before any count', () => {
    const uneven = level({ mode: 'cancel', source: chars('abc'), demands: [chars('abcd')] });
    const state = createState(uneven);
    expect(refuse(uneven, state, { kind: 'touch', cell: 0 })?.reason).toBe('lengthMismatch');
    expect(refuse(uneven, state, { kind: 'yes' })?.reason).toBe('noVerdict');
    const settled = applyMove(uneven, state, { kind: 'no' });
    expect(settled.ok && settled.state.done).toBe(true);
    expect(settled.ok && settled.state.verdicts).toEqual([false]);
    expect(simulateCanonical(uneven).actions).toBe(1);
    expect(refuse(anagram, createState(anagram), { kind: 'no' })?.reason).toBe('lengthsMatch');
  });
});

describe('tally engine — buckets (top-k frequent)', () => {
  const topk = level({ mode: 'buckets', source: ['4', '1', '4', '2', '1', '4', '7'], k: 2 });

  it('sweeps from the top count bucket down, ties in first-seen order', () => {
    const handed = reach(topk, 'sweep');
    expect(handed.counts).toEqual([3, 2, 1, 1]);
    expect(sweepOrder(topk, handed.counts)).toEqual(['4', '1', '2', '7']);
  });

  it('emits until k and then only a stop is legal', () => {
    const one = reach(topk, 'sweep', 1);
    expect(one.emitted).toEqual(['4']);
    expect(refuse(topk, one, { kind: 'stop' })?.reason).toBe('kNotReached');
    expect(refuse(topk, one, { kind: 'no' })?.reason).toBe('noVerdict');
    expect(refuse(topk, one, { kind: 'touch', cell: 0 })?.reason).toBe('notTouching');
    const two = reach(topk, 'sweep', 2);
    expect(two.emitted).toEqual(['4', '1']);
    expect(refuse(topk, two, { kind: 'yes' })?.reason).toBe('kReached');
    const stopped = applyMove(topk, two, { kind: 'stop' });
    expect(stopped.ok && stopped.state.done).toBe(true);
    expect(expectedOutcome(topk)).toEqual({ emitted: ['4', '1'] });
  });

  it('lets the sweep stop early when k asks for more keys than exist', () => {
    const wide = level({ mode: 'buckets', source: ['5', '5'], k: 3 });
    const run = simulateCanonical(wide);
    expect(run.state.emitted).toEqual(['5']);
    expect(run.actions).toBe(2 + 1 + 1);
  });
});

describe('tally engine — unique (first unique character)', () => {
  const unique = level({ mode: 'unique', source: chars('abacabad') });

  it('skips counted-more-than-once letters and settles on the first cell that reads 1', () => {
    const state = reach(unique, 'scan', 3);
    expect(state.at).toBe(3);
    expect(refuse(unique, state, { kind: 'no' })?.reason).toBe('isUnique');
    const early = reach(unique, 'scan');
    expect(refuse(unique, early, { kind: 'yes' })?.reason).toBe('notUnique');
    const found = applyMove(unique, state, { kind: 'yes' });
    expect(found.ok && found.state.answer).toBe(3);
    expect(found.ok && found.state.done).toBe(true);
    expect(expectedOutcome(unique)).toEqual({ answer: 3 });
  });

  it('settles on -1 when the whole original is walked without a unique letter', () => {
    const none = level({ mode: 'unique', source: chars('aabb') });
    const run = simulateCanonical(none);
    expect(run.state.answer).toBe(-1);
    expect(run.actions).toBe(4 + 4);
    expect(expectedOutcome(none)).toEqual({ answer: -1 });
  });
});

describe('tally engine — mode (most popular cost books)', () => {
  const books = level({ mode: 'mode', source: ['12', '8', '12', '5', '8', '12'] });

  it('only the max-count cell can be picked as the mode', () => {
    const state = reach(books, 'pick');
    const result = refuse(books, state, { kind: 'touch', cell: 1 });
    expect(result?.reason).toBe('notMax');
    expect(result?.expected).toBe(0);
    expect(refuse(books, state, { kind: 'yes' })?.reason).toBe('noVerdict');
    const picked = applyMove(books, state, { kind: 'touch', cell: 0 });
    expect(picked.ok && picked.state.picked).toBe(0);
    expect(picked.ok && picked.state.phase).toBe('scan');
  });

  it('breaks a tie for the top count by rack order, so the level has one answer', () => {
    const tied = level({ mode: 'mode', source: ['12', '8', '12', '8'] });
    const state = reach(tied, 'pick');
    const late = refuse(tied, state, { kind: 'touch', cell: 1 });
    expect(late?.reason).toBe('notFirstMax');
    expect(late?.expected).toBe(0);
    const run = simulateCanonical(tied);
    expect(run.state.emitted).toEqual((expectedOutcome(tied) as { emitted: string[] }).emitted);
  });

  it('collects every book at the picked cost, in original order', () => {
    const scan = reach(books, 'scan');
    expect(refuse(books, scan, { kind: 'no' })?.reason).toBe('isPicked');
    const skipped = reach(books, 'scan', 1);
    expect(refuse(books, skipped, { kind: 'yes' })?.reason).toBe('notPicked');
    const run = simulateCanonical(books);
    expect(run.state.emitted).toEqual(['#1', '#3', '#6']);
    expect(expectedOutcome(books)).toEqual({ emitted: ['#1', '#3', '#6'] });
    expect(run.actions).toBe(6 + 1 + 6);
  });
});

describe('tally engine — custom (custom sort string)', () => {
  const custom = level({ mode: 'custom', source: chars('abcdcba'), order: chars('cbx') });

  it('walks the order first, then the rack keys the order never named', () => {
    expect(customRail(custom)).toEqual(['c', 'b', 'x', 'a', 'd']);
  });

  it('emits a whole count at once, skips only a cell that reads 0', () => {
    const scan = reach(custom, 'scan');
    expect(refuse(custom, scan, { kind: 'no' })?.reason).toBe('hasStock');
    const first = applyMove(custom, scan, { kind: 'yes' });
    expect(first.ok && first.state.emitted).toEqual(['c', 'c']);
    expect(first.ok && first.state.counts[cellOf(custom, 'c')]).toBe(0);
    const atX = reach(custom, 'scan', 2);
    expect(refuse(custom, atX, { kind: 'yes' })?.reason).toBe('noStock');
    const run = simulateCanonical(custom);
    expect(run.state.emitted).toEqual(chars('ccbbaad'));
    expect(expectedOutcome(custom)).toEqual({ emitted: chars('ccbbaad') });
    expect(run.actions).toBe(7 + 5);
  });
});

describe('tally engine — guards', () => {
  it('throws on a rack wider than the nine keycaps', () => {
    const wide = level({ mode: 'unique', source: chars('abcdefghij') });
    expect(() => simulateCanonical(wide)).toThrow(/rack too wide/);
  });

  it('keeps the same canonical action count on repeated runs', () => {
    for (const authored of LEVELS) {
      expect(simulateCanonical(authored).actions).toBe(simulateCanonical(authored).actions);
    }
  });
});
