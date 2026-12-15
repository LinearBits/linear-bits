import { describe, expect, it } from 'vitest';
import type { MemoryRoomSceneSpec } from '../decoder/types';
import { buildStepCode, memoryRoomDepthLadder } from './depthLadder';

const base = {
  key: 'two-sum-sorted:primary',
  assetPath: 'memory-scenes/problems/arrays/two-sum-sorted.webp',
  grammar: 'v2.0',
  verification: 'catalog',
  status: 'verified',
  title: 'Two sum II (sorted)',
  roomName: 'The Pantry',
  kindLabel: 'Problem room',
  encoding: 'sum too big, right steps in',
  characters: [],
  hotspots: [],
} satisfies Omit<MemoryRoomSceneSpec, 'facts'>;

/** The shape specDecode produces for a catalogued v2 room. */
const v2 = {
  ...base,
  turn: 'sum too big, right steps in',
  facts: [
    {
      id: 'trap',
      slot: 'trap',
      label: 'Trap door',
      value: 'brute-force every pair',
      code: 'do not: brute-force every pair',
    },
    {
      id: 'climb',
      slot: 'climb',
      label: 'Climb',
      value: 'O(n)',
      code: 'worst case O(n) — one pass',
    },
    {
      id: 'turn',
      slot: 'turn',
      label: 'The turn',
      value: 'sum too big, right steps in',
      detail: 'Move the pointer whose jar overshoots.',
      code: 'Move the pointer whose jar overshoots.',
    },
    { id: 'oddity', slot: 'oddity', label: 'Oddity', value: 'Arms reach jars 2 and 7 at once' },
    { id: 'data', slot: 'data', label: 'Data', value: 'Sorted jars [2,7,11,15], target 9' },
    {
      id: 'anchor',
      slot: 'anchor',
      label: 'Anchor',
      value: 'Long reaching arms, performed by Ness',
      code: 'Start `lo, hi := 0, len(numbers)-1` and loop `for lo < hi`.',
    },
    {
      id: 'setting',
      slot: 'setting',
      label: 'Pantry',
      value: 'Array / list',
      code: 'the structure in play: array',
    },
    { id: 'rug', slot: 'rug', label: 'Rug', value: 'Medium' },
  ],
  probe: {
    room: 'The pantry',
    who: 'Ness stretches both arms across the jars.',
    impossible: 'One person holds both ends of the shelf at once.',
    means: 'Move the pointer whose jar overshoots.',
  },
} satisfies MemoryRoomSceneSpec;

/** The shape the v3.1 depth rooms author: numbered steps with literal Go. */
const depth = {
  ...base,
  grammar: 'v3.1',
  cueCodeLanguage: 'go',
  turn: 'First mismatches constrain the build.',
  facts: [
    {
      id: 'prefix-trap',
      slot: 'trap',
      label: 'Destiny · reversed prefix',
      value: 'abc before ab cannot be sorted.',
      code: 'if len(a) > len(b) && strings.HasPrefix(a, b) { return "" }',
    },
    {
      id: 'release',
      slot: 'turn',
      label: '3 · Release the free wheel',
      value: 'Gigabyte lifts w; e’s latch opens.',
      detail: 'Only zero-in-degree letters enter the queue.',
      code: 'if indeg[i] == 0 { q = append(q, i) }',
    },
    {
      id: 'seed',
      slot: 'data',
      label: '1 · Seed every letter',
      value: 'Five cedar cards.',
      code: 'indeg := map[byte]int{}; for _, w := range words { indeg[w[0]] = 0 }',
    },
    {
      id: 'edges',
      slot: 'anchor',
      label: '2 · Fasten first-mismatch edges',
      value: 'Strings t→f, w→e.',
      code: 'adj[a[j]] = append(adj[a[j]], b[j])',
    },
  ],
  probe: {
    room: 'the bicycle workshop',
    who: 'Gigabyte lifts w',
    impossible: 'w rises while r, t and f stay clipped',
    means: 'A letter is free once nothing still points into it.',
  },
} satisfies MemoryRoomSceneSpec;

describe('memoryRoomDepthLadder', () => {
  it('reads a v2 room as notice → ask → rule, each pointing at its cue', () => {
    const ladder = memoryRoomDepthLadder(v2);
    expect(ladder.rungs.map((rung) => [rung.id, rung.factId])).toEqual([
      ['notice', 'oddity'],
      ['ask', 'trap'],
      ['rule', 'turn'],
    ]);
    const [notice, ask, rule] = ladder.rungs;
    expect(notice!.answer).toBe('One person holds both ends of the shelf at once.');
    expect(notice!.detail).toBe('Ness stretches both arms across the jars.');
    expect(ask!.answer).toBe('brute-force every pair');
    expect(ask!.detail).toBe('Sorted jars [2,7,11,15], target 9');
    expect(rule!.answer).toBe('Move the pointer whose jar overshoots.');
    expect(rule!.detail).toBe('sum too big, right steps in');
  });

  it('builds a v2 room in write order and leaves trap, climb and the repeated turn out', () => {
    const ladder = memoryRoomDepthLadder(v2);
    expect(ladder.steps.map((step) => [step.fact.id, step.title])).toEqual([
      ['setting', 'Pick the structure'],
      ['data', 'Lay out the input'],
      ['anchor', 'Start the core move'],
    ]);
    expect(ladder.steps[2]!.snippet).toBe('lo, hi := 0, len(numbers)-1\nfor lo < hi');
    expect(ladder.guard?.id).toBe('trap');
    expect(ladder.cost?.id).toBe('climb');
  });

  it('follows authored step numbers and lays out literal Go', () => {
    const ladder = memoryRoomDepthLadder(depth);
    expect(ladder.steps.map((step) => [step.fact.id, step.title])).toEqual([
      ['seed', 'Seed every letter'],
      ['edges', 'Fasten first-mismatch edges'],
      ['release', 'Release the free wheel'],
    ]);
    expect(ladder.steps[0]!.snippet).toContain('for _, w := range words {');
    expect(ladder.steps[2]!.why).toBe('Only zero-in-degree letters enter the queue.');
    expect(ladder.guard?.id).toBe('prefix-trap');
    expect(ladder.rungs.find((rung) => rung.id === 'notice')?.factId).toBe('release');
  });

  it('drops rungs a room cannot answer instead of inventing them', () => {
    const ladder = memoryRoomDepthLadder({ ...base, facts: [] });
    expect(ladder.rungs).toEqual([]);
    expect(ladder.steps).toEqual([]);
    expect(ladder.guard).toBeNull();
  });
});

describe('buildStepCode', () => {
  it('keeps lexicon prose as prose', () => {
    expect(buildStepCode('worst case O(n) — one pass', undefined)).toEqual({
      snippet: null,
      prose: 'worst case O(n) — one pass',
    });
  });

  it('pulls backticked fragments to the front', () => {
    expect(buildStepCode('Push `heappush(h, x)` then pop.', 'python').snippet).toBe(
      'heappush(h, x)',
    );
  });
});
