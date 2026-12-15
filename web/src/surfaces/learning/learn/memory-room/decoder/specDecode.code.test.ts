/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { PROBLEM_ROOM_SELECTION_POLICY } from '@linearbits/shared/assets/problem-room-selections';
import { MEMORY_ROOM_LEXICON } from '@/content/_generated/memoryRoomLexicon';
import { memoryRoomBeacon, memoryRoomProp, loadMemoryRoomSpec } from '@/content/memoryRoomSpecs';
import { rawProblemMemoryRooms } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import { memoryRoomSceneSpecFromRoomSpec } from './specDecode';
import type { MemoryRoomSceneBase, MemoryRoomSceneSpec } from './types';

function baseFor(id: string, assetPath: string): MemoryRoomSceneBase {
  return {
    key: `${id}:primary`,
    assetPath,
    title: id,
    roomName: 'Room',
    kindLabel: 'Problem room',
    encoding: 'encoding',
  };
}

async function decode(id: string, assetPath: string): Promise<MemoryRoomSceneSpec> {
  const spec = await loadMemoryRoomSpec(id);
  if (!spec) throw new Error(`no spec for ${id}`);
  return memoryRoomSceneSpecFromRoomSpec(
    spec,
    baseFor(id, assetPath),
    'legacy',
    MEMORY_ROOM_LEXICON,
  );
}

function fact(scene: MemoryRoomSceneSpec, id: string) {
  const found = scene.facts.find((f) => f.id === id);
  if (!found) throw new Error(`no fact ${id}`);
  return found;
}

describe('specDecode inferred code', () => {
  it('builds a frequency map without unrelated structure cues', async () => {
    const scene = await decode(
      'frequency-counts-core',
      'memory-scenes/problems/frequency-counts.webp',
    );
    expect(fact(scene, 'anchor').value).toContain('frequency map');
    expect(fact(scene, 'anchor').code).toContain('counts.merge');
    expect(fact(scene, 'anchor').detail).not.toContain('stack');
    expect(fact(scene, 'modifier-0').code).toContain('missing key');
    expect(fact(scene, 'prop-0').code).toContain('map key');
  });

  it('counts streamed file tokens instead of scanning a resident string', async () => {
    const scene = await decode(
      'prep-streams-io-count-words-in-file',
      'memory-scenes/problems/count-words-in-file.webp',
    );
    expect(fact(scene, 'anchor').value).toContain('streamed word tokens');
    expect(fact(scene, 'anchor').code).toContain('scanner yields the next');
    expect(fact(scene, 'anchor').code).not.toContain('enumerate(s)');
  });

  it('peels spiral boundaries instead of applying a cell-update rule', async () => {
    const scene = await decode(
      'prep-matrices-print-matrix-in-spiral-order',
      'memory-scenes/problems/spiral-order.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('top, bottom, left, right');
    expect(fact(scene, 'anchor').code).toContain('only if those bounds still exist');
    expect(fact(scene, 'anchor').code).not.toContain('big-head');
  });

  it('states both strict rectangle-overlap comparisons', async () => {
    const scene = await decode(
      'prep-intervals-is-overlapped',
      'memory-scenes/problems/is-overlapped.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('max(p1.x, q1.x) < min(p2.x, q2.x)');
    expect(fact(scene, 'anchor').code).toContain('max(p1.y, q1.y) < min(p2.y, q2.y)');
    expect(fact(scene, 'anchor').code).not.toContain('formula or mapping');
  });

  it('merges linked lists through a dummy tail without an undefined head', async () => {
    const scene = await decode(
      'prep-linked-lists-merge-two-sorted-lists',
      'memory-scenes/problems/merge-two-sorted-lists.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('compare the two sorted heads');
    expect(fact(scene, 'anchor').code).not.toContain('prev, curr, nxt');
    expect(fact(scene, 'prop-0').code).toContain('tail = dummy');
    expect(fact(scene, 'prop-0').code).not.toContain('dummy.next = head');
  });

  it('keeps quickselect on the partition containing the kth-largest rank', async () => {
    const scene = await decode(
      'imp-49-kth-largest-element-in-an-array',
      'memory-scenes/problems/kth-largest.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('continue only on the side containing target');
    expect(fact(scene, 'anchor').code).not.toContain('f(n-1)');
    expect(fact(scene, 'prop-0').code).toContain('pivotIndex == n - k');
    expect(fact(scene, 'prop-0').code).not.toContain('for x in run');
  });

  it('splits duplicate and missing values by a bit rather than a pivot', async () => {
    const scene = await decode(
      'prep-arrays-find-duplicate-and-missing',
      'memory-scenes/problems/find-duplicate-and-missing.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('xorAll & -xorAll');
    expect(fact(scene, 'modifier-0').code).toContain('(value & rightBit) != 0');
    expect(fact(scene, 'modifier-0').code).not.toContain('pivot');
  });

  it('treats rotate-array partitioning as two reversal ranges, not a pivot', async () => {
    const scene = await decode(
      'prep-arrays-rotate-array',
      'memory-scenes/problems/rotate-array.webp',
    );
    expect(fact(scene, 'modifier-1').code).toContain('reverse `[0, k)` and `[k, n)`');
    expect(fact(scene, 'modifier-1').code).not.toContain('swap to keep');
  });

  it('keeps linked-list reversal on saved next pointers instead of array swaps or merges', async () => {
    const scene = await decode(
      'reverse-linked-list',
      'memory-scenes/problems/reverse-linked-list.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('curr.next = prev');
    expect(fact(scene, 'anchor').code).not.toContain('merge by taking');
    expect(fact(scene, 'modifier-0').code).toContain('reverse links');
    expect(fact(scene, 'modifier-0').code).not.toContain('a[l]');
    expect(fact(scene, 'prop-0').code).toContain('nxt = curr.next');
  });

  it('groups anagrams by a fresh count signature for each word', async () => {
    const scene = await decode(
      'prep-strings-group-anagrams',
      'memory-scenes/problems/group-anagrams.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('count signature');
    expect(fact(scene, 'anchor').code).not.toContain('O(1)');
    expect(fact(scene, 'support-0').code).toContain('for each word');
    expect(fact(scene, 'prop-0').code).toContain('groups[signature].append(word)');
    expect(fact(scene, 'prop-0').code).not.toContain('seen.add');
  });

  it('keeps recursive binary search on one sorted half per call', async () => {
    const scene = await decode(
      'binary-search-recursive',
      'memory-scenes/problems/binary-search-recursive.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('return the one recursive call');
    expect(fact(scene, 'anchor').code).not.toContain('f(n-1)');
    expect(fact(scene, 'modifier-0').label).toBe('Sorted input');
    expect(fact(scene, 'modifier-0').code).toContain('already sorted');
    expect(fact(scene, 'modifier-0').code).not.toContain('a.sort()');
  });

  const twoSum = () =>
    decode(
      'two-sum-sorted',
      'memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.webp',
    );

  it('binds the anchor to its beacon and the beacon’s infers line', async () => {
    const scene = await twoSum();
    const anchor = fact(scene, 'anchor');
    expect(anchor.cueId).toBe('long-arms');
    expect(anchor.code).toContain('`l, r`');
    expect(anchor.code).toBe(memoryRoomBeacon('long-arms')?.infers);
  });

  it('gives unbound technique anchors an explicit inference', async () => {
    for (const id of ['bubble-sort', 'selection-sort', 'insertion-sort', 'prep-arrays-jump-game']) {
      const scene = await decode(id, `memory-scenes/problems/${id}.webp`);
      const anchor = fact(scene, 'anchor');
      expect(anchor.code, id).toBeTruthy();
      expect(scene.hotspots.find((hotspot) => hotspot.factId === 'anchor')?.code, id).toBe(
        anchor.code,
      );
    }
  });

  it('maps Jump game room cues to the reachable frontier', async () => {
    const scene = await decode(
      'prep-arrays-jump-game',
      'memory-scenes/problems/arrays/jump-game/alternate/visual-cue-draft.webp',
    );
    for (const id of ['modifier-0', 'prop-0', 'prop-1']) {
      const code = fact(scene, id).code ?? '';
      expect(code, id).toContain('reach');
      expect(code, id).not.toContain('total += x');
      expect(code, id).not.toContain('best = max(best, x)');
    }
  });

  it('maps Generate Parentheses room cues to prefix backtracking', async () => {
    const scene = await decode(
      'imp-34-generate-parentheses',
      'memory-scenes/problems/backtracking/generate-parentheses/extended.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('close < open');
    expect(fact(scene, 'support-0').code).toContain('path.pop()');
    expect(fact(scene, 'support-1').code).toContain('close < open');
    for (const id of ['anchor', 'support-0', 'support-1']) {
      expect(fact(scene, id).code, id).not.toContain('neighbours(node)');
      expect(fact(scene, id).code, id).not.toContain('bound >= best');
    }
  });

  it('maps anagram room cues to paired frequency differences', async () => {
    const scene = await decode(
      'prep-strings-is-anagram',
      'memory-scenes/problems/strings/is-anagram/extended.webp',
    );
    for (const id of ['anchor', 'support-0', 'modifier-0']) {
      const code = fact(scene, id).code ?? '';
      expect(code, id).toContain('count[t[i]]--');
      expect(code, id).not.toContain('enumerate(s)');
    }
    expect(fact(scene, 'prop-0').code).toContain('count');
    expect(fact(scene, 'prop-0').code).not.toContain('seen.add');
  });

  it('maps bipartite room cues to opposite colors and conflict detection', async () => {
    const scene = await decode(
      'is-bipartite',
      'memory-scenes/problems/graphs/is-bipartite/extended.webp',
    );
    expect(fact(scene, 'anchor').code).toContain('opposite color');
    expect(fact(scene, 'anchor').code).toContain('equal colors');
    expect(fact(scene, 'modifier-0').code).toContain('color[nb]');
    expect(fact(scene, 'modifier-0').code).not.toContain('seen.add');
  });

  it('explains the rejected BST numeral without inventing code for depth-scale figures', async () => {
    const rejected = fact(
      await decode('prep-trees-is-bst', 'memory-scenes/problems/trees/prep-trees-is-bst.webp'),
      'support-0',
    );
    expect(rejected.code).toContain('inherited open (low, high)');
    const scale = fact(
      await decode(
        'prep-trees-nary-tree-height',
        'memory-scenes/problems/trees/prep-trees-nary-tree-height.webp',
      ),
      'support-1',
    );
    expect(scale.code).toBeUndefined();
  });

  it('covers every published room’s algorithmic facts and matching hotspots', async () => {
    const algorithmicSlots = new Set([
      'setting',
      'anchor',
      'turn',
      'modifier',
      'prop',
      'climb',
      'trap',
      'null',
    ]);
    let rooms = 0;
    for (const selection of PROBLEM_ROOM_SELECTION_POLICY.selections) {
      const spec = await loadMemoryRoomSpec(selection.itemId);
      expect(spec, selection.itemId).toBeDefined();
      for (const room of rawProblemMemoryRooms(
        selection.itemId,
        selection.title,
        undefined,
        selection.courseId,
      )) {
        const scene = memoryRoomSceneSpecFromRoomSpec(
          spec!,
          {
            ...baseFor(selection.itemId, room.imageLogicalPath),
            key: `${selection.itemId}:${room.id}`,
            assetKey: room.imageAssetKey,
          },
          'legacy',
          MEMORY_ROOM_LEXICON,
        );
        rooms += 1;
        expect(scene.hotspots, scene.key).toHaveLength(scene.facts.length);
        for (const fact of scene.facts) {
          const hotspot = scene.hotspots.find((item) => item.factId === fact.id);
          expect(hotspot, `${scene.key}:${fact.id}`).toBeDefined();
          expect(hotspot?.code, `${scene.key}:${fact.id}`).toBe(fact.code);
          if (algorithmicSlots.has(fact.slot)) {
            expect(fact.code, `${scene.key}:${fact.id}`).toBeTruthy();
          }
        }
      }
    }
    expect(rooms).toBeGreaterThan(400);
  });

  it('binds the setting to its structure and lexicon id', async () => {
    const setting = fact(await twoSum(), 'setting');
    expect(setting.cueId).toBe('pantry-run');
    expect(setting.code).toContain('Array / list');
  });

  it('uses the probe’s meaning as the turn’s code', async () => {
    const scene = await twoSum();
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    expect(fact(scene, 'turn').code).toBe(spec?.probe.means);
    expect(fact(scene, 'turn').code).toBe(scene.probe?.means);
  });

  it('teaches Subsets start-index backtracking rather than graph traversal', async () => {
    const scene = await decode('subsets', 'memory-scenes/problems/backtracking/subsets.webp');
    expect(fact(scene, 'anchor').code).toContain('dfs(i + 1)');
    expect(fact(scene, 'anchor').code).not.toContain('seen');
    expect(fact(scene, 'turn').code).toContain('every call');
  });

  it('states the climb’s worst case and the trap as a do-not', async () => {
    const scene = await twoSum();
    expect(fact(scene, 'climb').code?.startsWith('worst case O(n)')).toBe(true);
    expect(fact(scene, 'trap').code?.startsWith('do not:')).toBe(true);
    expect(fact(scene, 'trap').code).toBe(`do not: ${fact(scene, 'trap').value}`);
  });

  it('mirrors fact code onto the matching hotspot', async () => {
    const scene = await twoSum();
    const withCode = scene.facts.filter((f) => f.code);
    expect(withCode.length).toBeGreaterThan(0);
    for (const f of withCode) {
      const dot = scene.hotspots.find((h) => h.factId === f.id);
      expect(dot, f.id).toBeDefined();
      expect(dot?.code).toBe(f.code);
    }
    for (const dot of scene.hotspots) {
      const f = fact(scene, dot.factId!);
      expect(dot.code).toBe(f.code);
    }
  });

  it('leaves facts without a lexicon inference code-free', async () => {
    const scene = await twoSum();
    for (const id of ['data', 'oddity', 'tone', 'rug']) {
      expect(fact(scene, id).code, id).toBeUndefined();
      expect(scene.hotspots.find((h) => h.factId === id)?.code, id).toBeUndefined();
    }
  });

  it('binds a prop to the lexicon prop’s infers line', async () => {
    const scene = await decode(
      'course-schedule',
      'memory-scenes/problems/graphs/course-schedule.webp',
    );
    const prop = fact(scene, 'prop-0');
    const known = memoryRoomProp('edge-list-on-the-desk');
    expect(known?.infers).toBeTruthy();
    expect(prop.cueId).toBe('edge-list-on-the-desk');
    expect(prop.code).toBe(known?.infers);
    expect(scene.hotspots.find((h) => h.factId === 'prop-0')?.code).toBe(known?.infers);
  });

  it('binds a null marker to Mr. Null and the null-doorway beacon', async () => {
    const scene = await decode('n-queens', 'memory-scenes/problems/backtracking/n-queens.webp');
    const nullFact = fact(scene, 'null');
    expect(nullFact.slot).toBe('null');
    expect(nullFact.cueId).toBe('mr-null');
    expect(nullFact.code).toBe(memoryRoomBeacon('null-doorway')?.infers);
    expect(nullFact.code).toContain('if not valid(choice)');
  });

  it('binds modifier cues like sorting to backticked code and mirrors onto hotspot', async () => {
    const scene = await decode(
      'three-sum-core',
      'memory-scenes/problems/sorting/three-sum-core/extended.75ab15404fd8.webp',
    );
    const sortingFact = fact(scene, 'modifier-0');
    expect(sortingFact.slot).toBe('modifier');
    expect(sortingFact.label).toBe('Sorting');
    expect(sortingFact.code).toContain('`a.sort()`');
    const dot = scene.hotspots.find((h) => h.factId === 'modifier-0');
    expect(dot?.code).toBe(sortingFact.code);
  });
});
