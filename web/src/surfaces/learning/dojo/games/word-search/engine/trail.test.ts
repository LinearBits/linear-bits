import { describe, expect, it } from 'vitest';
import {
  TRAIL_PAR_WINDOWS,
  buildTrailArcadeLevels,
} from '@/surfaces/learning/dojo/problem-arcade/levels/trailLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  acceptedLetters,
  applyMove,
  buildTrie,
  canonicalMove,
  createState,
  currentNode,
  isComplete,
  isTraceable,
  nextDirection,
  nextStart,
  openDirections,
  simulateCanonical,
  traceableWords,
  trailWord,
  type TrailLevel,
  type TrailMove,
  type TrailState,
} from './trail';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/**
 * C A T
 * B R O
 * X D U     word CARD: start C, east A, south R, south D.
 */
const single: TrailLevel = {
  id: 'test-single',
  title: 't',
  objective: 'o',
  lesson: 'l',
  rows: ['CAT', 'BRO', 'XDU'],
  words: ['CARD'],
  mode: 'single',
  par: 5,
};

/**
 * O A T H
 * Q Z E Y
 * Z W A K   dictionary OAT, OATH, TEA.
 */
const trie: TrailLevel = {
  id: 'test-trie',
  title: 't',
  objective: 'o',
  lesson: 'l',
  rows: ['OATH', 'QZEY', 'ZWAK'],
  words: ['OAT', 'OATH', 'TEA'],
  mode: 'trie',
  par: 18,
};

const N = { kind: 'step', direction: 0 } as const;
const E = { kind: 'step', direction: 1 } as const;
const S = { kind: 'step', direction: 2 } as const;
const W = { kind: 'step', direction: 3 } as const;
const start: TrailMove = { kind: 'start' };
const restore: TrailMove = { kind: 'restore' };
const claim: TrailMove = { kind: 'claim' };

function walk(level: TrailLevel, moves: readonly TrailMove[], from?: TrailState): TrailState {
  let state = from ?? createState(level);
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${JSON.stringify(move)} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refuse(level: TrailLevel, state: TrailState, move: TrailMove) {
  const result = applyMove(level, state, move);
  expect(result.ok).toBe(false);
  return result.ok ? null : result;
}

describe('trail engine', () => {
  it('builds a trie that shares prefixes and marks word ends', () => {
    const nodes = buildTrie(['OAT', 'OATH', 'TEA']);
    const root = nodes[0]!;
    expect(Object.keys(root.children).sort()).toEqual(['O', 'T']);
    const o = nodes[root.children.O!]!;
    const a = nodes[o.children.A!]!;
    const t = nodes[a.children.T!]!;
    expect(t.word).toBe('OAT');
    expect(nodes[t.children.H!]!.word).toBe('OATH');
    expect(nodes.length).toBe(1 + 4 + 3);
  });

  it('starts on the first cell whose letter begins a word and refuses everything before that', () => {
    const state = createState(single);
    expect(state.trail).toEqual([]);
    expect(nextStart(single, state)).toBe(0);
    expect(refuse(single, state, E)?.reason).toBe('noTrail');
    expect(refuse(single, state, restore)?.reason).toBe('noTrail');
    expect(refuse(single, state, claim)?.reason).toBe('noTrail');
    const started = walk(single, [start]);
    expect(started.trail).toEqual([0]);
    expect(started.scanAt).toBe(0);
    expect(trailWord(single, started)).toBe('C');
  });

  it('steps only into a neighbour that survives pruning, in north-east-south-west order', () => {
    const state = walk(single, [start]);
    expect(nextDirection(single, state)).toBe(1);
    const north = refuse(single, state, N);
    expect(north?.reason).toBe('offGrid');
    expect(north?.expected).toBe(1);
    const south = refuse(single, state, S);
    expect(south?.reason).toBe('wrongLetter');
    expect(south?.letter).toBe('B');
    expect(south?.wanted).toBe('A');
    expect(refuse(single, state, W)?.reason).toBe('offGrid');
    const onA = walk(single, [E], state);
    expect(trailWord(single, onA)).toBe('CA');
    expect(refuse(single, onA, W)?.reason).toBe('onTrail');
    expect(refuse(single, onA, restore)?.reason).toBe('branchOpen');
  });

  it('refuses a claim until the trail spells a whole word, then ends a single-word search', () => {
    const onR = walk(single, [start, E, S]);
    expect(refuse(single, onR, claim)?.reason).toBe('nothingToClaim');
    const onD = walk(single, [S], onR);
    expect(currentNode(onD).word).toBe('CARD');
    expect(refuse(single, onD, restore)?.reason).toBe('claimFirst');
    expect(refuse(single, onD, N)?.reason).toBe('claimFirst');
    const done = walk(single, [claim], onD);
    expect(isComplete(done)).toBe(true);
    expect(done.outcome).toBe('found');
    expect(done.found).toEqual(['CARD']);
    expect(refuse(single, done, start)?.reason).toBe('done');
  });

  it('refuses a fresh start while a trail still stands', () => {
    const state = walk(single, [start, E]);
    expect(refuse(single, state, start)?.reason).toBe('trailLive');
  });

  it('enters a dead-end branch first when it comes earlier in the order, then restores it', () => {
    const level = getLevel('wt-02')!;
    const onA = walk(level, [start, E]);
    expect(trailWord(level, onA)).toBe('OA');
    expect(refuse(level, onA, E)?.reason).toBe('notInOrder');
    expect(refuse(level, onA, E)?.expected).toBe(0);
    const decoy = walk(level, [N], onA);
    expect(trailWord(level, decoy)).toBe('OAT');
    expect(nextDirection(level, decoy)).toBeNull();
    expect(refuse(level, decoy, E)?.reason).toBe('wrongLetter');
    const back = walk(level, [restore], decoy);
    expect(back.trail).toEqual(onA.trail);
    expect(back.tried[back.tried.length - 1]).toBe(1);
    expect(refuse(level, back, N)?.reason).toBe('alreadyTried');
    expect(nextDirection(level, back)).toBe(1);
    const done = walk(level, [E, E, claim], back);
    expect(done.outcome).toBe('found');
  });

  it('proves absence only once every start is walked dry and the scan runs off the board', () => {
    const level = getLevel('wt-04')!;
    expect(isTraceable(level, 'PEAR')).toBe(false);
    const run = simulateCanonical(level);
    expect(run.state.outcome).toBe('exhausted');
    expect(run.state.found).toEqual([]);
    expect(run.state.scanAt).toBe(12);
    expect(run.actions).toBe(level.par);
    // Every start cell holding P was actually visited by the scan.
    let state = createState(level);
    const starts: number[] = [];
    while (!isComplete(state)) {
      const move = canonicalMove(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) throw new Error(result.reason);
      if (move.kind === 'start' && !result.exhausted) starts.push(result.state.scanAt);
      state = result.state;
    }
    expect(starts).toEqual([0, 6, 9]);
  });

  it('keeps walking after a dictionary claim and prunes the claimed word out of the trie', () => {
    const onT = walk(trie, [start, E, E]);
    expect(currentNode(onT).word).toBe('OAT');
    expect(refuse(trie, onT, E)?.reason).toBe('claimFirst');
    const claimed = walk(trie, [claim], onT);
    expect(claimed.done).toBe(false);
    expect(claimed.found).toEqual(['OAT']);
    expect(currentNode(claimed).word).toBeNull();
    expect(acceptedLetters(claimed)).toBe('H');
    const onH = walk(trie, [E, claim], claimed);
    expect(onH.found).toEqual(['OAT', 'OATH']);
    // OATH was the last word under O, so the whole O branch is gone from the root.
    expect(Object.keys(onH.trie[0]!.children)).toEqual(['T']);
    expect(nextDirection(trie, onH)).toBeNull();
    const empty = walk(trie, [restore, restore, restore, restore], onH);
    expect(empty.trail).toEqual([]);
    // The A at cell 1 can no longer begin any word, so the scan skips it.
    expect(nextStart(trie, empty)).toBe(2);
  });

  it('ends a dictionary search when the scan finds no viable start, not on the last claim', () => {
    const run = simulateCanonical(trie);
    expect(run.state.outcome).toBe('exhausted');
    expect([...run.state.found].sort()).toEqual(traceableWords(trie));
    expect(run.actions).toBe(18);
    // A dictionary of words the board cannot hold still costs the full scan.
    const absent: TrailLevel = { ...trie, words: ['OAK', 'TEAM'] };
    const empty = simulateCanonical(absent);
    expect(empty.state.found).toEqual([]);
    expect(empty.state.outcome).toBe('exhausted');
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.actions, level.id).toBe(level.par);
      expect(level.par).toBeGreaterThanOrEqual(3);
      expect(level.par).toBeLessThanOrEqual(30);
      expect(level.rows.every((row) => row.length === level.rows[0]!.length)).toBe(true);
      if (level.mode === 'single') {
        expect(level.words).toHaveLength(1);
        expect(run.state.outcome).toBe(isTraceable(level, level.words[0]!) ? 'found' : 'exhausted');
      } else {
        expect([...run.state.found].sort()).toEqual(traceableWords(level));
      }
    }
  });

  it('never accepts more than one move from any state along the canonical run', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const legal: TrailMove[] = [start, restore, claim, N, E, S, W].filter(
          (move) => applyMove(level, state, move).ok,
        );
        expect(legal, `${level.id} ${trailWord(level, state)}`).toHaveLength(1);
        expect(legal[0]).toEqual(canonicalMove(level, state));
        const next = applyMove(level, state, legal[0]!);
        if (!next.ok) throw new Error(next.reason);
        state = next.state;
      }
    }
  });

  it('names a pruned direction by its pruning, not as one already walked', () => {
    // wt-04's top-left corner: north is off the board and was never entered,
    // but two earlier steps have already been restored, so `spent` is past it.
    const level = getLevel('wt-04')!;
    const state = walk(level, [start, E, E, restore, restore]);
    expect(state.trail).toEqual([0]);
    expect(state.tried[0]).toBe(2);
    expect(refuse(level, state, N)?.reason).toBe('offGrid');
    expect(refuse(level, state, W)?.reason).toBe('offGrid');
    // A direction that really was walked and restored keeps 'alreadyTried'.
    expect(refuse(level, state, E)?.reason).toBe('alreadyTried');
  });

  it('counts only the directions a step could still enter, not the untried ones', () => {
    const level = getLevel('wt-04')!;
    const dry = walk(level, [start, E, E]);
    expect(nextDirection(level, dry)).toBeNull();
    expect(openDirections(level, dry)).toEqual([]);
    const fresh = walk(single, [start]);
    // Three of the four directions are off-grid or the wrong letter.
    expect(openDirections(single, fresh)).toEqual([1]);
    expect(4 - (fresh.tried[fresh.tried.length - 1] ?? 0)).toBe(4);
  });

  it('exposes the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['wt-01', 'wt-02', 'wt-03', 'wt-04', 'wt-05']);
    expect(getLevel('wt-03')?.title).toBe('False starts');
  });

  it('generates a solvable ladder for a problem, single or trie by table', () => {
    const base: ProblemArcadeSpec = {
      pluginId: 'imp-44-word-search',
      title: 'Word Search',
      difficulty: 'Medium',
      pattern: 'Backtracking grid search',
      statement: 'Determine whether the word can be traced through adjacent board cells.',
      invariant: 'The current path only contains legal choices.',
      nextMove: 'Mark, recurse 4 dirs, restore.',
      guardrail: 'Never reuse a cell on the current path.',
      proof: 'Every start is walked to exhaustion.',
    };
    const single = buildTrailArcadeLevels(base);
    expect(single.map((level) => level.mode)).toEqual(Array(5).fill('single'));
    const dictionary = buildTrailArcadeLevels({
      ...base,
      pluginId: 'imp-45-word-search-ii',
      difficulty: 'Hard',
      pattern: 'Trie-guided grid backtracking',
    });
    expect(dictionary.map((level) => level.mode)).toEqual(Array(5).fill('trie'));
    for (const level of [...single, ...dictionary]) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state)).toBe(true);
    }
    expect(buildTrailArcadeLevels(base)).toEqual(single);

    // Every rung has to land inside its own window. A window no board can hit
    // makes pickArcadeLevel keep its first draft on all 24 attempts, which is a
    // silent ladder — the trie mode cannot end at a claim, so it needs a floor
    // of its own rather than the single-word table.
    for (const [levels, mode] of [
      [single, 'single'],
      [dictionary, 'trie'],
    ] as const) {
      levels.forEach((level, index) => {
        const window = TRAIL_PAR_WINDOWS[mode][index]!;
        expect(level.par, `${mode}/${level.id}`).toBeGreaterThanOrEqual(window.min);
        expect(level.par, `${mode}/${level.id}`).toBeLessThanOrEqual(window.max);
      });
      // The ladder climbs: a rung is never cheaper than the one before it.
      const pars = levels.map((level) => level.par);
      expect(pars, mode).toEqual([...pars].sort((a, b) => a - b));
    }

    // The recipe these ladders drill is 'prune when no child, restore', so a
    // dead end the walk has to back out of is lived on the rungs that promise
    // one — not merely described in their lesson text. Only the opening rung
    // and the false-start rung are exempt: those two drill something else.
    for (const levels of [single, dictionary]) {
      const backtracked = levels.filter((level) => {
        let state = createState(level);
        const claimed = new Set<number>();
        const stepped: number[] = [];
        while (!isComplete(state)) {
          const move = canonicalMove(level, state);
          const result = applyMove(level, state, move);
          if (!result.ok) throw new Error(result.reason);
          if (move.kind === 'claim') for (const cell of result.state.trail) claimed.add(cell);
          if (move.kind === 'step')
            stepped.push(result.state.trail[result.state.trail.length - 1]!);
          state = result.state;
        }
        return stepped.some((cell) => !claimed.has(cell));
      });
      expect(backtracked.length, levels[0]!.mode).toBeGreaterThanOrEqual(3);
    }
  });
});
