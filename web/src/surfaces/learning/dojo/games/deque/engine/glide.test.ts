import { describe, expect, it } from 'vitest';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { buildGlideArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/glideLevels';
import { buildProblemDojoTrainingModel } from '@/content/dojo/problem/problemDojoTraining';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  expiryPending,
  isComplete,
  nextMove,
  popPending,
  simulateCanonical,
  windowMaxima,
  windowStart,
  type GlideLevel,
  type GlideMoveKind,
  type GlideState,
} from './glide';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** Same filter arcade lessons use so a fixed Recall sentence cannot reach a generated board. */
const FIXED_RECALL_CASE = /\d|["“”]|\[[^\]]+\]|→/;

function boardSafeTrainingLine(line: string): string {
  return line
    .split(/(?<=\.)\s+/)
    .filter((sentence) => sentence.trim().length > 0 && !FIXED_RECALL_CASE.test(sentence))
    .join(' ');
}

/** [4, 4, 2, 5] with a width-2 window: one tie, one expiry, one clean pop. */
const level: GlideLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  values: [4, 4, 2, 5],
  width: 2,
  par: 99,
};

/** Play a list of moves, failing loudly on the first one the engine refuses. */
function walk(lv: GlideLevel, from: GlideState, kinds: GlideMoveKind[]): GlideState {
  let state = from;
  for (const kind of kinds) {
    const result = applyMove(lv, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

describe('glide engine', () => {
  it('starts on the first index with an empty deque', () => {
    const state = createState(level);
    expect(state.at).toBe(0);
    expect(state.phase).toBe('admit');
    expect(state.deque).toEqual([]);
    expect(state.answers).toEqual([]);
    expect(isComplete(state)).toBe(false);
    expect(nextMove(level, state)).toBe('admit');
    expect(windowStart(level, state)).toBe(-1);
  });

  it('runs the whole sweep by hand and reports every window maximum', () => {
    let state = createState(level);
    // index 0: nothing to clear, admit, and the window is not full yet.
    state = walk(level, state, ['admit']);
    expect(state.at).toBe(1);
    expect(state.deque).toEqual([0]);
    // index 1: 4 <= 4, so the equal back goes; then admit and report.
    expect(popPending(level, state)).toBe(true);
    state = walk(level, state, ['pop', 'admit']);
    expect(state.deque).toEqual([1]);
    expect(state.phase).toBe('settle');
    state = walk(level, state, ['report']);
    expect(state.answers).toEqual([4]);
    // index 2: 2 is smaller, so it queues behind; index 1 is still in window.
    state = walk(level, state, ['admit']);
    expect(state.deque).toEqual([1, 2]);
    expect(expiryPending(level, state)).toBe(false);
    state = walk(level, state, ['report']);
    expect(state.answers).toEqual([4, 4]);
    // index 3: 5 clears the whole deque, then index 3 leads its own window.
    state = walk(level, state, ['pop', 'pop', 'admit']);
    expect(state.deque).toEqual([3]);
    state = walk(level, state, ['report']);
    expect(state.answers).toEqual([4, 4, 5]);
    expect(isComplete(state)).toBe(true);
    expect(state.answers).toEqual(windowMaxima(level));
  });

  it('refuses a pop while the back still outranks the newcomer', () => {
    const state = walk(level, createState(level), ['admit', 'pop', 'admit', 'report']);
    // index 2 holds 2; the back holds 4 and can lead a window after this one.
    expect(state.at).toBe(2);
    expect(applyMove(level, state, { kind: 'pop' })).toEqual({
      ok: false,
      reason: 'backIsBigger',
    });
  });

  it('refuses a pop with nothing queued, and an admit with a droppable back', () => {
    const start = createState(level);
    expect(applyMove(level, start, { kind: 'pop' })).toEqual({ ok: false, reason: 'dequeEmpty' });
    const second = walk(level, start, ['admit']);
    expect(applyMove(level, second, { kind: 'admit' })).toEqual({ ok: false, reason: 'popFirst' });
    expect(applyMove(level, second, { kind: 'expire' })).toEqual({ ok: false, reason: 'popFirst' });
    expect(applyMove(level, second, { kind: 'report' })).toEqual({ ok: false, reason: 'popFirst' });
  });

  it('refuses everything downstream until the incoming index is admitted', () => {
    const start = createState(level);
    expect(applyMove(level, start, { kind: 'expire' })).toEqual({
      ok: false,
      reason: 'admitFirst',
    });
    // The window is checked before the ordering, so index 0 says so plainly.
    expect(applyMove(level, start, { kind: 'report' })).toEqual({
      ok: false,
      reason: 'windowNotFull',
    });
    // dq-01 never pops, so index 2 reaches a full window with a clean back: the
    // only thing standing between it and a report is its own admission.
    const falling = LEVELS[0]!;
    const waiting = walk(falling, createState(falling), ['admit', 'admit']);
    expect(waiting.at).toBe(2);
    expect(popPending(falling, waiting)).toBe(false);
    expect(applyMove(falling, waiting, { kind: 'report' })).toEqual({
      ok: false,
      reason: 'admitFirst',
    });
  });

  it('refuses a second admit and a late pop once the index is in', () => {
    const settled = walk(level, createState(level), ['admit', 'pop', 'admit']);
    expect(settled.phase).toBe('settle');
    expect(applyMove(level, settled, { kind: 'admit' })).toEqual({
      ok: false,
      reason: 'alreadyIn',
    });
    expect(applyMove(level, settled, { kind: 'pop' })).toEqual({ ok: false, reason: 'popDone' });
  });

  it('refuses an expiry while the front is still inside the window', () => {
    const settled = walk(level, createState(level), ['admit', 'pop', 'admit']);
    expect(applyMove(level, settled, { kind: 'expire' })).toEqual({
      ok: false,
      reason: 'frontIsFresh',
    });
  });

  it('refuses a report while the front has already slid out', () => {
    // dq-01 falls the whole way, so index 3 reaches settle with a stale front.
    const falling = LEVELS[0]!;
    const state = walk(falling, createState(falling), [
      'admit',
      'admit',
      'admit',
      'report',
      'admit',
    ]);
    expect(state.at).toBe(3);
    expect(expiryPending(falling, state)).toBe(true);
    expect(applyMove(falling, state, { kind: 'report' })).toEqual({
      ok: false,
      reason: 'expireFirst',
    });
    const expired = walk(falling, state, ['expire']);
    expect(expired.left).toEqual({ index: 0, reason: 'expired' });
    expect(expired.deque[0]).toBe(1);
  });

  it('refuses every move once the sweep is done', () => {
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    for (const kind of ['pop', 'admit', 'expire', 'report'] as GlideMoveKind[]) {
      expect(applyMove(level, run.state, { kind })).toEqual({ ok: false, reason: 'done' });
    }
    expect(nextMove(level, run.state)).toBeNull();
  });

  it('never mutates the board on a refused move', () => {
    const state = walk(level, createState(level), ['admit']);
    const before = JSON.stringify(state);
    for (const kind of ['admit', 'expire', 'report'] as GlideMoveKind[]) {
      expect(applyMove(level, state, { kind }).ok).toBe(false);
    }
    expect(JSON.stringify(state)).toBe(before);
    const settled = walk(level, state, ['pop', 'admit']);
    const settledBefore = JSON.stringify(settled);
    for (const kind of ['pop', 'admit', 'expire'] as GlideMoveKind[]) {
      expect(applyMove(level, settled, { kind }).ok).toBe(false);
    }
    expect(JSON.stringify(settled)).toBe(settledBefore);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical sweep settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      // The deque answers exactly what a scan of every window would answer.
      expect(run.state.answers).toEqual(windowMaxima(lv));
      expect(run.state.answers).toHaveLength(lv.values.length - lv.width + 1);
      expect(lv.width).toBeLessThan(lv.values.length);
      // Nothing stale survives: the deque ends inside the last window, falling.
      const tail = [...run.state.deque];
      expect(tail[0]).toBeGreaterThanOrEqual(lv.values.length - lv.width);
      for (let i = 1; i < tail.length; i += 1) {
        expect(lv.values[tail[i - 1]!]!).toBeGreaterThan(lv.values[tail[i]!]!);
      }
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('dq-01')?.width).toBe(3);
  });
});

interface CanonicalTally {
  pop: number;
  admit: number;
  expire: number;
  report: number;
  /** Pops where the back held exactly the arriving value — the tie eviction. */
  tiePops: number;
}

/** Replay the textbook sweep and count what the player would actually press. */
function tally(level: GlideLevel): CanonicalTally {
  const counts: CanonicalTally = { pop: 0, admit: 0, expire: 0, report: 0, tiePops: 0 };
  let state = createState(level);
  for (let guard = 0; guard <= level.values.length * 4 + 8 && !isComplete(state); guard += 1) {
    const kind = nextMove(level, state);
    if (!kind) break;
    const back = state.deque[state.deque.length - 1];
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`${level.id}: canonical sweep blocked on ${result.reason}`);
    if (kind === 'pop' && level.values[back!] === level.values[state.at]) counts.tiePops += 1;
    counts[kind] += 1;
    state = result.state;
  }
  return counts;
}

/**
 * The two problems routed to Glide Path today are Medium, so a bug that only
 * shows up on an Easy or a Hard runway would ship unseen. These stand-in specs
 * sweep the whole space the generator can draw from instead — and their five
 * training lines are the REAL ones, run through the same classifier and family
 * template a shipped seed goes through, so the ladder is checked against the
 * copy a Glide Path problem actually carries. Hand-writing them here instead
 * would pass whatever the family said about these problems, which is how the
 * window-summary and stack invariants reached these lessons in the first place.
 */
function stubSpec(index: number, difficulty: ProblemArcadeSpec['difficulty']): ProblemArcadeSpec {
  const training = buildProblemDojoTrainingModel(
    {
      id: `glide-shape-probe-${index}`,
      title: `Probe ${index}`,
      // The structural tags these problems really carry, and which used to win.
      tags: ['stack', 'queue'],
      summary: `Probe ${index}: decreasing deque of indices; the front holds the window max.`,
      pattern: 'Monotonic decreasing deque',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(k)',
    },
    {
      pattern: 'Monotonic decreasing deque',
      recipe: 'pop smaller tail; drop front if out of window; record at i>=k-1',
    },
  );
  expect(training.family, `glide-shape-probe-${index}`).toBe('monotonic-deque');
  return {
    pluginId: `glide-shape-probe-${index}`,
    title: `Probe ${index}`,
    difficulty,
    pattern: training.pattern,
    statement: training.statement,
    invariant: training.invariant,
    nextMove: training.nextMove,
    guardrail: training.guardrail,
    proof: training.proof,
  };
}

const DIFFICULTIES: ProblemArcadeSpec['difficulty'][] = ['Easy', 'Medium', 'Hard'];
const PROBE_LADDERS = Array.from({ length: 120 }, (_, index) => index).flatMap((index) =>
  DIFFICULTIES.map((difficulty) => {
    const spec = stubSpec(index, difficulty);
    return { spec, levels: buildGlideArcadeLevels(spec) };
  }),
);

describe('generated glide ladders', () => {
  it('answers every window correctly and settles on the par it advertises', () => {
    for (const { spec, levels } of PROBE_LADDERS) {
      for (const level of levels) {
        const run = simulateCanonical(level);
        const where = `${spec.pluginId}/${spec.difficulty}/${level.id}`;
        expect(run.actions, where).toBe(level.par);
        expect(isComplete(run.state), where).toBe(true);
        expect(run.state.answers, where).toEqual(windowMaxima(level));
        expect(level.width, where).toBeLessThan(level.values.length);
        expect(level.par, where).toBeGreaterThanOrEqual(3);
        expect(level.par, where).toBeLessThanOrEqual(30);
      }
      // Same problem, same runway — the ladder is that problem's identity.
      expect(buildGlideArcadeLevels(spec), spec.pluginId).toEqual(levels);
    }
  });

  it('never ships a board whose windows all answer the same number', () => {
    // A constant maxima row is a level that asks nothing: the answer is fixed
    // before the first key. Every rung, on every runway it can draw, moves.
    for (const { spec, levels } of PROBE_LADDERS) {
      for (const level of levels) {
        const answers = new Set(windowMaxima(level));
        expect(answers.size, `${spec.pluginId}/${spec.difficulty}/${level.id}`).toBeGreaterThan(1);
      }
    }
  });

  it('runs the shape each rung claims to teach', () => {
    for (const { spec, levels } of PROBE_LADDERS) {
      const where = (index: number): string =>
        `${spec.pluginId}/${spec.difficulty}/${levels[index]!.id}`;
      const counts = levels.map(tally);
      // Rung 1 falls the whole way: nothing is ever evicted from the back.
      expect(counts[0]!.pop, where(0)).toBe(0);
      expect(counts[0]!.expire, where(0)).toBeGreaterThan(0);
      expect(levels[0]!.values.every((value, i, all) => i === 0 || value < all[i - 1]!)).toBe(true);
      // Rung 2 rises the whole way: every arrival clears the queue behind it,
      // so no front ever survives long enough to slide out.
      expect(counts[1]!.pop, where(1)).toBeGreaterThan(0);
      expect(counts[1]!.expire, where(1)).toBe(0);
      expect(levels[1]!.values.every((value, i, all) => i === 0 || value > all[i - 1]!)).toBe(true);
      // Rung 3 is that same falling run with one swap: exactly one pop, and
      // every other departure is the window sliding past a stranded front.
      expect(counts[2]!.pop, where(2)).toBe(1);
      expect(counts[2]!.expire, where(2)).toBeGreaterThan(0);
      // Rung 4 is about ties, so a tie eviction has to be played — and its
      // three values have to be three answers, not one repeated six times.
      expect(new Set(levels[3]!.values).size, where(3)).toBe(3);
      expect(counts[3]!.tiePops, where(3)).toBeGreaterThan(0);
      expect(counts[3]!.expire, where(3)).toBeGreaterThan(0);
      expect(new Set(windowMaxima(levels[3]!)).size, where(3)).toBe(3);
      // Rung 5 is the long glide, so every key it teaches is pressed on it.
      expect(counts[4]!.pop, where(4)).toBeGreaterThan(0);
      expect(counts[4]!.expire, where(4)).toBeGreaterThan(0);
      expect(counts[4]!.report, where(4)).toBeGreaterThan(0);
      expect(counts[4]!.admit, where(4)).toBe(levels[4]!.values.length);
    }
  });

  it('teaches the deque’s own contract, never a window summary or a stack', () => {
    for (const { spec, levels } of PROBE_LADDERS) {
      for (const level of levels) {
        const where = `${spec.pluginId}/${spec.difficulty}/${level.id}`;
        // The two families that used to claim these problems, by the phrase
        // each one puts on the board: a deque keeps neither.
        expect(level.lesson, where).not.toContain('stack');
        expect(level.lesson, where).not.toContain('running count');
        expect(level.lesson.length, where).toBeGreaterThan(40);
      }
      // Statement, proof, and title are board-general. Invariant and guardrail
      // drop sentences that cite a fixed Recall case (a digit, quote, or
      // diagram). nextMove is that case, so it never reaches a generated rung.
      const lessons = levels.map((level) => level.lesson).join(' ');
      expect(lessons, spec.pluginId).toContain(spec.statement);
      const invariant = boardSafeTrainingLine(spec.invariant);
      const guardrail = boardSafeTrainingLine(spec.guardrail);
      if (invariant) expect(lessons, spec.pluginId).toContain(invariant);
      if (guardrail) expect(lessons, spec.pluginId).toContain(guardrail);
      for (const sentence of `${spec.invariant} ${spec.guardrail} ${spec.nextMove}`.split(
        /(?<=\.)\s+/,
      )) {
        if (!FIXED_RECALL_CASE.test(sentence)) continue;
        if (spec.statement.includes(sentence) || spec.proof.includes(sentence)) continue;
        expect(lessons, spec.pluginId).not.toContain(sentence);
      }
      expect(lessons, spec.pluginId).toContain(`The pattern is ${spec.pattern}.`);
      expect(lessons, spec.pluginId).toContain(spec.proof);
      expect(lessons, spec.pluginId).toContain(spec.title);
    }
  });
});
