import { describe, expect, it } from 'vitest';
import { buildHalvesArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/halvesLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  isComplete,
  isSorted,
  leftHalf,
  rightHalf,
  rightTable,
  simulateCanonical,
  subsetSums,
  wantedFor,
  type HalvesDecision,
  type HalvesLevel,
  type HalvesMove,
  type HalvesState,
} from './halves';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** Left half [2, 3] → sums 5, 2, 3, 0. Right half [1, 4] → table 0, 1, 4, 5. */
const level: HalvesLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  items: [2, 3, 1, 4],
  target: 7,
  phases: 3,
  rightSums: [1, 0, 5, 4],
  par: 99,
};

function walk(start: HalvesState, moves: HalvesMove[], lv: HalvesLevel = level): HalvesState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const enumerateAll: HalvesMove[] = [
  { kind: 'take' },
  { kind: 'take' },
  { kind: 'skip' },
  { kind: 'skip' },
  { kind: 'take' },
  { kind: 'skip' },
];

describe('halves engine', () => {
  it('splits the valley down the middle and folds duplicate right sums away', () => {
    expect(leftHalf(level)).toEqual([2, 3]);
    expect(rightHalf(level)).toEqual([1, 4]);
    expect(subsetSums([2, 3])).toEqual([5, 2, 3, 0]);
    expect(rightTable(level)).toEqual([0, 1, 4, 5]);
    // A half holding the same reading twice answers the same question twice.
    expect(rightTable({ ...level, items: [2, 3, 3, 3] })).toEqual([0, 3, 6]);
  });

  it('walks every subset of the left half depth-first for 2^(k+1) - 2 keys', () => {
    const state = walk(createState(level), enumerateAll);
    expect(state.leftSums).toEqual([5, 2, 3, 0]);
    expect(enumerateAll).toHaveLength(2 ** (leftHalf(level).length + 1) - 2);
    expect(state.phase).toBe('sort');
  });

  it('refuses a take on a branch the walk already closed', () => {
    // After the first leaf the walk backtracks to the deepest branch it still
    // owes, so the only decision left under that prefix is the skip.
    const state = walk(createState(level), [{ kind: 'take' }, { kind: 'take' }]);
    expect(state.forced).toBe('skip');
    const refused = applyMove(level, state, { kind: 'take' });
    expect(refused).toEqual({ ok: false, reason: 'takeTried' });
    const after = applyMove(level, state, { kind: 'skip' });
    expect(after.ok).toBe(true);
  });

  it('refuses a skip on a branch the walk already closed, and never mutates on it', () => {
    // The mirror of the take refusal: a walk that went skip-first owes the take.
    const state = walk(createState(level), [{ kind: 'skip' }, { kind: 'skip' }]);
    expect(state.forced).toBe('take');
    const before = JSON.stringify(state);
    expect(applyMove(level, state, { kind: 'skip' })).toEqual({ ok: false, reason: 'skipTried' });
    expect(JSON.stringify(state)).toBe(before);
    expect(applyMove(level, state, { kind: 'take' }).ok).toBe(true);
  });

  it('cannot end the walk by skipping past branches it never took', () => {
    // The frontier used to be inferred from the trail's deepest `take`, which is
    // only the true frontier when the walk took first at every node. Pressing
    // `s` `s` logged the empty subset, found no take to backtrack to, and handed
    // the sort a level that had seen 1 of its 4 subsets — inside par, so it
    // scored three stars for enumerating a quarter of the half.
    let state = walk(createState(level), [{ kind: 'skip' }, { kind: 'skip' }]);
    expect(state.leftSums).toEqual([0]);
    expect(state.phase).toBe('enumerate');
    expect(state.done).toBe(false);
    // The one-phase cut of the same level is the version the short-circuit
    // finished outright; it may not finish here either.
    const onePhase: HalvesLevel = { ...level, phases: 1 };
    const twoSkips = walk(createState(onePhase), [{ kind: 'skip' }, { kind: 'skip' }], onePhase);
    expect(twoSkips.done).toBe(false);
    // Only the last of the four subsets is allowed to close the walk.
    state = walk(state, [{ kind: 'take' }]);
    expect(state.done).toBe(false);
    state = walk(state, [{ kind: 'take' }, { kind: 'take' }]);
    expect(state.done).toBe(false);
    state = walk(state, [{ kind: 'skip' }]);
    expect(state.leftSums).toEqual([0, 3, 5, 2]);
    expect(state.phase).toBe('sort');
  });

  it('logs every subset of the half whatever order the branches are walked in', () => {
    // Three readings a side, so the walk is deep enough to strand a subtree.
    const wide: HalvesLevel = {
      ...level,
      id: 'wide',
      items: [2, 3, 5, 1, 4, 6],
      phases: 1,
      rightSums: [0, 1, 4, 5, 6, 7, 10, 11],
    };
    const readings = leftHalf(wide);
    const every = [...subsetSums(readings)].sort((a, b) => a - b);
    for (let seed = 1; seed <= 32; seed += 1) {
      let bits = seed * 2654435761;
      let state = createState(wide);
      let keys = 0;
      while (!isComplete(state)) {
        bits = (bits * 1103515245 + 12345) & 0x7fffffff;
        const choice: HalvesDecision = state.forced ?? ((bits >> 16) % 2 === 0 ? 'take' : 'skip');
        state = walk(state, [{ kind: choice }], wide);
        keys += 1;
        expect(keys, `seed ${seed}`).toBeLessThan(64);
      }
      // Every walk of a full binary tree costs one key per non-root node, so the
      // order is free but the price — and the harvest — never is.
      expect(keys, `seed ${seed}`).toBe(2 ** (readings.length + 1) - 2);
      expect(state.leftSums, `seed ${seed}`).toHaveLength(2 ** readings.length);
      expect(
        [...state.leftSums].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual(every);
    }
  });

  it('stops sorting keys before the tables exist and search keys before the sort ends', () => {
    const fresh = createState(level);
    expect(applyMove(level, fresh, { kind: 'swap' })).toEqual({ ok: false, reason: 'notSorting' });
    expect(applyMove(level, fresh, { kind: 'dial' })).toEqual({ ok: false, reason: 'notMatching' });
    const sorting = walk(fresh, enumerateAll);
    expect(applyMove(level, sorting, { kind: 'take' })).toEqual({
      ok: false,
      reason: 'notEnumerating',
    });
    expect(applyMove(level, sorting, { kind: 'dial' })).toEqual({
      ok: false,
      reason: 'notMatching',
    });
  });

  it('swaps only a pair that is genuinely out of order', () => {
    const sorting = walk(createState(level), enumerateAll);
    expect(sorting.table).toEqual([1, 0, 5, 4]);
    const swapped = walk(sorting, [{ kind: 'swap' }]);
    expect(swapped.table).toEqual([0, 1, 5, 4]);
    const refused = applyMove(level, swapped, { kind: 'swap' });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe('pairInOrder');
  });

  it('ends the sort only on a pass that leaves the table ordered', () => {
    const sorting = walk(createState(level), enumerateAll);
    const passOne = walk(sorting, [
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'next' },
      { kind: 'swap' },
      { kind: 'next' },
    ]);
    expect(passOne.table).toEqual([0, 1, 4, 5]);
    expect(isSorted(passOne.table)).toBe(true);
    expect(passOne.phase).toBe('match');
    expect(passOne.queries).toEqual([5, 2, 3, 0]);
    expect(wantedFor(level, passOne)).toBe(2);
  });

  it('needs a dialled probe before a verdict, and only one dial per probe', () => {
    const matching = walk(createState(level), [
      ...enumerateAll,
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'next' },
      { kind: 'swap' },
      { kind: 'next' },
    ]);
    const early = applyMove(level, matching, { kind: 'lower' });
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe('noProbe');
    const dialled = walk(matching, [{ kind: 'dial' }]);
    expect(dialled.probe).toBe(2);
    expect(applyMove(level, dialled, { kind: 'dial' })).toEqual({
      ok: false,
      reason: 'alreadyDialled',
    });
  });

  it('names the half a wrong verdict threw away, and never mutates on the refusal', () => {
    const dialled = walk(createState(level), [
      ...enumerateAll,
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'next' },
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'dial' },
    ]);
    // Query 5 wants 2; the probe reads table[2] = 4, so the upper half is empty
    // of answers and only the lower half can hold one.
    const wrong = applyMove(level, dialled, { kind: 'upper' });
    expect(wrong).toEqual({ ok: false, reason: 'probeTooHigh', wanted: 2, value: 4 });
    const before = JSON.stringify(dialled);
    applyMove(level, dialled, { kind: 'upper' });
    applyMove(level, dialled, { kind: 'dial' });
    expect(JSON.stringify(dialled)).toBe(before);

    // Query 2 wants 5, which sits above the probe: now it is Enter that lies.
    const secondSearch = walk(dialled, [{ kind: 'lower' }, { kind: 'dial' }, { kind: 'upper' }]);
    expect(secondSearch.searchAt).toBe(1);
    expect(wantedFor(level, secondSearch)).toBe(5);
    const dialledAgain = walk(secondSearch, [{ kind: 'dial' }]);
    const tooLow = applyMove(level, dialledAgain, { kind: 'lower' });
    expect(tooLow).toEqual({ ok: false, reason: 'probeTooLow', wanted: 5, value: 4 });
  });

  it('refuses to throw away an exact hit and refuses any move once settled', () => {
    // Query 2 wants 5, and the second probe of that search lands right on it.
    const onTheHit = walk(createState(level), [
      ...enumerateAll,
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'next' },
      { kind: 'swap' },
      { kind: 'next' },
      { kind: 'dial' },
      { kind: 'lower' },
      { kind: 'dial' },
      { kind: 'upper' },
      { kind: 'dial' },
      { kind: 'upper' },
      { kind: 'dial' },
    ]);
    expect(wantedFor(level, onTheHit)).toBe(5);
    expect(applyMove(level, onTheHit, { kind: 'upper' })).toEqual({
      ok: false,
      reason: 'exactHit',
      wanted: 5,
      value: 5,
    });
    const settled = simulateCanonical(level).state;
    expect(applyMove(level, settled, { kind: 'dial' })).toEqual({ ok: false, reason: 'done' });
  });

  it('records a pair only where the sorted table really holds target minus the left sum', () => {
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.table).toEqual([0, 1, 4, 5]);
    expect(run.state.pairs).toEqual([
      { left: 2, right: 5 },
      { left: 3, right: 4 },
    ]);
    for (const pair of run.state.pairs) {
      expect(pair.left + pair.right).toBe(level.target);
      expect(run.state.table).toContain(pair.right);
    }
  });

  it('stops a shorter level at the phase it was authored to teach', () => {
    const oneHalf = simulateCanonical({ ...level, phases: 1 });
    expect(oneHalf.actions).toBe(6);
    expect(oneHalf.state.phase).toBe('done');
    expect(oneHalf.state.pairs).toEqual([]);
    const bothTables = simulateCanonical({ ...level, phases: 2 });
    expect(bothTables.state.table).toEqual([0, 1, 4, 5]);
    expect(bothTables.state.pairs).toEqual([]);
    expect(bothTables.actions).toBeGreaterThan(oneHalf.actions);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.actions).toBeGreaterThanOrEqual(3);
      expect(run.actions).toBeLessThanOrEqual(30);
      // The valley really is split in two, and the handed-over table really is
      // the far half's own sums — a level that lies about either is unplayable.
      expect(leftHalf(lv)).toHaveLength(rightHalf(lv).length);
      expect([...lv.rightSums].sort((a, b) => a - b)).toEqual(rightTable(lv));
      expect(run.state.leftSums).toEqual(subsetSums(leftHalf(lv)));
      // A sort phase with nothing to swap is a phase the level only claims to
      // have: the far team hands its table over genuinely out of order.
      if (lv.phases >= 2) {
        expect(isSorted(lv.rightSums), lv.id).toBe(false);
        expect(isSorted(run.state.table)).toBe(true);
      }
      if (lv.phases === 3) {
        expect(run.state.pairs.length).toBeGreaterThan(0);
        // The finish line compares subsets with subsets, so the split has to
        // actually win on that count for every level the game can run.
        expect(2 ** leftHalf(lv).length + 2 ** rightHalf(lv).length).toBeLessThan(
          2 ** lv.items.length,
        );
      }
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('mm-01')?.phases).toBe(1);
  });
});

function ladderSpec(
  pluginId: string,
  difficulty: ProblemArcadeSpec['difficulty'],
): ProblemArcadeSpec {
  const line = (part: string): string =>
    `${part} of a problem long enough to carry the lesson past its forty character floor.`;
  return {
    pluginId,
    title: `Problem ${pluginId}`,
    difficulty,
    pattern: 'meet in the middle',
    statement: line('The statement'),
    invariant: line('The invariant'),
    nextMove: line('The next move'),
    guardrail: line('The guardrail'),
    proof: line('The proof'),
  };
}

/**
 * The per-problem ladder is board data with promises of its own, so the boards
 * this generator can draw get swept here rather than only on the handful of
 * problems routed to this engine today.
 */
describe('halves arcade ladder', () => {
  const LADDERS = (['Easy', 'Medium', 'Hard'] as const).flatMap((difficulty) =>
    Array.from({ length: 80 }, (_unused, index) =>
      buildHalvesArcadeLevels(ladderSpec(`swept-problem-${index}`, difficulty)),
    ),
  );

  it('draws every rung inside the ladder the game plays', () => {
    for (const ladder of LADDERS) {
      expect(ladder).toHaveLength(5);
      for (const lv of ladder) {
        const run = simulateCanonical(lv);
        expect(run.actions, lv.id).toBe(lv.par);
        expect(lv.par, lv.id).toBeGreaterThanOrEqual(3);
        expect(lv.par, lv.id).toBeLessThanOrEqual(30);
        expect(leftHalf(lv), lv.id).toHaveLength(rightHalf(lv).length);
        expect(
          [...lv.rightSums].sort((a, b) => a - b),
          lv.id,
        ).toEqual(rightTable(lv));
        expect(run.state.leftSums, lv.id).toEqual(subsetSums(leftHalf(lv)));
      }
    }
  });

  it('hands over a table that really is out of order wherever a sort phase runs', () => {
    // Two nudges that picked the same slot used to cancel, handing the sort an
    // ordered table: `w` was then refused at every cursor position — and a
    // refusal costs an action — while the board still read "still jumbled".
    for (const ladder of LADDERS) {
      for (const lv of ladder) {
        if (lv.phases < 2) continue;
        expect(isSorted(lv.rightSums), `${lv.id} ${lv.rightSums.join(',')}`).toBe(false);
        // Out of order is exactly "the bubble pass has a legal swap in it".
        expect(
          lv.rightSums.some((value, index) => index > 0 && lv.rightSums[index - 1]! > value),
          lv.id,
        ).toBe(true);
      }
    }
  });

  it('names rung four for the pairs its own board lands, and aims for two', () => {
    let two = 0;
    for (const ladder of LADDERS) {
      const lv = ladder[3]!;
      const run = simulateCanonical(lv);
      const landed = run.state.pairs.length;
      expect(landed, lv.id).toBeGreaterThan(0);
      expect(lv.title, `${lv.id} landed ${landed}`).toBe(
        landed >= 3
          ? 'Pairs all down the line'
          : landed === 2
            ? 'Two pairs on the line'
            : 'One pair on the line',
      );
      // The target is not merely one that hits: it is the one that hits most,
      // so a board that can seat two pairs always does.
      const queries = [...new Set(subsetSums(leftHalf(lv)))];
      const table = rightTable(lv);
      const hits = (candidate: number): number =>
        queries.filter((query) => table.includes(candidate - query)).length;
      const reachable = queries.flatMap((query) => table.map((row) => query + row));
      expect(hits(lv.target), lv.id).toBe(Math.max(...reachable.map(hits)));
      expect(hits(lv.target), lv.id).toBe(landed);
      if (landed >= 2) two += 1;
    }
    // The far half's depth is drawn from the gaps between the left half's own
    // sums, so a second pair is always reachable — and the aim always finds it.
    expect(two).toBe(LADDERS.length);
  });

  it('keeps the finish line honest: two halves enumerate fewer subsets than one valley', () => {
    for (const ladder of LADDERS) {
      for (const lv of ladder) {
        if (lv.phases !== 3) continue;
        expect(2 ** leftHalf(lv).length + 2 ** rightHalf(lv).length, lv.id).toBeLessThan(
          2 ** lv.items.length,
        );
      }
    }
  });

  it('draws the same ladder twice from one spec', () => {
    const spec = ladderSpec('swept-problem-0', 'Medium');
    expect(buildHalvesArcadeLevels(spec)).toEqual(buildHalvesArcadeLevels(spec));
  });
});
