import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  arrival,
  canonicalMove,
  createState,
  expectedAnswers,
  formatMedian,
  heapsHold,
  highRoot,
  isComplete,
  lowRoot,
  orderingHolds,
  owedCross,
  rankOps,
  rankReadsCovered,
  simulateCanonical,
  type SeesawLevel,
  type SeesawMove,
  type SeesawOp,
  type SeesawState,
} from './seesaw';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const num = (value: number): SeesawOp => ({
  kind: 'add',
  chip: { label: String(value), key: value },
});
const read: SeesawOp = { kind: 'read' };

const compare: SeesawLevel = {
  id: 'test-compare',
  title: 't',
  objective: 'o',
  lesson: 'l',
  policy: 'compare',
  ops: [num(5), num(2), read, num(8), read],
  par: 7,
};

const lowFirst: SeesawLevel = { ...compare, id: 'test-low-first', policy: 'lowFirst' };

const rank: SeesawLevel = {
  id: 'test-rank',
  title: 't',
  objective: 'o',
  lesson: 'l',
  policy: 'rank',
  ops: rankOps([
    { name: 'Aster', score: 40 },
    { name: 'Birch', score: 75 },
    'read',
    { name: 'Cedar', score: 75 },
    'read',
  ]),
  par: 9,
};

function walk(level: SeesawLevel, moves: SeesawMove['kind'][], from?: SeesawState): SeesawState {
  let state = from ?? createState(level);
  for (const kind of moves) {
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refusal(level: SeesawLevel, state: SeesawState, kind: SeesawMove['kind']) {
  const result = applyMove(level, state, { kind });
  if (result.ok) throw new Error(`${kind} was accepted`);
  return result;
}

describe('seesaw engine — compare policy', () => {
  it('seats a chip at most the left root on the left and the rest on the right', () => {
    let state = walk(compare, ['pushLow']);
    expect(lowRoot(state)?.key).toBe(5);
    expect(arrival(compare, state)?.key).toBe(2);
    state = walk(compare, ['pushLow'], state);
    expect(state.low.map((chip) => chip.key)).toEqual([5, 2]);
    expect(owedCross(compare, state)).toBe('crossRight');
  });

  it('refuses a chip on the side that breaks the ordering, naming the root it lost to', () => {
    const state = walk(compare, ['pushLow', 'pushLow', 'crossRight', 'read']);
    expect(lowRoot(state)?.key).toBe(2);
    expect(highRoot(state)?.key).toBe(5);
    const low = refusal(compare, state, 'pushLow');
    expect(low.reason).toBe('belongsHigh');
    expect(low.root?.key).toBe(5);
    const between: SeesawLevel = { ...compare, ops: [num(5), num(2), read, num(1)] };
    const hi = refusal(
      between,
      walk(between, ['pushLow', 'pushLow', 'crossRight', 'read']),
      'pushHigh',
    );
    expect(hi.reason).toBe('belongsLow');
    expect(hi.root?.key).toBe(2);
  });

  it('gives a compare arrival exactly one legal seat, so par is the cheapest line', () => {
    // 4 sits strictly between the roots 2 and 5: seating it left would settle
    // the board in one action instead of the two the canonical run pays.
    const between: SeesawLevel = { ...compare, ops: [num(5), num(2), read, num(4)] };
    const state = walk(between, ['pushLow', 'pushLow', 'crossRight', 'read']);
    const refused = refusal(between, state, 'pushLow');
    expect(refused.reason).toBe('aboveLowRoot');
    expect(refused.root?.key).toBe(2);
    expect(canonicalMove(between, state)).toEqual({ kind: 'pushHigh' });
    // A tie with the low root is the low half's, so that seat is single too.
    const tied: SeesawLevel = { ...compare, ops: [num(5), num(2), read, num(2)] };
    const tiedState = walk(tied, ['pushLow', 'pushLow', 'crossRight', 'read']);
    expect(refusal(tied, tiedState, 'pushHigh')).toMatchObject({ reason: 'belongsLow' });
    expect(canonicalMove(tied, tiedState)).toEqual({ kind: 'pushLow' });
  });

  it('holds every push and read until the owed cross is paid', () => {
    const state = walk(compare, ['pushLow', 'pushLow']);
    expect(refusal(compare, state, 'read')).toMatchObject({
      reason: 'crossOwed',
      owed: 'crossRight',
    });
    expect(refusal(compare, state, 'crossLeft')).toMatchObject({ reason: 'highEmpty' });
    const settled = walk(compare, ['crossRight'], state);
    expect(owedCross(compare, settled)).toBeNull();
    expect(refusal(compare, settled, 'crossRight')).toMatchObject({ reason: 'crossNotOwed' });
    expect(refusal(compare, settled, 'crossLeft')).toMatchObject({ reason: 'crossNotOwed' });
  });

  it('reads the left root alone or the handshake of both roots', () => {
    const odd = walk(compare, ['pushLow']);
    expect(applyMove(compare, odd, { kind: 'read' })).toMatchObject({
      ok: false,
      reason: 'arrivalWaiting',
    });
    const even = walk(compare, ['pushLow', 'pushLow', 'crossRight']);
    const result = applyMove(compare, even, { kind: 'read' });
    expect(result).toMatchObject({ ok: true, answer: '3.5' });
    const later = walk(
      compare,
      ['pushHigh', 'crossLeft'],
      (result as { state: SeesawState }).state,
    );
    expect(applyMove(compare, later, { kind: 'read' })).toMatchObject({ ok: true, answer: '5' });
  });

  it('refuses a push while a read is up, and everything once done', () => {
    const state = walk(compare, ['pushLow', 'pushLow', 'crossRight']);
    expect(refusal(compare, state, 'pushLow').reason).toBe('noArrival');
    const finished = walk(compare, ['read', 'pushHigh', 'crossLeft', 'read'], state);
    expect(isComplete(finished)).toBe(true);
    expect(refusal(compare, finished, 'read').reason).toBe('done');
  });

  it('formats the handshake as a half only when it is one', () => {
    expect(formatMedian(4)).toBe('4');
    expect(formatMedian(4, 6)).toBe('5');
    expect(formatMedian(4, 7)).toBe('5.5');
  });
});

describe('seesaw engine — lowFirst policy', () => {
  it('sends every chip left, then owes the handoff before anything else', () => {
    expect(refusal(lowFirst, createState(lowFirst), 'pushHigh').reason).toBe('lowFirstOnly');
    const pushed = walk(lowFirst, ['pushLow']);
    expect(pushed.handoffOwed).toBe(true);
    expect(owedCross(lowFirst, pushed)).toBe('crossRight');
    expect(refusal(lowFirst, pushed, 'read')).toMatchObject({
      reason: 'crossOwed',
      owed: 'crossRight',
    });
    const handed = walk(lowFirst, ['crossRight'], pushed);
    expect(handed.handoffOwed).toBe(false);
    expect(owedCross(lowFirst, handed)).toBe('crossLeft');
  });

  it('repairs the ordering through the handoff even when the chip was too big for the left', () => {
    const state = walk(lowFirst, ['pushLow', 'crossRight', 'crossLeft', 'pushLow']);
    expect(orderingHolds(state)).toBe(true);
    const later = walk(lowFirst, ['crossRight', 'read', 'pushLow'], state);
    expect(later.low.map((chip) => chip.key)).toEqual([8, 2]);
    expect(orderingHolds(later)).toBe(false);
    expect(orderingHolds(walk(lowFirst, ['crossRight'], later))).toBe(true);
  });

  it('reads the same medians the compare recipe reads', () => {
    expect(simulateCanonical(lowFirst).state.answers).toEqual(expectedAnswers(compare));
    expect(simulateCanonical(lowFirst).actions).toBe(10);
  });
});

describe('seesaw engine — rank policy', () => {
  it('keys chips by score descending then name ascending', () => {
    const ops = rank.ops.filter((op) => op.kind === 'add');
    expect(ops.map((op) => (op.kind === 'add' ? `${op.chip.label}:${op.chip.key}` : ''))).toEqual([
      'Aster 40:2',
      'Birch 75:0',
      'Cedar 75:1',
    ]);
  });

  it('keeps the ranked side at gets + 1 and evicts the worst when a better chip lands', () => {
    let state = walk(rank, ['pushLow']);
    expect(lowRoot(state)?.label).toBe('Aster 40');
    expect(refusal(rank, state, 'pushHigh').reason).toBe('belongsLow');
    state = walk(rank, ['pushLow'], state);
    expect(owedCross(rank, state)).toBe('crossRight');
    state = walk(rank, ['crossRight'], state);
    expect(lowRoot(state)?.label).toBe('Birch 75');
    expect(highRoot(state)?.label).toBe('Aster 40');
  });

  it('answers a read with the boundary root, keeps it, then owes the admission', () => {
    const state = walk(rank, ['pushLow', 'pushLow', 'crossRight']);
    const result = applyMove(rank, state, { kind: 'read' });
    expect(result).toMatchObject({ ok: true, answer: 'Birch 75' });
    const after = (result as { state: SeesawState }).state;
    expect(after.gets).toBe(1);
    expect(after.low.map((chip) => chip.label)).toEqual(['Birch 75']);
    expect(owedCross(rank, after)).toBe('crossLeft');
    expect(refusal(rank, after, 'pushLow')).toMatchObject({
      reason: 'crossOwed',
      owed: 'crossLeft',
    });
    const admitted = walk(rank, ['crossLeft'], after);
    expect(admitted.low.map((chip) => chip.label).sort()).toEqual(['Aster 40', 'Birch 75']);
    expect(lowRoot(admitted)?.label).toBe('Aster 40');
  });

  it('sends a chip between the boundary and the pool right, and a better one left', () => {
    const state = walk(rank, ['pushLow', 'pushLow', 'crossRight', 'read', 'crossLeft']);
    expect(canonicalMove(rank, state)).toEqual({ kind: 'pushLow' });
    const finished = walk(rank, ['pushLow', 'crossRight', 'read', 'crossLeft'], state);
    expect(finished.answers).toEqual(['Birch 75', 'Cedar 75']);
    expect(isComplete(finished)).toBe(true);
  });

  it('knows when a read would find no chip to admit', () => {
    expect(rankReadsCovered(rank)).toBe(true);
    expect(rankReadsCovered({ ...rank, ops: [rank.ops[0]!, read, read] })).toBe(false);
    expect(rankReadsCovered(compare)).toBe(true);
  });
});

describe('seesaw authored ladder', () => {
  it('has five levels with the expected ids', () => {
    expect(LEVEL_IDS).toEqual(['ss-01', 'ss-02', 'ss-03', 'ss-04', 'ss-05']);
    expect(getLevel('ss-03')?.policy).toBe('lowFirst');
  });

  it.each(LEVELS)('$id completes under the canonical run at par', (level) => {
    const run = simulateCanonical(level);
    expect(run.actions).toBe(level.par);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.answers).toEqual(expectedAnswers(level));
    expect(rankReadsCovered(level)).toBe(true);
    expect(level.lesson.length).toBeGreaterThan(40);
  });

  it.each(LEVELS)('$id keeps both heaps and the ordering intact after every move', (level) => {
    let state = createState(level);
    while (!isComplete(state)) {
      const move = canonicalMove(level, state)!;
      const result = applyMove(level, state, move);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      state = result.state;
      expect(heapsHold(state)).toBe(true);
      if (owedCross(level, state) === null) {
        expect(orderingHolds(state)).toBe(true);
        if (level.policy === 'rank') {
          expect(state.low.length).toBe(
            Math.min(state.gets + 1, state.low.length + state.high.length),
          );
        } else {
          expect(state.low.length - state.high.length).toBeGreaterThanOrEqual(0);
          expect(state.low.length - state.high.length).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('never finishes a level with a read still owing its admission', () => {
    const level = getLevel('ss-04')!;
    let state = createState(level);
    for (let guard = 0; guard < level.par - 1; guard += 1) {
      state = walk(level, [canonicalMove(level, state)!.kind], state);
    }
    expect(state.opIndex).toBe(level.ops.length);
    expect(isComplete(state)).toBe(false);
    expect(owedCross(level, state)).toBe('crossLeft');
  });
});
