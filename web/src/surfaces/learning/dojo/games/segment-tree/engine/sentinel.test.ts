import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  cursorNode,
  currentOp,
  describeMove,
  describeRefusal,
  isComplete,
  mergeBlocker,
  movePick,
  nodeDepth,
  nodeRange,
  overlapsRange,
  pendingMerge,
  simulateCanonical,
  staleCount,
  towerLabel,
  trueRangeSum,
  type SentinelLevel,
  type SentinelMove,
  type SentinelMoveRefusal,
  type SentinelState,
} from './sentinel';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const VALUES = [4, 9, 6, 2, 7, 1, 5, 3];

function lv(over: Partial<SentinelLevel>): SentinelLevel {
  return {
    id: 'test',
    title: 't',
    objective: 'o',
    lesson: 'l',
    values: [...VALUES],
    ops: [],
    par: 99,
    ...over,
  };
}

/** Every tower's stored total, checked against the villages it actually guards. */
function towersAgreeWithVillages(state: SentinelState): boolean {
  for (let node = 1; node < 2 * state.n; node += 1) {
    const [a, b] = nodeRange(state.n, node);
    if (state.sums[node] !== trueRangeSum(state.values, a, b)) return false;
  }
  return true;
}

/**
 * The weaker invariant that must hold at every single moment, not just at the
 * end: a tower the board draws as raised is a tower whose total is true.
 */
function raisedTowersAreHonest(state: SentinelState): boolean {
  for (let node = 1; node < 2 * state.n; node += 1) {
    if (state.built[node] === false) continue;
    const [a, b] = nodeRange(state.n, node);
    if (state.sums[node] !== trueRangeSum(state.values, a, b)) return false;
  }
  return true;
}

/** The canonical run, kept frame by frame along with the line the board shows. */
function replayCanonical(level: SentinelLevel): { lines: string[]; frames: SentinelState[] } {
  let state = createState(level);
  const lines: string[] = [];
  const frames: SentinelState[] = [state];
  for (let guard = 0; guard < 200 && !isComplete(state); guard += 1) {
    const op = currentOp(level, state)!;
    let move: SentinelMove;
    if (op.kind === 'query') {
      const node = cursorNode(state)!;
      const [a, b] = nodeRange(state.n, node);
      move = a >= op.l && b <= op.r ? { kind: 'take' } : { kind: 'split' };
    } else {
      move = { kind: 'merge', node: pendingMerge(state)! };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`blocked on ${level.id}: ${result.reason}`);
    lines.push(describeMove(level, state, result));
    state = result.state;
    frames.push(state);
  }
  return { lines, frames };
}

describe('sentinel engine', () => {
  it('raises the tree from the villages up before any op runs', () => {
    const state = createState(lv({ ops: [{ kind: 'query', l: 0, r: 7 }] }));
    expect(state.n).toBe(8);
    expect(state.sums[1]).toBe(37);
    expect(towersAgreeWithVillages(state)).toBe(true);
    expect(nodeRange(8, 1)).toEqual([0, 7]);
    expect(nodeRange(8, 5)).toEqual([2, 3]);
    expect(nodeRange(8, 13)).toEqual([5, 5]);
    expect(nodeDepth(1)).toBe(0);
    expect(nodeDepth(13)).toBe(3);
    expect(towerLabel(8, 5)).toBe('[2–3]');
    expect(towerLabel(8, 13)).toBe('[5]');
  });

  it('a build tears the internal totals down and merges them back bottom-up', () => {
    const level = lv({ values: [5, 3, 8, 2], ops: [{ kind: 'build' }] });
    let state = createState(level);
    // Leaves keep their villages; every tower above them is stale.
    expect(staleCount(state)).toBe(3);
    expect(pendingMerge(state)).toBe(3);
    expect(state.sums[1]).toBe(0);

    const order: number[] = [];
    for (let step = 0; step < 3; step += 1) {
      const result = applyMove(level, state, { kind: 'merge', node: pendingMerge(state)! });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      order.push(result.node);
      state = result.state;
    }
    // Bottom-up: the deepest stale tower first, the root last.
    expect(order).toEqual([3, 2, 1]);
    expect(isComplete(state)).toBe(true);
    expect(towersAgreeWithVillages(state)).toBe(true);
  });

  it('walks a query by splitting what spills and taking what fits', () => {
    const level = lv({ ops: [{ kind: 'query', l: 2, r: 5 }] });
    let state = createState(level);
    expect(currentOp(level, state)?.kind).toBe('query');

    const seen: string[] = [];
    while (!isComplete(state)) {
      const node = cursorNode(state)!;
      const [a, b] = nodeRange(state.n, node);
      const whole = a >= 2 && b <= 5;
      const result = applyMove(level, state, { kind: whole ? 'take' : 'split' });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      seen.push(`${result.kind} ${towerLabel(state.n, result.node)}`);
      state = result.state;
    }
    expect(seen).toEqual(['split [0–7]', 'split [0–3]', 'take [2–3]', 'split [4–7]', 'take [4–5]']);
  });

  it.each([
    [0, 7],
    [0, 0],
    [3, 3],
    [1, 6],
    [2, 5],
    [4, 7],
    [0, 4],
    [5, 7],
  ])('a query over [%i,%i] totals exactly what the villages hold', (l, r) => {
    const level = lv({ ops: [{ kind: 'query', l, r }] });
    const run = simulateCanonical(level);
    expect(run.state.answer).toBe(trueRangeSum(VALUES, l, r));
    // And it got there from whole towers: at most two per level of the tree,
    // and never more towers than there were villages to add by hand.
    expect(run.state.taken.length).toBeLessThanOrEqual(2 * nodeDepth(2 * VALUES.length - 1));
    expect(run.state.taken.length).toBeLessThanOrEqual(r - l + 1);
  });

  it('repairs only the path above a changed village, and every total is true again', () => {
    const level = lv({ ops: [{ kind: 'update', index: 5, value: 12 }] });
    let state = createState(level);
    expect(state.values[5]).toBe(12);
    expect(state.changed).toBe(5);
    // Leaf 13's ancestors are 6, 3, 1 — three towers, not the whole tree.
    expect(staleCount(state)).toBe(3);
    expect(state.built[2]).toBe(true);
    expect(state.built[7]).toBe(true);

    const repaired: number[] = [];
    while (!isComplete(state)) {
      const result = applyMove(level, state, { kind: 'merge', node: pendingMerge(state)! });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      repaired.push(result.node);
      state = result.state;
    }
    expect(repaired).toEqual([6, 3, 1]);
    expect(towersAgreeWithVillages(state)).toBe(true);
    expect(state.sums[1]).toBe(trueRangeSum(state.values, 0, 7));
  });

  it('refuses a take on a tower that reaches past the range', () => {
    const level = lv({ ops: [{ kind: 'query', l: 2, r: 3 }] });
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'take' })).toEqual({
      ok: false,
      reason: 'notContained',
      node: 1,
    });
  });

  it('refuses a split on a tower that already guards exactly the range', () => {
    const level = lv({ ops: [{ kind: 'query', l: 0, r: 7 }] });
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'split' })).toEqual({
      ok: false,
      reason: 'alreadyWhole',
      node: 1,
    });
  });

  it('refuses a merge while a query is open, and a query verb while towers are stale', () => {
    const querying = lv({ ops: [{ kind: 'query', l: 2, r: 3 }] });
    const open = createState(querying);
    expect(applyMove(querying, open, { kind: 'merge', node: open.pick })).toEqual({
      ok: false,
      reason: 'nothingToRepair',
    });

    const building = lv({ ops: [{ kind: 'build' }] });
    const state = createState(building);
    expect(applyMove(building, state, { kind: 'take' })).toEqual({
      ok: false,
      reason: 'notWalking',
    });
    expect(applyMove(building, state, { kind: 'split' })).toEqual({
      ok: false,
      reason: 'notWalking',
    });
  });

  it('refuses every move once the watch has settled', () => {
    const level = lv({ ops: [{ kind: 'query', l: 0, r: 7 }] });
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    const moves: SentinelMove[] = [{ kind: 'merge', node: 1 }, { kind: 'take' }, { kind: 'split' }];
    for (const move of moves) {
      expect(applyMove(level, run.state, move)).toEqual({ ok: false, reason: 'done' });
    }
  });

  it('leaves the board untouched when a move is refused', () => {
    const level = lv({ ops: [{ kind: 'query', l: 2, r: 3 }] });
    const state = createState(level);
    const before = JSON.stringify(state);
    applyMove(level, state, { kind: 'take' });
    applyMove(level, state, { kind: 'merge', node: 1 });
    const settled = simulateCanonical(lv({ ops: [{ kind: 'build' }] })).state;
    applyMove(lv({ ops: [{ kind: 'build' }] }), settled, { kind: 'merge', node: 1 });
    expect(JSON.stringify(state)).toBe(before);
    expect(state.answer).toBe(0);
    expect(state.taken).toEqual([]);
  });

  // ── The player picks the tower: raising is a choice, not a queue ──

  it('refuses to raise a tower before both towers beneath it are true', () => {
    const level = lv({ values: [5, 3, 8, 2], ops: [{ kind: 'build' }] });
    const state = createState(level);
    const before = JSON.stringify(state);
    // The root is the one tower a top-down player reaches for first.
    expect(mergeBlocker(state, 1)).toBe('childrenStale');
    expect(applyMove(level, state, { kind: 'merge', node: 1 })).toEqual({
      ok: false,
      reason: 'childrenStale',
      node: 1,
    });
    expect(JSON.stringify(state)).toBe(before);
    expect(describeRefusal(state, { ok: false, reason: 'childrenStale', node: 1 })).toContain(
      'the sum of the two beneath it',
    );
  });

  it('refuses to raise a tower whose total is already true', () => {
    // Changing village 5 leaves 6, 3, 1 stale; tower [0–3] is untouched.
    const level = lv({ ops: [{ kind: 'update', index: 5, value: 12 }] });
    const state = createState(level);
    expect(mergeBlocker(state, 2)).toBe('alreadyTrue');
    expect(mergeBlocker(state, 6)).toBeNull();
    expect(applyMove(level, state, { kind: 'merge', node: 2 })).toEqual({
      ok: false,
      reason: 'alreadyTrue',
      node: 2,
    });
    expect(applyMove(level, state, { kind: 'merge', node: 1 })).toEqual({
      ok: false,
      reason: 'childrenStale',
      node: 1,
    });
    // Only the towers on the path are open, and only from the bottom.
    expect(applyMove(level, state, { kind: 'merge', node: 6 }).ok).toBe(true);
  });

  it('accepts any children-before-parents order, not one scripted path', () => {
    const level = lv({ ops: [{ kind: 'build' }] });
    // Left subtree first, then the right, then the root — the reverse of the
    // deepest-first order `simulateCanonical` walks.
    const order = [4, 5, 2, 6, 7, 3, 1];
    let state = createState(level);
    let actions = 0;
    for (const node of order) {
      const result = applyMove(level, state, { kind: 'merge', node });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      state = result.state;
      actions += 1;
      expect(raisedTowersAreHonest(state)).toBe(true);
    }
    expect(isComplete(state)).toBe(true);
    expect(towersAgreeWithVillages(state)).toBe(true);
    // A different order, the same price: par measures decisions, not luck.
    expect(actions).toBe(simulateCanonical(level).actions);
  });

  it('aims the merge ring across the internal towers without touching the tree', () => {
    const eight = createState(lv({ ops: [{ kind: 'build' }] }));
    expect(eight.pick).toBe(1);
    // Wrapping puts the deepest row one press from the root, both ways.
    expect(movePick(eight, -1).pick).toBe(7);
    expect(movePick(eight, 1).pick).toBe(2);
    expect(movePick(movePick(eight, -1), 1).pick).toBe(1);
    const four = createState(lv({ values: [5, 3, 8, 2], ops: [{ kind: 'build' }] }));
    expect(movePick(four, -1).pick).toBe(3);
    // Aiming is free: nothing but the ring moves.
    const aimed = movePick(eight, -1);
    expect({ ...aimed, pick: eight.pick }).toEqual(eight);
  });

  it('opens every op with the ring on the root and the previous answer cleared', () => {
    const level = lv({
      ops: [
        { kind: 'query', l: 0, r: 7 },
        { kind: 'update', index: 2, value: 20 },
      ],
    });
    const state = createState(level);
    // The root is whole here, so one take answers the query and opens the update.
    const result = applyMove(level, state, { kind: 'take' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.opAdvanced).toBe(true);
    const next = result.state;
    expect(currentOp(level, next)?.kind).toBe('update');
    // Finding 2: the previous query's claimed towers must not follow it here,
    // or the stale tower you have to repair is painted as trusted.
    expect(next.taken).toEqual([]);
    expect(next.answer).toBe(0);
    expect(next.pick).toBe(1);
    expect(staleCount(next)).toBe(3);
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: no tower is ever both stale and claimed whole',
    (_id, level) => {
      for (const frame of replayCanonical(level).frames) {
        const confused = frame.taken.filter((node) => frame.built[node] === false);
        expect(confused).toEqual([]);
        expect(raisedTowersAreHonest(frame)).toBe(true);
      }
    },
  );

  // ── What the board says about a move ──

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: a level that ends on a query prints that answer, not the root total',
    (_id, level) => {
      const last = level.ops[level.ops.length - 1];
      const { lines, frames } = replayCanonical(level);
      const closingLine = lines[lines.length - 1]!;
      expect(closingLine).toContain('Watch settled');
      if (last?.kind !== 'query') {
        expect(closingLine).not.toContain('answered villages');
        return;
      }
      const final = frames[frames.length - 1]!;
      const answer = trueRangeSum(final.values, last.l, last.r);
      expect(final.answer).toBe(answer);
      expect(closingLine).toContain(`answered villages ${last.l}–${last.r}: ${answer}`);
      // The root's own total may also appear, but never in the answer's place.
      expect(closingLine.indexOf(`: ${answer}`)).toBeLessThan(closingLine.indexOf('Watch settled'));
    },
  );

  it('sg-05 answers the same range before and after the update: 31, then 37', () => {
    const level = getLevel('sg-05')!;
    const { lines, frames } = replayCanonical(level);
    const answered = lines.filter((line) => line.includes('answered villages 0–5'));
    expect(answered).toHaveLength(2);
    expect(answered[0]).toContain('answered villages 0–5: 31');
    expect(answered[1]).toContain('answered villages 0–5: 37');
    // The root reads 50 across all eight villages — a different number, and the
    // one that used to be shown in the closing answer's place.
    expect(frames[frames.length - 1]!.sums[1]).toBe(50);
  });

  it('a build-only level closes on the tower it raised, with no answer invented', () => {
    const { lines } = replayCanonical(getLevel('sg-01')!);
    const closing = lines[lines.length - 1]!;
    expect(closing).toContain('the root guards all 4 villages and totals 18');
    expect(closing).toContain('Watch settled');
    expect(closing).not.toContain('answered villages');
  });

  it('names only the halves that still touch the range when a tower is split', () => {
    expect(overlapsRange(8, 2, 2, 3)).toBe(true);
    expect(overlapsRange(8, 3, 2, 3)).toBe(false);

    // sg-02 asks for villages 2–3: the right half of the root misses entirely,
    // and so does the left half of [0–3]. "Both halves" is false on both moves.
    const narrow = replayCanonical(getLevel('sg-02')!).lines;
    expect(narrow[0]).toContain('only [0–3] still touches it');
    expect(narrow[1]).toContain('only [2–3] still touches it');
    for (const line of narrow) expect(line).not.toContain('both halves');

    // sg-03 asks for 2–5, where the root really does spill into both halves.
    const wide = replayCanonical(getLevel('sg-03')!).lines;
    expect(wide[0]).toContain('descend into [0–3] and [4–7]');
    expect(wide[1]).toContain('only [2–3] still touches it');
  });

  it('explains every refusal without ever naming a tower it cannot name', () => {
    const level = lv({ ops: [{ kind: 'query', l: 2, r: 3 }] });
    const state = createState(level);
    const reasons: SentinelMoveRefusal[] = [
      { ok: false, reason: 'done' },
      { ok: false, reason: 'nothingToRepair' },
      { ok: false, reason: 'notWalking' },
      { ok: false, reason: 'notContained', node: 1 },
      { ok: false, reason: 'alreadyWhole', node: 1 },
      { ok: false, reason: 'alreadyTrue', node: 2 },
      { ok: false, reason: 'childrenStale', node: 1 },
    ];
    for (const refusal of reasons) {
      const line = describeRefusal(state, refusal);
      expect(line.length).toBeGreaterThan(20);
      expect(line).not.toContain('undefined');
      if (refusal.node !== undefined) expect(line).toContain(towerLabel(state.n, refusal.node));
    }
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: the canonical watch settles at par',
    (_id, level) => {
      const run = simulateCanonical(level);
      expect(run.actions).toBe(level.par);
      expect(isComplete(run.state)).toBe(true);
      // Whatever the ops were, the tree it leaves behind is honest.
      expect(towersAgreeWithVillages(run.state)).toBe(true);
      expect(staleCount(run.state)).toBe(0);
      const lastQuery = [...level.ops].reverse().find((op) => op.kind === 'query');
      if (lastQuery && lastQuery.kind === 'query') {
        expect(run.state.answer).toBe(trueRangeSum(run.state.values, lastQuery.l, lastQuery.r));
      }
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(['sg-01', 'sg-02', 'sg-03', 'sg-04', 'sg-05']);
    expect(getLevel('sg-01')?.values).toHaveLength(4);
    expect(getLevel('sg-05')?.ops).toHaveLength(4);
  });
});
