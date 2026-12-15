import { describe, expect, it } from 'vitest';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { buildTurnstileArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/turnstileLevels';
import {
  LEVELS,
  LEVEL_IDS,
  activeGate,
  applyMove,
  attendanceStation,
  blockedGates,
  createState,
  currentSymbol,
  digitsOf,
  gateTarget,
  isComplete,
  occupiedGates,
  runStation,
  simulateCanonical,
  stationIsWellFormed,
  totalIn,
  type TurnstileLevel,
  type TurnstileMove,
  type TurnstileState,
} from './turnstile';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** Two gates, two symbols, one bricked gate: the smallest honest machine. */
const level: TurnstileLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  states: [
    { id: 'a0', label: 'no A yet' },
    { id: 'a1', label: 'one A spent' },
  ],
  symbols: ['P', 'A'],
  transitions: { a0: { P: 'a0', A: 'a1' }, a1: { P: 'a1', A: null } },
  steps: 2,
  mode: 'block',
  par: 7,
};

function play(start: TurnstileState, moves: TurnstileMove[]): TurnstileState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`move ${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const forward: TurnstileMove = { kind: 'forward' };
const blocked: TurnstileMove = { kind: 'blocked' };

describe('turnstile engine', () => {
  it('starts one traveller in the first gate and none anywhere else', () => {
    const state = createState(level);
    expect(state.counts).toEqual([1, 0]);
    expect(occupiedGates(state)).toEqual([0]);
    expect(activeGate(state)).toBe(0);
    expect(currentSymbol(level, state)).toBe('P');
    expect(totalIn(state)).toBe(1);
  });

  it('folds a whole step before the next symbol arrives', () => {
    // Step 1 has one occupied gate, so it is one push per symbol.
    const state = play(createState(level), [forward, forward]);
    expect(state.step).toBe(1);
    expect(state.counts).toEqual([1, 1]);
    expect(state.next).toEqual([0, 0]);
    expect(currentSymbol(level, state)).toBe('P');
    expect(occupiedGates(state)).toEqual([0, 1]);
  });

  it('refuses a push where the constraint left no gate, and names it', () => {
    const state = play(createState(level), [forward, forward, forward, forward, forward]);
    // Second pass of step 2: gate a1 has no exit on A.
    expect(currentSymbol(level, state)).toBe('A');
    expect(activeGate(state)).toBe(1);
    expect(applyMove(level, state, forward)).toEqual({
      ok: false,
      reason: 'noGate',
      gate: 'one A spent',
      symbol: 'A',
    });
  });

  it('refuses a drop where the gate is standing open, and names the exit', () => {
    const state = createState(level);
    expect(applyMove(level, state, blocked)).toEqual({
      ok: false,
      reason: 'gateOpen',
      gate: 'no A yet',
      symbol: 'P',
      target: 'no A yet',
    });
  });

  it('refuses digits while gates are unresolved and pushes once they are not', () => {
    const opening = createState(level);
    expect(applyMove(level, opening, { kind: 'digit', digit: 1 })).toEqual({
      ok: false,
      reason: 'notCounting',
    });
    const counting = play(opening, [forward, forward, forward, forward, forward, blocked]);
    expect(counting.phase).toBe('answer');
    expect(applyMove(level, counting, forward)).toEqual({ ok: false, reason: 'notResolving' });
    expect(applyMove(level, counting, { kind: 'digit', digit: 9 })).toEqual({
      ok: false,
      reason: 'wrongDigit',
    });
  });

  it('leaves the station untouched when a move is refused', () => {
    const state = play(createState(level), [forward, forward]);
    const before = JSON.stringify(state);
    for (const move of [blocked, { kind: 'digit', digit: 3 } as const]) {
      const refused = applyMove(level, state, move);
      expect(refused.ok).toBe(false);
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('settles on the last digit of the total and refuses moves after that', () => {
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    expect(totalIn(run.state)).toBe(3);
    expect(run.state.digits).toEqual([3]);
    expect(applyMove(level, run.state, forward)).toEqual({ ok: false, reason: 'done' });
  });

  it('answers a two-digit total lowest digit first', () => {
    expect(digitsOf(0)).toEqual([0]);
    expect(digitsOf(7)).toEqual([7]);
    expect(digitsOf(19)).toEqual([9, 1]);
    const run = simulateCanonical(LEVELS[4]!);
    expect(totalIn(run.state)).toBe(19);
    expect(run.state.digits).toEqual([9, 1]);
  });

  it('builds a run machine whose last gate has no exit on its own mark', () => {
    const chain = runStation('P', [{ mark: 'L', cap: 2 }]);
    expect(chain.states.map((gate) => gate.id)).toEqual(['r0', 'L1', 'L2']);
    expect(chain.transitions.L1).toEqual({ P: 'r0', L: 'L2' });
    expect(chain.transitions.L2).toEqual({ P: 'r0', L: null });
  });

  it('names the clean gate after the runs, never after the symbol that empties them', () => {
    // The safe symbol is the one symbol that can never have a run pending — it
    // is what resets every chain — so the clean gate must not be named for it.
    const one = runStation('P', [{ mark: 'L', cap: 2 }]);
    expect(one.states[0]!.label).toBe('clean · no L pending');
    expect(one.states[0]!.label).not.toContain('P');
    expect(one.transitions.r0).toEqual({ P: 'r0', L: 'L1' });

    const many = runStation('P', [
      { mark: 'L', cap: 1 },
      { mark: 'A', cap: 1 },
    ]);
    expect(many.states[0]!.label).toBe('clean · no run pending');
    for (const gate of many.states) expect(gate.label).not.toMatch(/no P pending/);
  });

  it('builds an attendance grid whose safe symbol resets only the run axis', () => {
    const grid = attendanceStation(1, 1, { present: 'P', absent: 'A', late: 'L' });
    expect(grid.states).toHaveLength(4);
    expect(grid.transitions.a0l1).toEqual({ P: 'a0l0', A: 'a1l0', L: null });
    expect(grid.transitions.a1l1).toEqual({ P: 'a1l0', A: null, L: null });
  });

  it('spells out which grid axis is a whole-word total and which is a run', () => {
    // Both numbers count a mark; only the wording separates "1 A anywhere in
    // the word" from "2 L back to back", and that separation IS the lesson.
    const grid = attendanceStation(1, 2, { present: 'P', absent: 'A', late: 'L' });
    expect(grid.states[0]!.label).toBe('0 A total · 0 L in a row');
    expect(grid.states.map((gate) => gate.label)).toContain('1 A total · 2 L in a row');
    for (const gate of grid.states) expect(gate.label).toMatch(/total · .* in a row$/);
  });

  it('reports how many travellers the canonical fold turned away', () => {
    // Step 2 pushes gate a1 under A, which has no exit: one traveller dropped.
    expect(simulateCanonical(level).dropped).toBe(1);
    // One symbol, no bricked exit anywhere: the fold cannot drop anybody.
    expect(blockedGates(LEVELS[0]!)).toBe(0);
    expect(simulateCanonical(LEVELS[0]!).dropped).toBe(0);
    for (const lv of LEVELS.slice(1)) {
      expect(simulateCanonical(lv).dropped, lv.id).toBeGreaterThan(0);
    }
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical fold settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(stationIsWellFormed(lv)).toBe(true);
      expect(totalIn(run.state)).toBeGreaterThan(0);
      // The station only ever holds travellers in gates it actually has.
      expect(run.state.counts).toHaveLength(lv.states.length);
      // Every symbol has an exit from the opening gate, or nobody could move.
      expect(lv.symbols.some((symbol) => gateTarget(lv, 0, symbol) !== null)).toBe(true);
    },
  );

  it('rejects a station whose table names a gate that does not exist', () => {
    expect(stationIsWellFormed(level)).toBe(true);
    expect(
      stationIsWellFormed({
        ...level,
        transitions: { a0: { P: 'ghost', A: 'a1' }, a1: level.transitions.a1! },
      }),
    ).toBe(false);
    expect(stationIsWellFormed({ ...level, transitions: { a0: { P: 'a0' }, a1: {} } })).toBe(false);
  });

  it('counts the exits the constraint bricked up', () => {
    expect(blockedGates(level)).toBe(1);
    expect(blockedGates(LEVELS[0]!)).toBe(0);
    // Three gates have spent the one absence, and two are already two lates deep.
    expect(blockedGates(LEVELS[4]!)).toBe(5);
  });

  it('keeps the authored copy honest about the gate at the cap', () => {
    // The capped gate still opens on the safe symbol, so "no exit at all" would
    // be a lie about the one gate sm-03 exists to teach.
    const capped = LEVELS[2]!.states[LEVELS[2]!.states.length - 1]!;
    expect(gateTarget(LEVELS[2]!, LEVELS[2]!.states.length - 1, 'L')).toBeNull();
    expect(gateTarget(LEVELS[2]!, LEVELS[2]!.states.length - 1, 'P')).toBe(0);
    expect(capped.label).toBe('2 L in a row');
    expect(LEVELS[2]!.lesson).toContain('no exit on L');
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('sm-01')?.states).toHaveLength(2);
  });
});

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;

function probeSpec(
  pluginId: string,
  difficulty: ProblemArcadeSpec['difficulty'],
): ProblemArcadeSpec {
  return {
    pluginId,
    title: 'Attendance record',
    difficulty,
    pattern: 'state machine',
    statement: 'Count the records a two-limit machine still accepts.',
    invariant: 'The gate a traveller stands in is all the constraint remembers.',
    nextMove: 'Push every occupied gate through the symbol being appended.',
    guardrail: 'A gate with no exit drops its count instead of forwarding it.',
    proof: 'Every step is the same fold over the same fixed set of gates.',
  };
}

/** Gate indices that hold at least one traveller at some point in the fold. */
function gatesEverHolding(level: TurnstileLevel): Set<number> {
  const seen = new Set<number>();
  let counts: number[] = level.states.map((_, index) => (index === 0 ? 1 : 0));
  for (let step = 0; step <= level.steps; step += 1) {
    counts.forEach((count, index) => {
      if (count > 0) seen.add(index);
    });
    if (step === level.steps) break;
    const next = level.states.map(() => 0);
    counts.forEach((count, index) => {
      if (count === 0) return;
      for (const symbol of level.symbols) {
        const target = gateTarget(level, index, symbol);
        if (target !== null) next[target] = (next[target] ?? 0) + count;
      }
    });
    counts = next;
  }
  return seen;
}

describe('turnstile per-problem ladders', () => {
  it('settles at par with every gate on the board actually reached', () => {
    for (const difficulty of DIFFICULTIES) {
      const levels = buildTurnstileArcadeLevels(probeSpec('turnstile-probe-a', difficulty));
      for (const level of levels) {
        const run = simulateCanonical(level);
        expect(run.actions, `${difficulty}/${level.id}`).toBe(level.par);
        expect(isComplete(run.state), `${difficulty}/${level.id}`).toBe(true);
        expect(stationIsWellFormed(level), `${difficulty}/${level.id}`).toBe(true);
        // A gate the fold never fills is board furniture: it makes the station
        // look bigger without ever being answered for.
        expect(gatesEverHolding(level).size, `${difficulty}/${level.id}`).toBe(level.states.length);
        // The table may only name symbols this level actually appends.
        for (const gate of level.states) {
          expect(
            Object.keys(level.transitions[gate.id]!).sort(),
            `${difficulty}/${gate.id}`,
          ).toEqual([...level.symbols].sort());
        }
      }
    }
  });

  it('folds every capped run one step past its cap, so x is a real answer', () => {
    for (const difficulty of DIFFICULTIES) {
      const levels = buildTurnstileArcadeLevels(probeSpec('turnstile-probe-b', difficulty));
      // The opening rung is the one machine with nothing bricked up, and says so.
      expect(blockedGates(levels[0]!), difficulty).toBe(0);
      expect(simulateCanonical(levels[0]!).dropped, difficulty).toBe(0);
      // Every other rung is about a constraint that drops counts, and the fold
      // has to run long enough to reach the gate where that happens — a level
      // whose blocked exits are never reached never once makes x the right key.
      for (const level of levels.slice(1)) {
        expect(blockedGates(level), `${difficulty}/${level.id}`).toBeGreaterThan(0);
        expect(simulateCanonical(level).dropped, `${difficulty}/${level.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('charges more for a harder problem wherever a single-digit total allows it', () => {
    const ladders = DIFFICULTIES.map((difficulty) =>
      buildTurnstileArcadeLevels(probeSpec('turnstile-probe-c', difficulty)),
    );
    const [easy, medium, hard] = [ladders[0]!, ladders[1]!, ladders[2]!];
    for (const index of [0, 1, 2]) {
      expect(easy[index]!.par, `rung ${index}`).toBeLessThan(medium[index]!.par);
      expect(medium[index]!.par, `rung ${index}`).toBeLessThan(hard[index]!.par);
    }
    // Rungs 3 and 4 append three symbols, which triples the count every fold, so
    // two folds is all a total the player types as one digit can afford — par is
    // pinned there. Difficulty buys gates the fold reaches instead.
    for (const index of [3, 4]) {
      expect(medium[index]!.states.length, `rung ${index}`).toBeGreaterThan(
        easy[index]!.states.length,
      );
      expect(hard[index]!.states.length, `rung ${index}`).toBeGreaterThanOrEqual(
        medium[index]!.states.length,
      );
    }
  });

  it('never reads a lane that wraps as a running total', () => {
    let wrapping = 0;
    let absorbing = 0;
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 0; seed < 12; seed += 1) {
        const lane = buildTurnstileArcadeLevels(
          probeSpec(`turnstile-lane-${seed}`, difficulty),
        )[0]!;
        const last = lane.states.length - 1;
        const mark = lane.symbols[0]!;
        if (gateTarget(lane, last, mark) === 0) {
          wrapping += 1;
          // Gate 0 is where the 2nd, 4th, ... mark leaves the traveller, so it
          // cannot claim the traveller has seen none of them.
          for (const gate of lane.states) expect(gate.label).not.toMatch(/so far/);
          expect(lane.states[0]!.label).toBe(`${mark} count mod ${lane.states.length} = 0`);
        } else {
          absorbing += 1;
          expect(gateTarget(lane, last, mark)).toBe(last);
          expect(lane.states[last]!.label).toBe(`${last}+ ${mark} so far`);
          expect(lane.states[0]!.label).toBe(`0 ${mark} so far`);
        }
      }
    }
    // Neither branch may go unexercised, or this test proves nothing.
    expect(wrapping).toBeGreaterThan(0);
    expect(absorbing).toBeGreaterThan(0);
  });
});
