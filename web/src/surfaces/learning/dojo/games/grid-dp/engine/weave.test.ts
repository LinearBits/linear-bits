import { describe, expect, it } from 'vitest';
import { PROBLEM_ARCADE_ENGINES } from '@/content/dojo/problem-arcade/_generated/problemArcadeIndex';
import { authoringProblemDojoSeed } from '@/content/dojo/problem/problemDojoAuthoring.testSupport';
import { problemArcadeSpecFromSeed } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { buildWeaveArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/weaveLevels';
import {
  LEVELS,
  LEVEL_IDS,
  WEAVE_KEY_ORDER,
  applyMove,
  createState,
  cursorAt,
  interiorCount,
  isComplete,
  legalKeys,
  readAnswer,
  ruleAt,
  simulateCanonical,
  usesZero,
  type WeaveKey,
  type WeaveLevel,
  type WeaveState,
} from './weave';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** "ab" down the rows against "ba" across the columns: one match on each row. */
const lcs: WeaveLevel = {
  id: 'test-lcs',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'lcs',
  rows: 2,
  cols: 2,
  top: ['b', 'a'],
  left: ['a', 'b'],
  par: 99,
};

const square: WeaveLevel = {
  id: 'test-square',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'square',
  rows: 2,
  cols: 2,
  top: ['1', '2'],
  left: ['1', '2'],
  grid: [
    [1, 1, 1],
    [1, 1, 0],
    [1, 1, 1],
  ],
  par: 99,
};

/** "ab" against "ac": the (1,2) mismatch has a strict winner on the left. */
const lcsStrict: WeaveLevel = { ...lcs, id: 'test-lcs-strict', top: ['a', 'c'], left: ['a', 'b'] };

const paths: WeaveLevel = {
  id: 'test-paths',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'paths',
  rows: 2,
  cols: 2,
  top: ['1', '2'],
  left: ['1', '2'],
  par: 99,
};

/** Walk the canonical run and hand back the state after `count` squares. */
function after(level: WeaveLevel, count: number): WeaveState {
  let state = createState(level);
  for (let step = 0; step < count; step += 1) {
    const rule = ruleAt(level, state)!;
    const result = applyMove(level, state, { key: rule.keys[0]! });
    if (!result.ok) throw new Error(`walk blocked: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refuse(level: WeaveLevel, state: WeaveState, key: WeaveKey) {
  const before = JSON.stringify(state);
  const result = applyMove(level, state, { key });
  expect(result.ok).toBe(false);
  // A refused key costs an action in the shell, but must never move a thread.
  expect(JSON.stringify(state)).toBe(before);
  return result;
}

describe('weave engine', () => {
  it('pre-fills each mode’s own base row and column before play', () => {
    expect(createState(lcs).table[0]).toEqual([0, 0, 0]);
    expect(createState(paths).table[0]).toEqual([1, 1, 1]);
    expect(createState({ ...lcs, mode: 'edit' }).table[0]).toEqual([0, 1, 2]);
    expect(createState({ ...lcs, mode: 'edit' }).table.map((row) => row[0])).toEqual([0, 1, 2]);
    // A maximal-square edge is as big as its own tile; a cost edge is a running total.
    expect(createState(square).table[0]).toEqual([1, 1, 1]);
    expect(createState({ ...square, mode: 'minpath' }).table[0]).toEqual([1, 2, 3]);
  });

  it('forces the cursor along row-major order and never asks where', () => {
    const level = lcs;
    expect(cursorAt(level, createState(level))).toEqual({ row: 1, col: 1 });
    expect(cursorAt(level, after(level, 1))).toEqual({ row: 1, col: 2 });
    expect(cursorAt(level, after(level, 2))).toEqual({ row: 2, col: 1 });
    expect(cursorAt(level, after(level, 4))).toBeNull();
  });

  it('walks a whole tapestry and settles on the last square', () => {
    const state = after(lcs, interiorCount(lcs));
    expect(isComplete(state)).toBe(true);
    // "ab" and "ba" share exactly one letter.
    expect(state.table).toEqual([
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
    ]);
    expect(readAnswer(lcs, state)).toEqual({ value: 1, whole: false });
    expect(applyMove(lcs, state, { key: 'm' })).toEqual({ ok: false, reason: 'done' });
  });

  it('reads the maximal-square answer off the whole table, not the corner', () => {
    const state = after(square, interiorCount(square));
    expect(state.table[1]![2]).toBe(0);
    expect(state.table[2]![2]).toBe(1);
    expect(readAnswer(square, state)).toEqual({ value: 2, whole: true });
  });

  it('accepts the neighbour a mismatch actually keeps, and refuses the smaller one', () => {
    // Row 2 of "ab"/"ba": the (2,2) square mismatches with up = 1 and left = 1.
    const state = after(lcs, 3);
    const rule = ruleAt(lcs, state)!;
    expect(rule.match).toBe(false);
    expect(rule.sources).toEqual(['up', 'left']);
    const named = applyMove(lcs, state, { key: 'u' });
    expect(named.ok && named.state.table[2]![2]).toBe(1);

    // Same rule with a strict winner: at (1,2) of "ab"/"ac", up holds 0 and
    // left holds 1, so only the left pointer — or m — is true.
    const strict = after(lcsStrict, 1);
    expect(refuse(lcsStrict, strict, 'u')).toMatchObject({ reason: 'smallerNeighbour' });
    const kept = applyMove(lcsStrict, strict, { key: 'l' });
    expect(kept.ok && kept.state.table[1]![2]).toBe(1);
  });

  it('names a different lesson for every wrong key, and moves nothing', () => {
    // A matching pair: only the diagonal is true.
    const match = after(lcs, 1);
    expect(ruleAt(lcs, match)?.match).toBe(true);
    expect(refuse(lcs, match, 'm')).toMatchObject({ reason: 'matchTakesDiagonal' });
    expect(refuse(lcs, match, 'z')).toMatchObject({ reason: 'notAZeroCell' });

    // A mismatch: the diagonal grows nothing.
    expect(refuse(lcs, createState(lcs), 'd')).toMatchObject({ reason: 'diagonalIsNotTheRule' });

    // A counting floor combines its two ways in; it never copies one of them.
    expect(refuse(paths, createState(paths), 'u')).toMatchObject({ reason: 'copyIsNotTheRule' });
    expect(refuse(paths, createState(paths), 'l')).toMatchObject({ reason: 'copyIsNotTheRule' });

    // An empty tile ends nothing, whatever the player would rather press.
    const empty = after(square, 1);
    expect(ruleAt(square, empty)?.datum).toBe(0);
    expect(refuse(square, empty, 'm')).toMatchObject({ reason: 'zeroCellOnly' });
    expect(refuse(square, empty, 'd')).toMatchObject({ reason: 'zeroCellOnly' });
  });

  it('blocks a square out of a counting floor and zeroes it', () => {
    const blocked: WeaveLevel = {
      ...paths,
      grid: [
        [1, 1, 1],
        [1, 0, 1],
        [1, 1, 1],
      ],
    };
    const state = createState(blocked);
    expect(refuse(blocked, state, 'm')).toMatchObject({ reason: 'zeroCellOnly' });
    const run = simulateCanonical(blocked);
    expect(run.actions).toBe(4);
    expect(run.state.table[1]![1]).toBe(0);
    // Two routes survive: along the top edge, and along the left edge.
    expect(readAnswer(blocked, run.state).value).toBe(2);
  });

  it('only claims a zero key on floors that really hold one', () => {
    // An open counting floor never needs z, and neither does any lettered floor.
    expect(usesZero(paths)).toBe(false);
    expect(usesZero(lcs)).toBe(false);
    expect(usesZero(square)).toBe(true);
    // A hole in the base row is not an interior square, so it changes nothing.
    expect(
      usesZero({
        ...square,
        grid: [
          [0, 1, 1],
          [1, 1, 1],
          [1, 1, 1],
        ],
      }),
    ).toBe(false);
  });

  it('refuses a level whose headers do not match its dimensions', () => {
    expect(() => createState({ ...lcs, top: ['b'] })).toThrow(/headers/);
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: the canonical run settles at par',
    (_id, level) => {
      const run = simulateCanonical(level);
      expect(run.actions).toBe(level.par);
      expect(run.actions).toBe(interiorCount(level));
      expect(isComplete(run.state)).toBe(true);
      for (let row = 1; row <= level.rows; row += 1) {
        for (let col = 1; col <= level.cols; col += 1) {
          expect(run.state.table[row]![col]).not.toBeNull();
        }
      }
    },
  );

  it('gives every authored level a real answer to read at the end', () => {
    const answers = LEVELS.map((level) => readAnswer(level, simulateCanonical(level).state));
    expect(answers.map((answer) => answer.value)).toEqual([20, 3, 1, 3, 14]);
    expect(answers.map((answer) => answer.whole)).toEqual([false, false, false, true, false]);
  });

  it('answers null — never throws — when a table belongs to another floor', () => {
    // Selecting a level is synchronous while the weaving is rebuilt a beat
    // later, so one render can pair the NEW floor with the PREVIOUS floor's
    // table. That derivation is on the render path: it has to stay total.
    const first = LEVELS[0]!;
    const second = LEVELS[1]!;
    const stale = after(first, interiorCount(first));
    // The cursor lands inside the taller floor while the table stops short.
    expect(cursorAt(second, stale)).toEqual({ row: 4, col: 1 });
    expect(() => ruleAt(second, stale)).not.toThrow();
    expect(ruleAt(second, stale)).toBeNull();

    // The same mismatch mid-weave, where the state has not finished either: a
    // move against a foreign table is refused, and moves nothing.
    const narrow: WeaveLevel = {
      ...paths,
      id: 'test-narrow',
      rows: 6,
      cols: 1,
      top: ['1'],
      left: ['1', '2', '3', '4', '5', '6'],
    };
    const midRun = after(first, 5);
    expect(midRun.done).toBe(false);
    expect(cursorAt(narrow, midRun)).toEqual({ row: 6, col: 1 });
    expect(ruleAt(narrow, midRun)).toBeNull();
    expect(refuse(narrow, midRun, 'm')).toEqual({ ok: false, reason: 'done' });

    // Every ordered pair of floors, at every cursor `[`/`]` and the picker can
    // land on — the crash used to fire on 15 of the 20 authored pairs.
    for (const level of LEVELS) {
      let state = createState(level);
      for (let at = 0; at <= interiorCount(level); at += 1) {
        for (const other of LEVELS) {
          expect(() => ruleAt(other, state), `${level.id}@${at} → ${other.id}`).not.toThrow();
        }
        const rule = ruleAt(level, state);
        if (!rule) break;
        const result = applyMove(level, state, { key: rule.keys[0]! });
        if (!result.ok) throw new Error(`walk blocked: ${result.reason}`);
        state = result.state;
      }
    }
  });

  it('accepts the cheaper way into a cost square, and refuses the dearer one', () => {
    // Base row 1, 3, 12 and base column 1, 4, 5, so (1,1) comes in from above.
    const cost: WeaveLevel = {
      ...square,
      id: 'test-cost',
      mode: 'minpath',
      grid: [
        [1, 2, 9],
        [3, 1, 1],
        [1, 5, 1],
      ],
    };
    const state = createState(cost);
    const rule = ruleAt(cost, state)!;
    expect(rule.keys).toEqual(['m', 'u']);
    expect(rule.value).toBe(4);
    // Naming the winner writes exactly what m writes, so par is untouched.
    const named = applyMove(cost, state, { key: 'u' });
    expect(named.ok && named.state.table[1]![1]).toBe(4);
    expect(refuse(cost, state, 'l')).toMatchObject({ reason: 'costlierNeighbour' });
    expect(refuse(cost, state, 'd')).toMatchObject({ reason: 'diagonalIsNotTheRule' });
    expect(simulateCanonical(cost).actions).toBe(interiorCount(cost));

    // A tie has two true pointers, the way an lcs tie does.
    const tied: WeaveLevel = {
      ...cost,
      id: 'test-cost-tied',
      grid: [
        [1, 2, 9],
        [2, 1, 1],
        [1, 5, 1],
      ],
    };
    expect(ruleAt(tied, createState(tied))?.keys).toEqual(['m', 'u', 'l']);
  });

  it('reports the keys a floor really accepts, and no others', () => {
    // An open counting floor runs one key the whole way down — the intro and the
    // touch pad read this, so they can stop offering the four that always fail.
    expect(legalKeys(paths)).toEqual(['m']);
    expect(
      legalKeys({
        ...paths,
        grid: [
          [1, 1, 1],
          [1, 0, 1],
          [1, 1, 1],
        ],
      }),
    ).toEqual(['m', 'z']);
    expect(legalKeys(lcs)).toEqual(['d', 'u', 'l', 'm']);
    expect(legalKeys({ ...lcs, mode: 'edit' })).toEqual(['d', 'm']);
    expect(legalKeys(square)).toEqual(['m', 'z']);
    expect(legalKeys({ ...square, mode: 'minpath' })).toEqual(['u', 'l', 'm']);
    // Whatever a floor advertises, the canonical key is always among them.
    for (const level of LEVELS) {
      const keys = legalKeys(level);
      expect(keys.length, level.id).toBeGreaterThan(0);
      expect(keys, level.id).toContain('m');
    }
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((level) => level.id));
    expect(getLevel('gd-01')?.mode).toBe('paths');
  });
});

/** Every problem whose own arcade ladder is built on this engine. */
const WEAVE_PROBLEMS = Object.entries(PROBLEM_ARCADE_ENGINES)
  .filter(([, kind]) => kind === 'weave')
  .map(([pluginId]) => pluginId);

/** The letters a header may never print: the loom's own keys, plus the shell's. */
const BOUND_LETTERS = new Set<string>([...WEAVE_KEY_ORDER, 'r']);

describe('generated weave ladders', () => {
  it('routes at least one problem to this engine', () => {
    expect(WEAVE_PROBLEMS.length).toBeGreaterThan(0);
  });

  it.each(WEAVE_PROBLEMS)('%s: every floor is one this game can honestly teach', (pluginId) => {
    const seed = authoringProblemDojoSeed(pluginId);
    expect(seed, pluginId).toBeDefined();
    const levels = buildWeaveArcadeLevels(problemArcadeSpecFromSeed(seed!));
    expect(levels).toHaveLength(5);

    for (const level of levels) {
      const run = simulateCanonical(level);
      const keys = legalKeys(level);

      // A header is data the player reads; printing a control letter there shows
      // one glyph meaning two things — a row labelled `m` under an `m` button.
      for (const symbol of [...level.top, ...level.left]) {
        expect(BOUND_LETTERS.has(symbol), `${level.id} header “${symbol}”`).toBe(false);
      }

      if (level.mode === 'paths') {
        // A counting floor whose blocks wall the route off is a table of zeros:
        // "0 + 0" on every square, finishing on "0 routes".
        expect(readAnswer(level, run.state).value, `${level.id} routes`).toBeGreaterThan(0);
        // ...and both halves of the printed rule have to be on the floor.
        expect(usesZero(level), `${level.id} has a blocked square`).toBe(true);
        expect(keys, level.id).toEqual(['m', 'z']);
      }
      if (level.mode === 'square') expect(keys, level.id).toEqual(['m', 'z']);
      if (level.mode === 'minpath') expect(keys, level.id).toContain('m');
      if (level.mode === 'lcs' || level.mode === 'edit') {
        // The lesson describes a matching pair AND a mismatch, so the floor has
        // to hold one of each: `d` is the match key, `m` the mismatch key.
        expect(keys, `${level.id} matches`).toContain('d');
        expect(keys, `${level.id} mismatches`).toContain('m');
      }
    }
  });
});
