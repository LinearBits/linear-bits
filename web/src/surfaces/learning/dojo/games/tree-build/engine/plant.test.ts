import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  applyMove,
  createState,
  inorderValues,
  isComplete,
  isHeightBalanced,
  isSettled,
  rangeAt,
  referenceTree,
  simulateCanonical,
  slotAt,
  type PlantLevel,
  type PlantMove,
  type PlantState,
} from './plant';

function play(level: PlantLevel, moves: PlantMove[], from?: PlantState): PlantState {
  let state = from ?? createState(level);
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`refused ${move.kind}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refusal(level: PlantLevel, state: PlantState, move: PlantMove): string {
  const result = applyMove(level, state, move);
  return result.ok ? 'ok' : result.reason;
}

const ARRAY = LEVELS[0]!;
const ARRAY5 = LEVELS[1]!;
const LIST = LEVELS[2]!;
const STREAM = LEVELS[3]!;

describe('authored ladder', () => {
  it('completes every level under the canonical build at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.root, level.id).toEqual(referenceTree(level));
    }
  });

  it('builds a balanced BST from the sorted sources and the exact tree from the stream', () => {
    for (const level of LEVELS) {
      const { state } = simulateCanonical(level);
      if (level.mode === 'stream') {
        expect(state.next).toBe(level.tokens.length);
        continue;
      }
      expect(inorderValues(state.root)).toEqual(level.tokens);
      expect(isHeightBalanced(state.root)).toBe(true);
    }
  });
});

describe('array mode', () => {
  it('splits the range by the path', () => {
    expect(rangeAt(ARRAY5, [])).toEqual({ lo: 0, hi: 4 });
    expect(rangeAt(ARRAY5, ['L'])).toEqual({ lo: 0, hi: 1 });
    expect(rangeAt(ARRAY5, ['R'])).toEqual({ lo: 3, hi: 4 });
    expect(rangeAt(ARRAY5, ['L', 'R'])).toEqual({ lo: 1, hi: 1 });
    expect(rangeAt(ARRAY5, ['L', 'L'])).toEqual({ lo: 0, hi: -1 });
  });

  it('refuses to plant anything but the middle of the live range', () => {
    const state = createState(ARRAY);
    const result = applyMove(ARRAY, state, { kind: 'plant' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('notMid');
      expect(result.wanted).toBe(1);
      expect(result.value).toBe(0);
    }
    const planted = play(ARRAY, [{ kind: 'pickNext' }, { kind: 'plant' }]);
    expect(slotAt(planted.root, [])).toMatchObject({ kind: 'node', value: 5 });
    expect(planted.planted).toBe(1);
  });

  it('keeps the picker inside the live range', () => {
    const state = createState(ARRAY);
    expect(refusal(ARRAY, state, { kind: 'pickPrev' })).toBe('pickerEdge');
    const atEnd = play(ARRAY, [{ kind: 'pickNext' }, { kind: 'pickNext' }]);
    expect(atEnd.picker).toBe(2);
    expect(refusal(ARRAY, atEnd, { kind: 'pickNext' })).toBe('pickerEdge');
  });

  it('parks the picker on the first index of the range it descends into', () => {
    const state = play(ARRAY5, [
      { kind: 'pickNext' },
      { kind: 'pickNext' },
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'seal' },
      { kind: 'right' },
    ]);
    expect(state.path).toEqual(['L', 'R']);
    expect(state.picker).toBe(1);
    const settled = play(
      ARRAY5,
      [{ kind: 'plant' }, { kind: 'left' }, { kind: 'seal' }, { kind: 'right' }, { kind: 'seal' }],
      state,
    );
    // Left subtree settled: the cursor is back on the root, and the picker
    // parks on 3 when the right half [3, 4] is entered.
    expect(settled.path).toEqual([]);
    const right = play(ARRAY5, [{ kind: 'right' }], settled);
    expect(right.picker).toBe(3);
  });

  it('refuses children before the root and the right child before the left', () => {
    const state = createState(ARRAY);
    expect(refusal(ARRAY, state, { kind: 'left' })).toBe('rootFirst');
    expect(refusal(ARRAY, state, { kind: 'right' })).toBe('rootFirst');
    const rooted = play(ARRAY, [{ kind: 'pickNext' }, { kind: 'plant' }]);
    expect(refusal(ARRAY, rooted, { kind: 'right' })).toBe('leftBeforeRight');
    expect(refusal(ARRAY, rooted, { kind: 'plant' })).toBe('notHole');
    expect(refusal(ARRAY, rooted, { kind: 'seal' })).toBe('notHole');
    expect(refusal(ARRAY, rooted, { kind: 'pickNext' })).toBe('pickerIdle');
  });

  it('seals only an empty range and plants only a non-empty one', () => {
    const atLeaf = play(ARRAY, [{ kind: 'pickNext' }, { kind: 'plant' }, { kind: 'left' }]);
    expect(rangeAt(ARRAY, atLeaf.path)).toEqual({ lo: 0, hi: 0 });
    expect(refusal(ARRAY, atLeaf, { kind: 'seal' })).toBe('rangeNotEmpty');
    const atEmpty = play(ARRAY, [{ kind: 'plant' }, { kind: 'left' }], atLeaf);
    expect(rangeAt(ARRAY, atEmpty.path)).toEqual({ lo: 0, hi: -1 });
    expect(refusal(ARRAY, atEmpty, { kind: 'plant' })).toBe('emptyRange');
    expect(refusal(ARRAY, atEmpty, { kind: 'pickNext' })).toBe('pickerIdle');
  });

  it('refuses every key of an empty-range hole with the base case, never with rootFirst', () => {
    // rootFirst would answer "plant this first", and plant is refused here too:
    // an empty hole only ever has one working key, and every refusal must say so.
    const atEmpty = play(ARRAY, [
      { kind: 'pickNext' },
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'plant' },
      { kind: 'left' },
    ]);
    expect(rangeAt(ARRAY, atEmpty.path)).toEqual({ lo: 0, hi: -1 });
    expect(refusal(ARRAY, atEmpty, { kind: 'left' })).toBe('emptyRange');
    expect(refusal(ARRAY, atEmpty, { kind: 'right' })).toBe('emptyRange');
    expect(refusal(ARRAY, atEmpty, { kind: 'plant' })).toBe('emptyRange');
    expect(refusal(ARRAY, atEmpty, { kind: 'seal' })).toBe('ok');
  });

  it('keeps rootFirst for a stream hole, which has no range to be empty', () => {
    const state = createState(STREAM);
    expect(refusal(STREAM, state, { kind: 'left' })).toBe('rootFirst');
    expect(refusal(STREAM, state, { kind: 'right' })).toBe('rootFirst');
  });

  it('climbs back out of a settled subtree on its own, like the call stack', () => {
    const state = play(ARRAY, [
      { kind: 'pickNext' },
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'seal' },
    ]);
    // The sealed left-left hole settled; the leaf still owes its right side.
    expect(state.path).toEqual(['L']);
    const result = applyMove(ARRAY, state, { kind: 'right' });
    expect(result.ok).toBe(true);
    const sealed = applyMove(ARRAY, play(ARRAY, [{ kind: 'right' }], state), { kind: 'seal' });
    expect(sealed.ok).toBe(true);
    if (sealed.ok) {
      // Leaf settled and its parent still owes its right side: two climbs.
      expect(sealed.climbed).toBe(2);
      expect(sealed.state.path).toEqual([]);
      expect(refusal(ARRAY, sealed.state, { kind: 'left' })).toBe('leftDone');
    }
  });

  it('refuses every key once the build is settled', () => {
    const { state } = simulateCanonical(ARRAY);
    for (const kind of ['plant', 'seal', 'left', 'right', 'pickNext'] as const) {
      expect(refusal(ARRAY, state, { kind })).toBe('done');
    }
  });
});

describe('list mode', () => {
  it('forbids taking the head before the left half is built', () => {
    const state = createState(LIST);
    expect(refusal(LIST, state, { kind: 'plant' })).toBe('leftFirst');
    expect(refusal(LIST, state, { kind: 'right' })).toBe('leftFirst');
    expect(refusal(LIST, state, { kind: 'seal' })).toBe('rangeNotEmpty');
    expect(refusal(LIST, state, { kind: 'pickNext' })).toBe('noPicker');
  });

  it('opens a pending node on the way left and only then takes the head', () => {
    const opened = play(LIST, [{ kind: 'left' }]);
    expect(slotAt(opened.root, [])).toMatchObject({ kind: 'node', value: null });
    expect(opened.path).toEqual(['L']);
    expect(rangeAt(LIST, opened.path)).toEqual({ lo: 0, hi: 0 });
    // Left half not built yet: the root cannot take the head.
    expect(refusal(LIST, { ...opened, path: [] }, { kind: 'plant' })).toBe('leftOpen');
    expect(refusal(LIST, { ...opened, path: [] }, { kind: 'right' })).toBe('leftBeforeRight');
    const leftBuilt = play(LIST, [{ kind: 'left' }, { kind: 'seal' }, { kind: 'plant' }], opened);
    expect(leftBuilt.next).toBe(1);
    expect(leftBuilt.path).toEqual(['L']);
    const leafDone = play(LIST, [{ kind: 'right' }, { kind: 'seal' }], leftBuilt);
    expect(leafDone.path).toEqual([]);
    expect(refusal(LIST, leafDone, { kind: 'right' })).toBe('rootBeforeRight');
    expect(refusal(LIST, leafDone, { kind: 'left' })).toBe('leftDone');
    const rooted = play(LIST, [{ kind: 'plant' }], leafDone);
    expect(slotAt(rooted.root, [])).toMatchObject({ kind: 'node', value: 7 });
    expect(rooted.next).toBe(2);
  });

  it('consumes the head in sorted order, one node per plant', () => {
    const { state } = simulateCanonical(LIST);
    expect(state.next).toBe(LIST.tokens.length);
    expect(inorderValues(state.root)).toEqual(LIST.tokens);
  });
});

describe('stream mode', () => {
  it('plants a value token and seals a null token, never the other way round', () => {
    const state = createState(STREAM);
    expect(refusal(STREAM, state, { kind: 'seal' })).toBe('tokenNotNull');
    expect(refusal(STREAM, state, { kind: 'left' })).toBe('rootFirst');
    const rooted = play(STREAM, [
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'plant' },
      { kind: 'left' },
    ]);
    expect(rooted.next).toBe(2);
    expect(refusal(STREAM, rooted, { kind: 'plant' })).toBe('nullToken');
    expect(refusal(STREAM, rooted, { kind: 'pickNext' })).toBe('noPicker');
    const sealed = play(STREAM, [{ kind: 'seal' }], rooted);
    expect(sealed.path).toEqual(['L']);
    expect(sealed.next).toBe(3);
  });

  it('rebuilds the exact tree the stream describes with every token consumed', () => {
    const { state } = simulateCanonical(STREAM);
    expect(state.root).toEqual(referenceTree(STREAM));
    expect(state.next).toBe(STREAM.tokens.length);
    expect(isSettled(state.root)).toBe(true);
  });

  it('will not build a malformed stream', () => {
    const short: PlantLevel = { ...STREAM, id: 'bad-short', tokens: [1, null] };
    expect(() => simulateCanonical(short)).toThrow();
    const long: PlantLevel = { ...STREAM, id: 'bad-long', tokens: [1, null, null, 4] };
    expect(() => simulateCanonical(long)).toThrow();
    const dry = play(short, [
      { kind: 'plant' },
      { kind: 'left' },
      { kind: 'seal' },
      { kind: 'right' },
    ]);
    expect(refusal(short, dry, { kind: 'plant' })).toBe('streamEmpty');
    expect(refusal(short, dry, { kind: 'seal' })).toBe('streamEmpty');
  });
});
