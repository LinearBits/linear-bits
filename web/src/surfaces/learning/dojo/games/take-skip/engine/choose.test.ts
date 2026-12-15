import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  banFor,
  canonicalMove,
  createState,
  expectedAnswers,
  isClosed,
  isComplete,
  mustEmit,
  remainingFor,
  simulateCanonical,
  type ChooseLevel,
  type ChooseMove,
  type ChooseState,
} from './choose';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const base = { id: 'test', title: 't', objective: 'o', lesson: 'l', par: 99 };

const subsets: ChooseLevel = { ...base, mode: 'subsets', items: [3, 5] };
const choose: ChooseLevel = { ...base, mode: 'choose', items: [1, 2, 3, 4], k: 2 };
const budget: ChooseLevel = { ...base, mode: 'budget', items: [1, 1, 2, 2, 3], target: 4 };

function walk(level: ChooseLevel, moves: ChooseMove['kind'][], from?: ChooseState): ChooseState {
  let state = from ?? createState(level);
  for (const kind of moves) {
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`${kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refused(level: ChooseLevel, state: ChooseState, kind: ChooseMove['kind']): string {
  const result = applyMove(level, state, { kind });
  return result.ok ? 'ok' : result.reason;
}

describe('authored ladder', () => {
  it('has five levels with the tk ids', () => {
    expect(LEVEL_IDS).toEqual(['tk-01', 'tk-02', 'tk-03', 'tk-04', 'tk-05']);
    expect(getLevel('tk-03')?.mode).toBe('choose');
  });

  it.each(LEVELS)('$id completes under the canonical run at par', (level) => {
    const run = simulateCanonical(level);
    expect(run.actions).toBe(level.par);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.ledger).toEqual(expectedAnswers(level));
    expect(run.state.path).toEqual([]);
  });

  it('keeps every par between 3 and 30', () => {
    for (const level of LEVELS) {
      expect(level.par).toBeGreaterThanOrEqual(3);
      expect(level.par).toBeLessThanOrEqual(30);
    }
  });
});

describe('subsets: record at every call, skip nothing', () => {
  it('records the empty path first and refuses a take before it', () => {
    const state = createState(subsets);
    expect(mustEmit(subsets, state)).toBe(true);
    expect(refused(subsets, state, 'take')).toBe('recordFirst');
    expect(refused(subsets, state, 'pop')).toBe('recordFirst');
    const after = walk(subsets, ['emit']);
    expect(after.ledger).toEqual([[]]);
    expect(refused(subsets, after, 'emit')).toBe('alreadyRecorded');
  });

  it('never lets a legal item be skipped', () => {
    const state = walk(subsets, ['emit']);
    expect(banFor(subsets, state, 0)).toBeNull();
    expect(refused(subsets, state, 'skip')).toBe('skipLegalItem');
  });

  it('pop returns the pointer to just past the released item', () => {
    const state = walk(subsets, ['emit', 'take', 'emit', 'take', 'emit', 'pop']);
    expect(state.path).toEqual([0]);
    expect(state.pointer).toBe(2);
    expect(state.emitted).toBe(true);
    const back = walk(subsets, ['pop'], state);
    expect(back.path).toEqual([]);
    expect(back.pointer).toBe(1);
    expect(back.done).toBe(false);
  });

  it('refuses to pop while an item under the pointer is untried', () => {
    const state = walk(subsets, ['emit', 'take', 'emit']);
    expect(refused(subsets, state, 'pop')).toBe('itemsUntried');
  });

  it('refuses to pop the root and refuses everything once done', () => {
    const state = walk(subsets, ['emit']);
    expect(refused(subsets, state, 'pop')).toBe('atRoot');
    const run = simulateCanonical(subsets);
    expect(run.actions).toBe(10);
    expect(run.state.ledger).toEqual([[], [3], [3, 5], [5]]);
    expect(refused(subsets, run.state, 'take')).toBe('done');
    expect(refused(subsets, run.state, 'emit')).toBe('done');
  });

  it('costs 3 * 2^n - 2 actions for n items', () => {
    for (let n = 1; n <= 4; n += 1) {
      const level: ChooseLevel = {
        ...base,
        mode: 'subsets',
        items: Array.from({ length: n }, (_, index) => index + 2),
      };
      expect(simulateCanonical(level).actions).toBe(3 * 2 ** n - 2);
      expect(simulateCanonical(level).state.ledger).toHaveLength(2 ** n);
    }
  });
});

describe('choose: record at length k, break when too few remain', () => {
  it('does not record short paths and closes full ones', () => {
    const state = createState(choose);
    expect(mustEmit(choose, state)).toBe(false);
    expect(refused(choose, state, 'emit')).toBe('nothingToRecord');
    const full = walk(choose, ['take', 'take']);
    expect(isClosed(choose, full)).toBe(true);
    expect(refused(choose, full, 'take')).toBe('recordFirst');
    const recorded = walk(choose, ['emit'], full);
    expect(recorded.ledger).toEqual([[1, 2]]);
    expect(refused(choose, recorded, 'take')).toBe('closed');
    expect(refused(choose, recorded, 'skip')).toBe('closed');
    expect(walk(choose, ['pop'], recorded).path).toEqual([0]);
  });

  it('bans a start that leaves fewer than k items, and that skip breaks the loop', () => {
    // Root, after [1], [2], [3] were tried: the pointer stands on 4 alone.
    const state = { ...createState(choose), pointer: 3, emitted: true };
    expect(banFor(choose, state, 3)).toBe('tooFewLeft');
    expect(refused(choose, state, 'take')).toBe('tooFewLeft');
    const result = applyMove(choose, state, { kind: 'skip' });
    expect(result.ok && result.broke).toBe(true);
    expect(result.ok && result.state.done).toBe(true);
  });

  it('after a pop at a short node, emit reads as nothing to record', () => {
    const state = walk(choose, ['take', 'take', 'emit', 'pop']);
    expect(state.emitted).toBe(true);
    expect(refused(choose, state, 'emit')).toBe('nothingToRecord');
  });

  it('records exactly C(n, k) increasing paths', () => {
    const run = simulateCanonical(choose);
    expect(run.actions).toBe(25);
    expect(run.state.ledger).toEqual([
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 3],
      [2, 4],
      [3, 4],
    ]);
    for (const answer of run.state.ledger) {
      expect(answer).toHaveLength(2);
      expect(answer[0]!).toBeLessThan(answer[1]!);
    }
  });
});

describe('budget: sorted items, exact remainder, duplicate skip, over-budget break', () => {
  it('tracks the remaining target and records only at zero', () => {
    const state = walk(budget, ['take', 'take']);
    expect(remainingFor(budget, state)).toBe(2);
    expect(refused(budget, state, 'emit')).toBe('nothingToRecord');
    const zero = walk(budget, ['take'], state);
    expect(remainingFor(budget, zero)).toBe(0);
    expect(isClosed(budget, zero)).toBe(true);
    expect(refused(budget, zero, 'take')).toBe('recordFirst');
    expect(walk(budget, ['emit'], zero).ledger).toEqual([[1, 1, 2]]);
  });

  it('bans an item over the remaining budget and breaks the whole tail', () => {
    // [1, 1, 2] recorded and popped: the pointer stands on the second 2 with 2 left... take it.
    const state = walk(budget, ['take', 'take', 'take', 'emit', 'pop']);
    expect(state.path).toEqual([0, 1]);
    expect(state.pointer).toBe(3);
    // Duplicate 2 at index 3, right after the 2 this node just tried.
    expect(banFor(budget, state, 3)).toBe('duplicate');
    expect(refused(budget, state, 'take')).toBe('duplicate');
    const skipped = applyMove(budget, state, { kind: 'skip' });
    expect(skipped.ok && skipped.ban).toBe('duplicate');
    expect(skipped.ok && skipped.broke).toBe(false);
    expect(skipped.ok && skipped.state.pointer).toBe(4);
    // Now 3 > the 2 remaining: over budget, and everything after is bigger.
    const over = skipped.ok ? skipped.state : state;
    expect(banFor(budget, over, 4)).toBe('overBudget');
    expect(refused(budget, over, 'take')).toBe('overBudget');
    const broke = applyMove(budget, over, { kind: 'skip' });
    expect(broke.ok && broke.broke).toBe(true);
    expect(broke.ok && broke.state.pointer).toBe(5);
  });

  it('a duplicate at the node start is not a duplicate', () => {
    const state = walk(budget, ['take']);
    expect(state.pointer).toBe(1);
    expect(banFor(budget, state, 1)).toBeNull();
    expect(refused(budget, state, 'skip')).toBe('skipLegalItem');
  });

  it('records each combination once, all summing to the target', () => {
    const run = simulateCanonical(budget);
    expect(run.actions).toBe(26);
    expect(run.state.ledger).toEqual([
      [1, 1, 2],
      [1, 3],
      [2, 2],
    ]);
    for (const answer of run.state.ledger) {
      expect(answer.reduce((a, b) => a + b, 0)).toBe(4);
    }
    const keys = run.state.ledger.map((answer) => answer.join(','));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('a target no combination reaches still walks to completion with an empty ledger', () => {
    const level: ChooseLevel = { ...base, mode: 'budget', items: [2, 4], target: 3 };
    const run = simulateCanonical(level);
    expect(run.state.ledger).toEqual([]);
    expect(isComplete(run.state)).toBe(true);
    expect(expectedAnswers(level)).toEqual([]);
  });
});

describe('canonical move', () => {
  it('is the only legal move family at every node of every authored level', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const move = canonicalMove(level, state);
        const result = applyMove(level, state, move);
        expect(result.ok, `${level.id} ${move.kind}`).toBe(true);
        if (!result.ok) break;
        state = result.state;
      }
    }
  });

  it('degenerate boards settle immediately or after one record', () => {
    const empty: ChooseLevel = { ...base, mode: 'subsets', items: [] };
    const state = createState(empty);
    expect(state.done).toBe(false);
    expect(walk(empty, ['emit']).done).toBe(true);
    const zeroTarget: ChooseLevel = { ...base, mode: 'budget', items: [1], target: 0 };
    expect(simulateCanonical(zeroTarget).actions).toBe(1);
  });
});
