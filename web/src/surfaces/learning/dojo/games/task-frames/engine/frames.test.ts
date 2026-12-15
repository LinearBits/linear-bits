import { describe, expect, it } from 'vitest';
import { buildTaskFramesArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/framesLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  countBars,
  createState,
  frameLayout,
  frameSize,
  greedySchedule,
  isComplete,
  markFor,
  minimumIntervals,
  phaseOf,
  simulateCanonical,
  type FramesLevel,
  type FramesMove,
  type FramesState,
} from './frames';

const level = (tasks: string, n: number): FramesLevel => ({
  id: `test-${tasks}-${n}`,
  title: 't',
  objective: 'o',
  lesson: 'l',
  tasks: tasks.split(''),
  n,
  par: 99,
});

function walk(board: FramesLevel, moves: FramesMove['kind'][]): FramesState {
  let state = createState(board);
  for (const kind of moves) {
    const result = applyMove(board, state, { kind } as FramesMove);
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

/**
 * The slowest honest answer: breadth-first over every schedule, where a state
 * is the units left of each letter and how long each still has to cool. Only
 * usable on tiny boards — which is what it is for.
 */
function bruteForce(tasks: readonly string[], n: number): number {
  const bars = countBars(tasks);
  const start = { left: bars.map((bar) => bar.count), cool: bars.map(() => 0) };
  const key = (state: typeof start) => `${state.left.join(',')}|${state.cool.join(',')}`;
  let frontier = [start];
  const seen = new Set([key(start)]);
  for (let time = 0; time < 200; time += 1) {
    const next: Array<typeof start> = [];
    for (const state of frontier) {
      if (state.left.every((units) => units === 0)) return time;
      const tick = state.cool.map((wait) => Math.max(0, wait - 1));
      const options = [{ left: state.left, cool: tick }];
      state.left.forEach((units, index) => {
        if (units === 0 || state.cool[index]! > 0) return;
        const left = [...state.left];
        left[index] = units - 1;
        const cool = [...tick];
        cool[index] = n;
        options.push({ left, cool });
      });
      for (const option of options) {
        const id = key(option);
        if (seen.has(id)) continue;
        seen.add(id);
        next.push(option);
      }
    }
    frontier = next;
  }
  throw new Error('brute force ran out of time');
}

describe('frames engine', () => {
  it('reads the count pass as one bar per letter, in first-appearance order', () => {
    expect(countBars('BCBDCAAA'.split(''))).toEqual([
      { letter: 'B', count: 2 },
      { letter: 'C', count: 2 },
      { letter: 'D', count: 1 },
      { letter: 'A', count: 3 },
    ]);
  });

  it('prices the frame as (maxF − 1)·(n + 1) + countMax, and nothing before a letter is read', () => {
    expect(frameSize(3, 1, 2)).toBe(7);
    expect(frameSize(3, 2, 2)).toBe(8);
    expect(frameSize(1, 4, 3)).toBe(4);
    expect(frameSize(0, 0, 2)).toBe(0);
  });

  it('calls a count above maxF a new max, an equal one a tie, a lower one a skip', () => {
    expect(markFor(3, 0)).toBe('max');
    expect(markFor(3, 3)).toBe('tie');
    expect(markFor(2, 3)).toBe('skip');
  });

  it('a new max resets countMax, a tie bumps it, a skip leaves both registers alone', () => {
    const board = level('BCBDCAAA', 3);
    let state = walk(board, ['max']);
    expect([state.maxF, state.countMax]).toEqual([2, 1]);
    state = walk(board, ['max', 'tie']);
    expect([state.maxF, state.countMax]).toEqual([2, 2]);
    state = walk(board, ['max', 'tie', 'skip']);
    expect([state.maxF, state.countMax]).toEqual([2, 2]);
    state = walk(board, ['max', 'tie', 'skip', 'max']);
    expect([state.maxF, state.countMax, state.cursor]).toEqual([3, 1, 4]);
    expect(state.marks).toEqual(['max', 'tie', 'skip', 'max']);
    expect(phaseOf(board, state)).toBe('verdict');
  });

  it('refuses every scan call the count does not ask for, naming the bar and maxF', () => {
    const board = level('BCBDCAAA', 3);
    const fresh = createState(board);
    expect(applyMove(board, fresh, { kind: 'tie' })).toMatchObject({
      ok: false,
      reason: 'aboveMax',
      bar: { letter: 'B', count: 2 },
      maxF: 0,
    });
    expect(applyMove(board, fresh, { kind: 'skip' })).toMatchObject({ reason: 'aboveMax' });
    const tied = walk(board, ['max']);
    expect(applyMove(board, tied, { kind: 'max' })).toMatchObject({
      reason: 'tiesMax',
      bar: { letter: 'C', count: 2 },
      maxF: 2,
    });
    expect(applyMove(board, tied, { kind: 'skip' })).toMatchObject({ reason: 'tiesMax' });
    const below = walk(board, ['max', 'tie']);
    expect(applyMove(board, below, { kind: 'max' })).toMatchObject({
      reason: 'belowMax',
      bar: { letter: 'D', count: 1 },
    });
    expect(applyMove(board, below, { kind: 'tie' })).toMatchObject({ reason: 'belowMax' });
  });

  it('refuses a verdict mid-scan and a scan call once every bar is read', () => {
    const board = level('ABACAB', 2);
    expect(applyMove(board, createState(board), { kind: 'frame' })).toMatchObject({
      ok: false,
      reason: 'scanOpen',
      bar: { letter: 'A', count: 3 },
    });
    const scanned = walk(board, ['max', 'skip', 'skip']);
    for (const kind of ['max', 'tie', 'skip'] as const) {
      expect(applyMove(board, scanned, { kind })).toMatchObject({ ok: false, reason: 'scanOver' });
    }
  });

  it('takes the frame only when it is at least len, and len only when it is at least the frame', () => {
    const idles = level('ABACAB', 2);
    const scanned = walk(idles, ['max', 'skip', 'skip']);
    expect(applyMove(idles, scanned, { kind: 'length' })).toMatchObject({
      ok: false,
      reason: 'lengthShort',
      frame: 7,
      len: 6,
    });
    const framed = applyMove(idles, scanned, { kind: 'frame' });
    expect(framed.ok && framed.state.answer).toBe(7);

    const busy = level('DBAECAFBAC', 1);
    const full = walk(busy, ['max', 'max', 'max', 'skip', 'skip', 'skip']);
    expect(applyMove(busy, full, { kind: 'frame' })).toMatchObject({
      reason: 'frameShort',
      frame: 5,
      len: 10,
    });
    const lengthy = applyMove(busy, full, { kind: 'length' });
    expect(lengthy.ok && lengthy.state.answer).toBe(10);
  });

  it('accepts either verdict when the frame and len are equal', () => {
    // A×2, B×2 with n = 1: frame = 1·2 + 2 = 4 = len — ABAB has no idle and no slack.
    const draw = level('ABAB', 1);
    const scanned = walk(draw, ['max', 'tie']);
    const frame = applyMove(draw, scanned, { kind: 'frame' });
    const length = applyMove(draw, scanned, { kind: 'length' });
    expect(frame.ok && frame.state.answer).toBe(4);
    expect(length.ok && length.state.answer).toBe(4);
  });

  it('refuses every move after the answer is in', () => {
    const board = level('ABACAB', 2);
    const run = simulateCanonical(board);
    for (const kind of ['max', 'tie', 'skip', 'frame', 'length'] as const) {
      expect(applyMove(board, run.state, { kind } as FramesMove)).toEqual({
        ok: false,
        reason: 'done',
      });
    }
  });

  it('draws the frame: max letters lead every row, the rest fill column by column', () => {
    const board = level('ABABCAB', 2);
    const layout = frameLayout(board, walk(board, ['max', 'tie', 'skip']));
    expect(layout.rows).toEqual([
      ['A', 'B', 'C'],
      ['A', 'B', null],
      ['A', 'B'],
    ]);
    expect([layout.size, layout.idle, layout.overflow]).toEqual([8, 1, []]);
  });

  it('spills what does not fit into the overflow, exactly the len − frame surplus', () => {
    const board = level('DBAECAFBAC', 1);
    const layout = frameLayout(board, simulateCanonical(board).state);
    expect(layout.rows.map((row) => row.length)).toEqual([2, 2, 1]);
    expect(layout.idle).toBe(0);
    expect(layout.overflow).toHaveLength(10 - 5);
  });

  it('grows the frame with the registers and draws only the letters scanned so far', () => {
    const board = level('BCBDCAAA', 3);
    expect(frameLayout(board, createState(board)).rows).toEqual([]);
    const early = frameLayout(board, walk(board, ['max', 'tie']));
    expect(early.rows).toEqual([
      ['B', 'C', null, null],
      ['B', 'C'],
    ]);
    const late = frameLayout(board, walk(board, ['max', 'tie', 'skip', 'max']));
    expect(late.rows).toEqual([['A', 'B', 'C', 'D'], ['A', 'B', 'C', null], ['A']]);
    expect(late.size).toBe(9);
  });

  it('a frame without overflow, read row by row, is a schedule that keeps the cooldown', () => {
    for (const board of [...LEVELS, level('AAAABBCCC', 2), level('AAAAABBBBCCDE', 3)]) {
      const layout = frameLayout(board, simulateCanonical(board).state);
      if (layout.overflow.length > 0) continue;
      const order = layout.rows.flat();
      const last = new Map<string, number>();
      order.forEach((cell, time) => {
        if (cell === null) return;
        if (last.has(cell)) expect(time - last.get(cell)!, board.id).toBeGreaterThan(board.n);
        last.set(cell, time);
      });
      expect(order.filter((cell) => cell !== null)).toHaveLength(board.tasks.length);
    }
  });

  it('the greedy schedule keeps the cooldown and matches an exhaustive search', () => {
    const cases = [
      level('AAABBB', 2),
      level('AAABBB', 0),
      level('ACABDB', 1),
      level('AAAAAABCDEFG', 2),
      level('AABBCC', 3),
      level('AAAB', 3),
      level('ABCDE', 3),
      level('AAABBBCC', 1),
    ];
    for (const board of cases) {
      const schedule = greedySchedule(board.tasks, board.n);
      const last = new Map<string, number>();
      schedule.forEach((cell, time) => {
        if (cell === null) return;
        if (last.has(cell)) expect(time - last.get(cell)!).toBeGreaterThan(board.n);
        last.set(cell, time);
      });
      expect(minimumIntervals(board), board.id).toBe(bruteForce(board.tasks, board.n));
      expect(simulateCanonical(board).state.answer, board.id).toBe(minimumIntervals(board));
    }
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const board of LEVELS) {
      const run = simulateCanonical(board);
      expect(run.actions, board.id).toBe(board.par);
      expect(run.actions, board.id).toBe(countBars(board.tasks).length + 1);
      expect(isComplete(run.state), board.id).toBe(true);
      expect(run.state.answer, board.id).toBe(minimumIntervals(board));
      expect(board.par, board.id).toBeGreaterThanOrEqual(3);
      expect(board.par, board.id).toBeLessThanOrEqual(30);
    }
  });

  it('never mutates the state it was handed', () => {
    const board = level('ABACAB', 2);
    const state = createState(board);
    const before = JSON.stringify(state);
    for (const kind of ['max', 'tie', 'skip', 'frame', 'length'] as const) {
      applyMove(board, state, { kind } as FramesMove);
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['cf-01', 'cf-02', 'cf-03', 'cf-04', 'cf-05']);
  });

  it('builds a per-problem ladder whose every rung shows what its mechanic says', () => {
    const spec = (pluginId: string, difficulty: ProblemArcadeSpec['difficulty']) =>
      ({
        pluginId,
        title: pluginId,
        difficulty,
        pattern: 'p',
        statement: 'The statement of this problem is long enough to carry a lesson line.',
        invariant: 'The invariant of this problem is long enough to carry a lesson line.',
        nextMove: 'The next move of this problem is long enough to carry a lesson line.',
        guardrail: 'The guardrail of this problem is long enough to carry a lesson line.',
        proof: 'The proof of this problem is long enough to carry a lesson line.',
      }) satisfies ProblemArcadeSpec;
    for (const difficulty of ['Easy', 'Medium', 'Hard'] as const) {
      const levels = buildTaskFramesArcadeLevels(spec('prep-arrays-task-scheduler', difficulty));
      expect(levels.map((entry) => entry.id)).toEqual([
        'arcade-1',
        'arcade-2',
        'arcade-3',
        'arcade-4',
        'arcade-5',
      ]);
      const runs = levels.map((entry) => simulateCanonical(entry));
      levels.forEach((entry, index) => {
        const bars = countBars(entry.tasks);
        expect(runs[index]!.actions, entry.id).toBe(entry.par);
        expect(runs[index]!.state.answer, entry.id).toBe(minimumIntervals(entry));
        expect(bars.length, entry.id).toBeGreaterThanOrEqual(3);
        expect(bars.length, entry.id).toBeLessThanOrEqual(8);
        expect(entry.tasks.length, entry.id).toBeLessThanOrEqual(20);
        expect(entry.n, entry.id).toBeGreaterThanOrEqual(0);
        expect(entry.n, entry.id).toBeLessThanOrEqual(3);
      });
      const frameOf = (index: number) => {
        const state = runs[index]!.state;
        return frameSize(state.maxF, state.countMax, levels[index]!.n);
      };
      const lenOf = (index: number) => levels[index]!.tasks.length;
      // 1: one dominant letter, idles needed.
      expect(runs[0]!.state.countMax).toBe(1);
      expect(frameOf(0)).toBeGreaterThan(lenOf(0));
      // 2: two letters tied at the top widen the last row — and decide the answer.
      expect(runs[1]!.state.countMax).toBe(2);
      expect(frameOf(1)).toBeGreaterThan(lenOf(1));
      // 3: an early tie, then a later new max resets countMax.
      expect(runs[2]!.state.marks[1]).toBe('tie');
      expect(runs[2]!.state.marks.lastIndexOf('max')).toBeGreaterThanOrEqual(2);
      expect(runs[2]!.state.countMax).toBe(1);
      // 4: many letters and n = 1 — the tasks overflow the frame.
      expect(levels[3]!.n).toBe(1);
      expect(countBars(levels[3]!.tasks).length).toBeGreaterThanOrEqual(6);
      expect(lenOf(3)).toBeGreaterThan(frameOf(3));
      expect(runs[3]!.state.verdict).toBe('length');
      // 5: every scan call shows up.
      const marks = runs[4]!.state.marks;
      expect(marks.filter((mark) => mark === 'max').length).toBeGreaterThanOrEqual(2);
      expect(marks).toContain('tie');
      expect(marks).toContain('skip');
      // Same problem, same board.
      expect(buildTaskFramesArcadeLevels(spec('prep-arrays-task-scheduler', difficulty))).toEqual(
        levels,
      );
    }
    // Harder problems scan longer boards on the last rung.
    const easy = buildTaskFramesArcadeLevels(spec('prep-arrays-task-scheduler', 'Easy'));
    const hard = buildTaskFramesArcadeLevels(spec('prep-arrays-task-scheduler', 'Hard'));
    expect(hard[4]!.par).toBeGreaterThan(easy[4]!.par);
  });
});
