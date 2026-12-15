import { describe, expect, it } from 'vitest';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { buildThresholdArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/thresholdLevels';
import {
  LEVELS,
  LEVEL_IDS,
  answerOf,
  applyMove,
  checkSummary,
  createState,
  dialMid,
  isComplete,
  piecesAt,
  probeAt,
  shipDays,
  simulateCanonical,
  survivingHalf,
  windowWidth,
  type ThresholdLevel,
  type ThresholdState,
} from './threshold';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const capacity: ThresholdLevel = {
  id: 'test-capacity',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'capacity',
  values: [3, 2, 4, 5, 1],
  budget: 3,
  lo: 5,
  hi: 8,
  par: 99,
};

const pieces: ThresholdLevel = {
  id: 'test-pieces',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'pieces',
  values: [9, 7, 12],
  budget: 6,
  lo: 1,
  hi: 8,
  par: 99,
};

const snapshot = (state: ThresholdState): string => JSON.stringify(state);

describe('threshold engine', () => {
  it('opens with the whole dial live and nothing checked', () => {
    const state = createState(capacity);
    expect([state.lo, state.hi]).toEqual([5, 8]);
    expect(windowWidth(state)).toBe(4);
    expect(state.probe).toBeNull();
    expect(state.history).toHaveLength(0);
    expect(isComplete(state)).toBe(false);
  });

  it('rounds the dial toward the half that would keep the value', () => {
    // Capacity keeps an accepted value below it, pieces keeps one above it.
    expect(dialMid('capacity', 5, 8)).toBe(6);
    expect(dialMid('pieces', 5, 8)).toBe(7);
  });

  it('runs the feasibility check and reports what it produced', () => {
    const dialled = applyMove(capacity, createState(capacity), { kind: 'dial' });
    expect(dialled.ok).toBe(true);
    if (!dialled.ok) return;
    expect(dialled.probe).toEqual({ mid: 6, produced: 3, feasible: true });
    expect(checkSummary(capacity, dialled.probe)).toBe('3 days ≤ 3 allowed');
    expect(shipDays(capacity.values, 5)).toBe(4);
    expect(piecesAt(pieces.values, 5)).toBe(4);
  });

  it('refuses a verdict before anything has been dialled, and changes nothing', () => {
    const state = createState(capacity);
    const before = snapshot(state);
    expect(applyMove(capacity, state, { kind: 'keep', half: 'lower' })).toEqual({
      ok: false,
      reason: 'noProbe',
    });
    expect(snapshot(state)).toBe(before);
  });

  it('refuses a second dial while a verdict is still waiting', () => {
    const dialled = applyMove(capacity, createState(capacity), { kind: 'dial' });
    if (!dialled.ok) throw new Error('dial failed');
    const before = snapshot(dialled.state);
    const again = applyMove(capacity, dialled.state, { kind: 'dial' });
    expect(again).toEqual({ ok: false, reason: 'alreadyDialled', probe: dialled.probe });
    expect(snapshot(dialled.state)).toBe(before);
  });

  it('refuses the half that cannot hold the answer, and changes nothing', () => {
    const dialled = applyMove(capacity, createState(capacity), { kind: 'dial' });
    if (!dialled.ok) throw new Error('dial failed');
    const before = snapshot(dialled.state);
    // 6 ships inside the budget, so nothing above 6 can be the smallest that does.
    const wrong = applyMove(capacity, dialled.state, { kind: 'keep', half: 'upper' });
    expect(wrong).toEqual({ ok: false, reason: 'wrongHalf', probe: dialled.probe });
    expect(snapshot(dialled.state)).toBe(before);
  });

  it('mirrors the surviving half for the other direction', () => {
    expect(survivingHalf('capacity', true)).toBe('lower');
    expect(survivingHalf('capacity', false)).toBe('upper');
    expect(survivingHalf('pieces', true)).toBe('upper');
    expect(survivingHalf('pieces', false)).toBe('lower');
  });

  it('walks a level by hand from the full window to a settled answer', () => {
    let state = createState(capacity);
    // Probe 1: dial 6, ships in 3 days — the lower half survives.
    const first = applyMove(capacity, state, { kind: 'dial' });
    if (!first.ok) throw new Error('dial failed');
    state = first.state;
    const keptLower = applyMove(capacity, state, { kind: 'keep', half: 'lower' });
    if (!keptLower.ok) throw new Error('keep failed');
    expect(keptLower.settled).toBe(false);
    state = keptLower.state;
    expect([state.lo, state.hi]).toEqual([5, 6]);
    expect(state.probe).toBeNull();

    // Probe 2: dial 5, needs 4 days — the upper half survives, and it is one wide.
    const second = applyMove(capacity, state, { kind: 'dial' });
    if (!second.ok) throw new Error('dial failed');
    expect(second.probe).toEqual({ mid: 5, produced: 4, feasible: false });
    const keptUpper = applyMove(capacity, second.state, { kind: 'keep', half: 'upper' });
    if (!keptUpper.ok) throw new Error('keep failed');
    expect(keptUpper.settled).toBe(true);
    expect(keptUpper.state.answer).toBe(6);
    expect(isComplete(keptUpper.state)).toBe(true);
    expect(keptUpper.state.history).toHaveLength(2);

    // A settled dial takes no further moves.
    expect(applyMove(capacity, keptUpper.state, { kind: 'dial' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it('keeps an accepted cut length inside the window', () => {
    // 4 pieces of length 3 or more is easy, so 3 stays a candidate: lo moves to
    // the dialled value itself, never past it.
    const level: ThresholdLevel = { ...pieces, budget: 4, lo: 1, hi: 4 };
    const dialled = applyMove(level, createState(level), { kind: 'dial' });
    if (!dialled.ok) throw new Error('dial failed');
    expect(dialled.probe.mid).toBe(3);
    expect(dialled.probe.feasible).toBe(true);
    const kept = applyMove(level, dialled.state, { kind: 'keep', half: 'upper' });
    if (!kept.ok) throw new Error('keep failed');
    expect([kept.state.lo, kept.state.hi]).toEqual([3, 4]);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par on the true boundary',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.state.answer).toBe(answerOf(lv));
      expect(run.state.answer).not.toBeNull();
      // Two actions per halving, and every window is a power of two wide.
      expect(run.actions).toBe(2 * run.state.history.length);
      expect(Math.log2(lv.hi - lv.lo + 1) % 1).toBe(0);
    },
  );

  it('states the one-way slide non-strictly, because the checks tie', () => {
    // piecesAt sums floor(value / length): non-increasing in length, never
    // strictly decreasing. sa-02's own dial holds a tie at 5 and 6, and its
    // first canonical probe lands right on it — so any copy promising that a
    // longer cut yields FEWER is false on move one of the level that says it.
    const cuts = getLevel('sa-02')!;
    expect(piecesAt(cuts.values, 5)).toBe(piecesAt(cuts.values, 6));
    const first = probeAt(cuts, dialMid(cuts.mode, cuts.lo, cuts.hi));
    expect(first.mid).toBe(5);
    expect(first.feasible).toBe(false);
    expect(piecesAt(cuts.values, first.mid + 1)).toBe(first.produced);
    // The same holds the other way: a bigger truck can need exactly as many days.
    const trucks = getLevel('sa-01')!;
    expect(shipDays(trucks.values, 7)).toBe(shipDays(trucks.values, 8));

    const strictSlide = /(always|only ever|even) (yields?|needs?) (fewer|more)/i;
    for (const level of LEVELS) {
      expect(level.lesson, level.id).not.toMatch(strictSlide);
      expect(level.objective, level.id).not.toMatch(strictSlide);
    }
  });

  it('sa-04 is the one deliberate all-yes dial, and its own copy says so', () => {
    const level = getLevel('sa-04')!;
    expect(answerOf(level)).toBe(level.hi);
    expect(level.objective).toContain('the answer sits right at the top');
    // Every other authored level makes the player use BOTH verdict keys.
    for (const other of LEVELS) {
      if (other.id === level.id) continue;
      const verdicts = simulateCanonical(other).state.history.map((probe) => probe.feasible);
      expect(new Set(verdicts).size, other.id).toBe(2);
    }
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('sa-01')?.mode).toBe('capacity');
    expect(getLevel('sa-02')?.mode).toBe('pieces');
  });
});

const DIFFICULTIES: readonly ProblemArcadeSpec['difficulty'][] = ['Easy', 'Medium', 'Hard'];

/** A stand-in problem: only the id reaches the board data, through the rng seed. */
function syntheticSpec(
  index: number,
  difficulty: ProblemArcadeSpec['difficulty'],
): ProblemArcadeSpec {
  return {
    pluginId: `synthetic-threshold-${difficulty}-${index}`,
    title: `Synthetic ${index}`,
    difficulty,
    pattern: 'binary search on the answer',
    statement: 'The statement line this ladder rotates into its first lesson.',
    invariant: 'The invariant line this ladder rotates into its second lesson.',
    nextMove: 'The next-move line this ladder rotates into its third lesson.',
    guardrail: 'The guardrail line this ladder rotates into its fourth lesson.',
    proof: 'The proof line this ladder rotates into its fifth lesson.',
  };
}

describe('generated threshold ladders', () => {
  // Regression: the generator used to place the window as
  // `lo = max(floor, answer - rng.int(0, width - 1))`, which drops the boundary
  // on an end whenever the offset is 0 or width-1 — and in capacity mode the
  // floor clamp pinned it there for EVERY offset whenever the smallest feasible
  // capacity was itself the heaviest package. 18.5% of generated levels came out
  // that way (54% of slot 1 on Easy, the first level anyone meets): every probe
  // returns the same verdict, so one of the two decision keys is never once
  // correct and the level is a rote key pattern instead of a search.
  it('never places the boundary on an end of the dial', () => {
    let checked = 0;
    for (const difficulty of DIFFICULTIES) {
      for (let index = 0; index < 200; index += 1) {
        const levels = buildThresholdArcadeLevels(syntheticSpec(index, difficulty));
        expect(levels).toHaveLength(5);
        for (const level of levels) {
          const where = `${level.id}/${difficulty}/${index}`;
          const boundary = answerOf(level);
          expect(boundary, where).not.toBeNull();
          expect(boundary, where).toBeGreaterThan(level.lo);
          expect(boundary, where).toBeLessThan(level.hi);

          // The player-facing consequence: the canonical run meets both a yes
          // and a no, so both verdict keys are needed to finish the level.
          const run = simulateCanonical(level);
          const verdicts = run.state.history.map((probe) => probe.feasible);
          expect(verdicts, where).toContain(true);
          expect(verdicts, where).toContain(false);

          // And the ladder contract still holds on every redrawn board.
          expect(run.actions, where).toBe(level.par);
          expect(run.state.answer, where).toBe(boundary);
          expect(level.par, where).toBeGreaterThanOrEqual(3);
          expect(level.par, where).toBeLessThanOrEqual(30);
          if (level.mode === 'capacity') {
            expect(level.lo, where).toBeGreaterThanOrEqual(Math.max(...level.values));
          }
          checked += 1;
        }
      }
    }
    expect(checked).toBe(3000);
  }, 60_000);

  it('builds the same ladder twice from one spec', () => {
    const spec = syntheticSpec(7, 'Medium');
    expect(buildThresholdArcadeLevels(spec)).toEqual(buildThresholdArcadeLevels(spec));
  });
});
