import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  encodedTray,
  isComplete,
  mirrorPair,
  nextTile,
  simulateCanonical,
  type PressLevel,
  type PressState,
} from './press';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: PressLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  ops: [
    { kind: 'rle', text: 'aab' },
    { kind: 'mirror', text: 'aba' },
  ],
  par: 99,
};

function must(state: PressState, move: Parameters<typeof applyMove>[2]): PressState {
  const result = applyMove(level, state, move);
  if (!result.ok) throw new Error(`move refused: ${result.reason}`);
  return result.state;
}

describe('press engine', () => {
  it('auto-opens the first run and faces one tile at a time', () => {
    const state = createState(level);
    expect(state.run).toEqual({ char: 'a', count: 1 });
    expect(state.cursor).toBe(1);
    expect(currentOp(level, state)?.text).toBe('aab');
    expect(nextTile(level, state)).toBe('a');
  });

  it('refuses to absorb across a run boundary and names the tile ahead', () => {
    const state = must(createState(level), { kind: 'absorb' });
    expect(state.run).toEqual({ char: 'a', count: 2 });
    expect(applyMove(level, state, { kind: 'absorb' })).toEqual({
      ok: false,
      reason: 'runBoundary',
      expected: 'b',
    });
  });

  it('refuses to stamp mid-run — that would split the run', () => {
    expect(applyMove(level, createState(level), { kind: 'settle' })).toEqual({
      ok: false,
      reason: 'splitRun',
      expected: 'a',
    });
  });

  it('refuses pointer keys during a stamping op', () => {
    expect(applyMove(level, createState(level), { kind: 'match' })).toEqual({
      ok: false,
      reason: 'noPointers',
    });
    expect(applyMove(level, createState(level), { kind: 'mismatch' })).toEqual({
      ok: false,
      reason: 'noPointers',
    });
  });

  it('stamps at the boundary, auto-opens the next run, and refuses to absorb past the end', () => {
    let state = must(createState(level), { kind: 'absorb' });
    const stamped = applyMove(level, state, { kind: 'settle' });
    expect(stamped.ok && stamped.stamped).toEqual({ char: 'a', count: 2 });
    if (!stamped.ok) return;
    state = stamped.state;
    expect(state.run).toEqual({ char: 'b', count: 1 });
    expect(nextTile(level, state)).toBeNull();
    expect(applyMove(level, state, { kind: 'absorb' })).toEqual({ ok: false, reason: 'pastEnd' });
    state = must(state, { kind: 'settle' });
    expect(state.opAt).toBe(1);
    expect(encodedTray(state)).toBe('a2 b1');
  });

  it('walks a mirror op with two pointers and claims only once they meet', () => {
    // Clear the rle op the honest way, then work the mirror.
    let state = createState(level);
    for (const move of [
      { kind: 'absorb' } as const,
      { kind: 'settle' } as const,
      { kind: 'settle' } as const,
    ]) {
      state = must(state, move);
    }
    expect(mirrorPair(level, state)).toEqual({ left: 'a', right: 'a' });
    expect(applyMove(level, state, { kind: 'absorb' })).toEqual({ ok: false, reason: 'noCursor' });
    expect(applyMove(level, state, { kind: 'settle' })).toEqual({
      ok: false,
      reason: 'stillChecking',
      expected: 'a',
    });
    expect(applyMove(level, state, { kind: 'mismatch' })).toEqual({
      ok: false,
      reason: 'reallyEqual',
      expected: 'a',
    });
    state = must(state, { kind: 'match' });
    // The pointers met on the centre tile: no pair left to match or break.
    expect(mirrorPair(level, state)).toBeNull();
    expect(applyMove(level, state, { kind: 'match' })).toEqual({ ok: false, reason: 'crossed' });
    expect(applyMove(level, state, { kind: 'mismatch' })).toEqual({ ok: false, reason: 'crossed' });
    const claimed = applyMove(level, state, { kind: 'settle' });
    expect(claimed.ok && claimed.verdict).toBe('mirror');
    if (!claimed.ok) return;
    expect(isComplete(claimed.state)).toBe(true);
    expect(claimed.state.verdicts).toEqual(['mirror']);
    expect(applyMove(level, claimed.state, { kind: 'settle' })).toEqual({
      ok: false,
      reason: 'done',
    });
  });

  it('records a broken mirror the moment one pair differs', () => {
    const broken: PressLevel = { ...level, ops: [{ kind: 'mirror', text: 'ab' }] };
    const state = createState(broken);
    expect(applyMove(broken, state, { kind: 'match' })).toEqual({
      ok: false,
      reason: 'notEqual',
      expected: 'b',
    });
    const settled = applyMove(broken, state, { kind: 'mismatch' });
    expect(settled.ok && settled.verdict).toBe('broken');
    if (!settled.ok) return;
    expect(isComplete(settled.state)).toBe(true);
    expect(settled.state.verdicts).toEqual(['broken']);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical pass settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      // The tray must re-expand to exactly the text of every rle op.
      const expanded = run.state.tray.map((stamp) => stamp.char.repeat(stamp.count)).join('');
      const rleText = lv.ops
        .filter((op) => op.kind === 'rle')
        .map((op) => op.text)
        .join('');
      expect(expanded).toBe(rleText);
      expect(run.state.verdicts).toHaveLength(lv.ops.filter((op) => op.kind === 'mirror').length);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('lp-01')?.ops).toHaveLength(1);
  });
});
