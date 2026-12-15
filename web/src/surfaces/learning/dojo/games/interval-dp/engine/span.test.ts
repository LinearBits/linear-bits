import { describe, expect, it } from 'vitest';
import { buildSpanArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/spanLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  answer,
  applyMove,
  branchesOf,
  cellCount,
  cellValue,
  createState,
  currentCell,
  dependsOn,
  isComplete,
  modeGoal,
  simulateCanonical,
  spanOf,
  walkOrder,
  type SpanCell,
  type SpanLevel,
  type SpanMove,
  type SpanState,
} from './span';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const mirror: SpanLevel = {
  id: 'test-lps',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'lps',
  text: 'baab',
  par: 99,
};

const gaps: SpanLevel = {
  id: 'test-insert',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'insert',
  text: 'abca',
  par: 99,
};

/** The key the textbook plays here: match, else the shorter span that wins. */
function canonicalMove(level: SpanLevel, state: SpanState, cell: SpanCell): SpanMove {
  if (level.text[cell.l] === level.text[cell.r]) return { kind: 'match' };
  return applyMove(level, state, { kind: 'dropLeftEnd' }).ok
    ? { kind: 'dropLeftEnd' }
    : { kind: 'dropRightEnd' };
}

/** Play the whole hall the honest way, one key per cell in the forced order. */
function walk(level: SpanLevel): SpanState {
  let state = createState(level);
  for (const cell of walkOrder(level.text.length)) {
    const played = applyMove(level, state, canonicalMove(level, state, cell));
    if (!played.ok) throw new Error(`walk blocked at ${cell.l},${cell.r}: ${played.reason}`);
    expect(played.cell).toEqual(cell);
    state = played.state;
  }
  return state;
}

/** Step the walk forward `count` cells the honest way. */
function advance(level: SpanLevel, count: number): SpanState {
  let state = createState(level);
  for (const cell of walkOrder(level.text.length).slice(0, count)) {
    const played = applyMove(level, state, canonicalMove(level, state, cell));
    if (!played.ok) throw new Error('setup walk failed');
    state = played.state;
  }
  return state;
}

/** How each kind of cell shows up in a hall — the shape the copy claims. */
function census(level: SpanLevel): { matched: number; tied: number; decided: number } {
  let state = createState(level);
  let matched = 0;
  let tied = 0;
  let decided = 0;
  for (const cell of walkOrder(level.text.length)) {
    if (level.text[cell.l] === level.text[cell.r]) {
      matched += 1;
    } else if (
      applyMove(level, state, { kind: 'dropLeftEnd' }).ok &&
      applyMove(level, state, { kind: 'dropRightEnd' }).ok
    ) {
      tied += 1;
    } else {
      decided += 1;
    }
    const played = applyMove(level, state, canonicalMove(level, state, cell));
    if (!played.ok) throw new Error('census walk failed');
    state = played.state;
  }
  return { matched, tied, decided };
}

describe('span engine', () => {
  it('pre-fills span one and walks the rest by increasing span', () => {
    const state = createState(mirror);
    expect(cellValue(state, 0, 0)).toBe(1);
    expect(cellValue(state, 0, 1)).toBeNull();
    expect(cellCount(mirror)).toBe(6);
    // Span two first, then three, then the full width — never row by row.
    expect(walkOrder(4).map((cell) => [cell.l, cell.r])).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 2],
      [1, 3],
      [0, 3],
    ]);
    expect(currentCell(mirror, state)).toEqual({ l: 0, r: 1 });
    expect(spanOf({ l: 0, r: 3 })).toBe(4);
  });

  it('starts the insert base case at zero, not one', () => {
    expect(cellValue(createState(gaps), 2, 2)).toBe(0);
    expect(modeGoal('insert')).toBe('insertions to a palindrome');
  });

  it('walks a matching pair inward and a mismatch sideways', () => {
    const state = walk(mirror);
    expect(isComplete(state)).toBe(true);
    // "aa" in the middle is worth two; "baab" wraps it with a matching pair.
    expect(cellValue(state, 1, 2)).toBe(2);
    expect(cellValue(state, 0, 1)).toBe(1);
    expect(answer(mirror, state)).toBe(4);
  });

  it('counts insertions with min instead of max', () => {
    const state = walk(gaps);
    expect(cellValue(state, 0, 2)).toBe(2);
    // "abca" becomes "abcba" — the matching a…a at the ends costs nothing.
    expect(answer(gaps, state)).toBe(1);
  });

  it('names every shorter span the current cell stands on', () => {
    const state = createState(mirror);
    // A span-two cell has nothing tucked inside it, so only two neighbours.
    expect(dependsOn(mirror, state)).toEqual([
      { l: 1, r: 1 },
      { l: 0, r: 0 },
    ]);
    expect(dependsOn(mirror, advance(mirror, 5))).toEqual([
      { l: 1, r: 3 },
      { l: 0, r: 2 },
      { l: 1, r: 2 },
    ]);
  });

  it('tells the two shorter spans apart by where the board draws them', () => {
    // h is the cell one column LEFT (the right end dropped); j is the cell one
    // row BELOW (the left end dropped). The keys are bound to that geometry.
    expect(branchesOf({ l: 0, r: 3 })).toEqual({
      dropLeftEnd: { l: 1, r: 3 },
      dropRightEnd: { l: 0, r: 2 },
      inner: { l: 1, r: 2 },
    });
    expect(branchesOf({ l: 2, r: 3 }).inner).toBeNull();
  });

  it('refuses a match claim when the ends differ, and says which letters', () => {
    const state = createState(mirror);
    expect(applyMove(mirror, state, { kind: 'match' })).toEqual({
      ok: false,
      reason: 'endsDiffer',
      left: 'b',
      right: 'a',
    });
  });

  it('refuses either shorter span when the ends are the same letter', () => {
    const state = advance(mirror, 1);
    expect(currentCell(mirror, state)).toEqual({ l: 1, r: 2 });
    expect(applyMove(mirror, state, { kind: 'dropLeftEnd' })).toEqual({
      ok: false,
      reason: 'endsMatch',
      left: 'a',
      right: 'a',
    });
    expect(applyMove(mirror, state, { kind: 'dropRightEnd' })).toEqual({
      ok: false,
      reason: 'endsMatch',
      left: 'a',
      right: 'a',
    });
  });

  it('makes the player name which shorter span carries, and refuses the loser', () => {
    // "abacc": at dp[0][3] the ends are "a" and "c", dp[1][3] holds 1 and
    // dp[0][2] holds 3 — so the max is a real choice, not a formality.
    const level: SpanLevel = { ...mirror, text: 'abacc' };
    const state = advance(level, 7);
    expect(currentCell(level, state)).toEqual({ l: 0, r: 3 });
    expect(cellValue(state, 1, 3)).toBe(1);
    expect(cellValue(state, 0, 2)).toBe(3);
    expect(applyMove(level, state, { kind: 'dropLeftEnd' })).toEqual({
      ok: false,
      reason: 'shorterSpanLoses',
      picked: { l: 1, r: 3 },
      pickedValue: 1,
      winner: { l: 0, r: 2 },
      winnerValue: 3,
    });
    const played = applyMove(level, state, { kind: 'dropRightEnd' });
    if (!played.ok) throw new Error('the longer shorter span must be accepted');
    expect(played.value).toBe(3);
    expect(played.took).toEqual({ l: 0, r: 2 });
    expect(played.tied).toBe(false);
  });

  it('turns the choice around in insert mode: the cheaper span wins, plus one', () => {
    // "aabb" at dp[0][2]: dp[1][2] costs 1 and dp[0][1] costs 0, so the
    // insertion is charged on top of the cheaper one — min, never max.
    const level: SpanLevel = { ...gaps, text: 'aabb' };
    const state = advance(level, 3);
    expect(currentCell(level, state)).toEqual({ l: 0, r: 2 });
    expect(cellValue(state, 1, 2)).toBe(1);
    expect(cellValue(state, 0, 1)).toBe(0);
    expect(applyMove(level, state, { kind: 'dropLeftEnd' })).toEqual({
      ok: false,
      reason: 'shorterSpanLoses',
      picked: { l: 1, r: 2 },
      pickedValue: 1,
      winner: { l: 0, r: 1 },
      winnerValue: 0,
    });
    const played = applyMove(level, state, { kind: 'dropRightEnd' });
    if (!played.ok) throw new Error('the cheaper shorter span must be accepted');
    expect(played.value).toBe(1);
    expect(played.took).toEqual({ l: 0, r: 1 });
  });

  it('accepts either shorter span when the two hold the same number', () => {
    // dp[0][1] of "baab": both span-one cells hold 1, so neither key misreads.
    const state = createState(mirror);
    for (const kind of ['dropLeftEnd', 'dropRightEnd'] as const) {
      const played = applyMove(mirror, state, { kind });
      if (!played.ok) throw new Error(`${kind} must be legal on a tie`);
      expect(played.tied).toBe(true);
      expect(played.value).toBe(1);
    }
  });

  it('refuses any key once the widest arch stands', () => {
    const state = walk(mirror);
    expect(applyMove(mirror, state, { kind: 'match' })).toEqual({ ok: false, reason: 'done' });
    expect(applyMove(mirror, state, { kind: 'dropLeftEnd' })).toEqual({
      ok: false,
      reason: 'done',
    });
    expect(applyMove(mirror, state, { kind: 'dropRightEnd' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it('never mutates the hall on a refused key, whichever key it was', () => {
    const state = createState(mirror);
    const before = JSON.parse(JSON.stringify(state)) as SpanState;
    expect(applyMove(mirror, state, { kind: 'match' }).ok).toBe(false);
    expect(state).toEqual(before);
    expect(state.at).toBe(0);
    expect(currentCell(mirror, state)).toEqual({ l: 0, r: 1 });

    // The same has to hold for the branch the recurrence rejects: a losing
    // shorter span is a misread of the table, never a write.
    const level: SpanLevel = { ...mirror, text: 'abacc' };
    const decided = advance(level, 7);
    const snapshot = JSON.parse(JSON.stringify(decided)) as SpanState;
    expect(applyMove(level, decided, { kind: 'dropLeftEnd' }).ok).toBe(false);
    expect(decided).toEqual(snapshot);
    expect(currentCell(level, decided)).toEqual({ l: 0, r: 3 });
  });

  it('is complete only after the full-width cell is written', () => {
    let state = createState(mirror);
    for (const cell of walkOrder(mirror.text.length)) {
      expect(isComplete(state)).toBe(false);
      const played = applyMove(mirror, state, canonicalMove(mirror, state, cell));
      if (!played.ok) throw new Error('walk failed');
      state = played.state;
    }
    expect(isComplete(state)).toBe(true);
    expect(answer(mirror, state)).not.toBeNull();
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: the canonical walk settles at par',
    (_id, level) => {
      const run = simulateCanonical(level);
      expect(run.actions).toBe(level.par);
      expect(isComplete(run.state)).toBe(true);
      // Par is the upper triangle above the diagonal, and nothing else.
      const size = level.text.length;
      expect(level.par).toBe((size * (size - 1)) / 2);
      expect(answer(level, run.state)).not.toBeNull();
    },
  );

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: drills both branches, never only half of one',
    (_id, level) => {
      const counts = census(level);
      expect(counts.matched).toBeGreaterThan(0);
      expect(counts.tied + counts.decided).toBeGreaterThan(0);
    },
  );

  it('leaves a real choice on the two levels that teach the mismatch branch', () => {
    // A hall whose every mismatch ties would accept both keys everywhere, so
    // the max (iv-02) and the min (iv-04) would never once be exercised.
    expect(census(getLevel('iv-02')!).decided).toBeGreaterThan(0);
    expect(census(getLevel('iv-04')!).decided).toBeGreaterThan(0);
    expect(census(getLevel('iv-05')!).decided).toBeGreaterThan(0);
  });

  it('authors five levels on the interval-dp prefix', () => {
    expect(LEVELS).toHaveLength(5);
    expect(LEVEL_IDS).toEqual(LEVELS.map((level) => level.id));
    expect(LEVEL_IDS.every((id) => id.startsWith('iv-'))).toBe(true);
    expect(getLevel('iv-01')?.mode).toBe('lps');
    expect(getLevel('iv-03')?.mode).toBe('insert');
  });

  it('never binds a control key to a letter the halls use as data', () => {
    const controls = new Set(['=', 'e', 'h', 'j']);
    for (const level of LEVELS) {
      for (const letter of level.text) expect(controls.has(letter)).toBe(false);
    }
  });
});

const TRAINING = {
  statement: 'STATEMENT-LINE about this problem.',
  invariant: 'INVARIANT-LINE about this problem.',
  guardrail: 'GUARDRAIL-LINE about this problem.',
  proof: 'PROOF-LINE about this problem.',
};

function spec(over: Partial<ProblemArcadeSpec>): ProblemArcadeSpec {
  return {
    pluginId: 'probe-problem',
    title: 'Longest Palindromic Subsequence',
    difficulty: 'Medium',
    pattern: 'Interval dynamic programming',
    nextMove: 'For it, Interval DP palindromic subsequence; matching ends add 2 to the inside.',
    ...TRAINING,
    ...over,
  };
}

/** The mechanic sentence the slot itself contributes, without the problem line. */
function mechanicOf(level: SpanLevel, line: string): string {
  expect(level.lesson.endsWith(line)).toBe(true);
  return level.lesson.slice(0, level.lesson.length - line.length).trim();
}

describe('span arcade ladder', () => {
  it('keeps a palindromic-subsequence problem in its own hall, bar one contrast', () => {
    const levels = buildSpanArcadeLevels(spec({}));
    expect(levels.map((level) => level.mode)).toEqual(['lps', 'lps', 'lps', 'insert', 'lps']);
  });

  it('turns the ladder over for a problem that really is about insertions', () => {
    const levels = buildSpanArcadeLevels(
      spec({
        pluginId: 'min-insertions',
        title: 'Minimum Insertions to Form a Palindrome',
        pattern: 'DP palindrome',
        statement: 'Find the minimum insertions to form a palindrome.',
        nextMove: 'For it, LPS interval DP; match -> +2 inside, else max(drop end); n-dp[0][n-1].',
      }),
    );
    expect(levels.map((level) => level.mode)).toEqual([
      'insert',
      'insert',
      'insert',
      'lps',
      'insert',
    ]);
  });

  it('keeps a fixed recurrence off generated boards', () => {
    // The insertions problem solves itself through LPS. Its recipe line used
    // to land inside an insert level and contradict that level mid-sentence.
    const recipe = 'For it, LPS interval DP; match -> +2 inside, else max(drop end); n-dp[0][n-1].';
    const levels = buildSpanArcadeLevels(
      spec({
        pluginId: 'min-insertions',
        title: 'Minimum Insertions to Form a Palindrome',
        pattern: 'DP palindrome',
        statement: 'Find the minimum insertions to form a palindrome.',
        nextMove: recipe,
      }),
    );
    // A fixed recurrence describes one recalled board. Generated levels keep
    // their own mechanic, so that sentence never lands on the wrong mode.
    expect(levels.some((level) => level.lesson.includes(recipe))).toBe(false);
  });

  it('states the law each level actually runs, and never the other one', () => {
    const lines = [
      TRAINING.statement,
      TRAINING.invariant,
      'The pattern is Interval dynamic programming.',
      TRAINING.guardrail,
      TRAINING.proof,
    ];
    const levels = buildSpanArcadeLevels(spec({}));
    for (const level of levels) {
      const mechanic = mechanicOf(
        level,
        lines.find((line) => level.lesson.endsWith(line))!,
      ).toLowerCase();
      if (level.mode === 'lps') expect(mechanic).not.toContain('insertion');
      else expect(mechanic).not.toContain('add two');
      expect(level.lesson.length).toBeGreaterThan(40);
    }
  });

  it('builds the same ladder twice from one spec', () => {
    expect(buildSpanArcadeLevels(spec({}))).toEqual(buildSpanArcadeLevels(spec({})));
  });

  it('never draws a hall that can only drill one branch', () => {
    // An all-one-letter draw used to be reachable (about seven boards in a
    // thousand), and no par window could reject it: par is a pure function of
    // the width. Such a hall makes its own mechanic line false for the whole
    // level, so the draw itself is now cut.
    const difficulties = ['Easy', 'Medium', 'Hard'] as const;
    let checked = 0;
    for (let index = 0; index < 500; index += 1) {
      for (const difficulty of difficulties) {
        const levels = buildSpanArcadeLevels(
          spec({ pluginId: `fuzz-${index}`, difficulty, title: 'Fuzz Hall' }),
        );
        for (const level of levels) {
          const counts = census(level);
          expect(counts.matched, `${level.id} of fuzz-${index} ${difficulty}`).toBeGreaterThan(0);
          expect(
            counts.tied + counts.decided,
            `${level.id} of fuzz-${index} ${difficulty}`,
          ).toBeGreaterThan(0);
          expect(level.par).toBe(simulateCanonical(level).actions);
          expect(level.par).toBeGreaterThanOrEqual(3);
          expect(level.par).toBeLessThanOrEqual(30);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(7500);
  });
});
