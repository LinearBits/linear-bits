import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IMPORTED_DATA } from '../../../../../../../../packages/anim-animations/src/imported/manifest';
import { PREP_DATA } from '../../../../../../../../packages/anim-animations/src/imported/prepManifest';
import { ARRAY_MEMORY_PROBLEMS } from '@/content/memorizeArrayData';
import { broadMemoryNotes } from './broadMemoryNotes';
import { hasMemoryRoomNotes, memoryRoomNotes } from './memoryRoomNotes';

const assetsDir = fileURLToPath(
  new URL('../../../../../../../public/assets/typealong', import.meta.url),
);
const coveredSources = [
  ...PREP_DATA.filter((problem) => problem.topic === 'arrays'),
  ...IMPORTED_DATA.filter(
    (problem) => problem.category === 'graph' || problem.category === 'dynamic-programming',
  ),
];

const cuesFor = (id: string) => {
  const problem = coveredSources.find((entry) => entry.id === id);
  expect(problem).toBeTruthy();
  return [...memoryRoomNotes(id, problem?.code ?? '')].map(
    ([line, note]) => [problem?.code.split('\n')[line]?.trim(), note.cue] as const,
  );
};

describe('Arrays, Graphs, and DP Type Along memory cues', () => {
  it('covers every authored array and imported graph or DP item', () => {
    for (const problem of ARRAY_MEMORY_PROBLEMS)
      expect(hasMemoryRoomNotes(problem.id), problem.id).toBe(true);
    for (const problem of coveredSources)
      expect(hasMemoryRoomNotes(problem.id), problem.id).toBe(true);
    expect(broadMemoryNotes('__proto__', 'return nil').size).toBe(0);
  });

  it('anchors the broad cues to real source lines and existing family art', () => {
    for (const problem of coveredSources) {
      const lines = problem.code.split('\n');
      const notes = broadMemoryNotes(problem.id, problem.code);
      expect(notes.size, problem.id).toBeGreaterThanOrEqual(2);
      for (const [line, note] of notes) {
        expect(lines[line]?.trim(), `${problem.id}:${line + 1}`).toBeTruthy();
        expect(note.detail, `${problem.id}:${line + 1}`).toBeTruthy();
        expect(existsSync(join(assetsDir, note.art.asset)), note.art.asset).toBe(true);
      }
    }
  });

  it('places traversal and recurrence scenes on their decisive lines', () => {
    expect(cuesFor('imp-0-01-bfs-shortest-reach')).toEqual(
      expect.arrayContaining([
        ['for len(q) > 0 {', 'broad-loop'],
        ['for _, nb := range adj[cur] {', 'broad-inner'],
        ['if dist[nb] == -1 {', 'broad-gate'],
        ['dist[nb] = dist[cur] + 6', 'broad-action'],
      ]),
    );
    expect(cuesFor('imp-60-coin-change-ii')).toEqual(
      expect.arrayContaining([
        ['for _, coin := range coins {', 'broad-loop'],
        ['for i := coin; i <= n; i++ {', 'broad-inner'],
        ['dp[i] += dp[i-coin]', 'broad-action'],
      ]),
    );
    expect(cuesFor('imp-0-02-clone-graph')).toEqual(
      expect.arrayContaining([
        ['for _, nb := range n.Neighbors {', 'broad-loop'],
        ['copy.Neighbors = append(copy.Neighbors, btCloneGraph(nb, memo))', 'broad-action'],
      ]),
    );
    expect(cuesFor('prep-arrays-reverse-array')).toEqual(
      expect.arrayContaining([['nums[i], nums[j] = nums[j], nums[i]', 'broad-action']]),
    );
  });

  it('skips loops that only fill a fresh table and the heap plumbing above the solution', () => {
    const dijkstra = cuesFor('imp-6-find-shortest-path-with-dijkstra-s');
    expect(dijkstra).toEqual(
      expect.arrayContaining([
        ['dist := make([]int, len(adj))', 'broad-setup'],
        ['for h.Len() > 0 {', 'broad-loop'],
        ['for _, e := range adj[cur.node] {', 'broad-inner'],
        ['dist[e.Next] = nd', 'broad-action'],
      ]),
    );
    expect(dijkstra.map(([line]) => line)).not.toContain('old := *h');
    expect(dijkstra.map(([line]) => line)).not.toContain('for i := range dist {');

    expect(cuesFor('imp-5-swim-in-rising-water')).toEqual(
      expect.arrayContaining([['for h.Len() > 0 {', 'broad-loop']]),
    );
    expect(cuesFor('imp-18-number-of-good-paths').map(([line]) => line)).not.toContain(
      'for i := range parent {',
    );
    const regex = cuesFor('imp-82-regular-expression-matching');
    expect(regex.map(([, cue]) => cue)).not.toContain('broad-loop');
    expect(regex.map(([, cue]) => cue)).not.toContain('broad-inner');
    expect(regex.map(([line]) => line)).not.toContain('memo[i][j] = -1');
    expect(cuesFor('prep-arrays-find-duplicate-and-missing')).toEqual(
      expect.arrayContaining([['for _, v := range nums {', 'broad-loop']]),
    );
  });

  it('treats any-language constant fills as setup, not the sweep', () => {
    const python = [
      'def solve(nums):',
      '    n = len(nums)',
      '    dp = [0] * (n + 1)',
      '    for i in range(n + 1):',
      "        dp[i] = float('inf')",
      '    for x in nums:',
      '        dp[x] = min(dp[x], x)',
      '    return dp[n]',
    ].join('\n');
    const notes = broadMemoryNotes('prep-arrays-find-duplicate-and-missing', python);
    expect(notes.get(3)?.cue).toBeUndefined();
    expect(notes.get(5)?.cue).toBe('broad-loop');
    const java = [
      'int[] solve(int[] nums) {',
      '    int[] best = new int[nums.length];',
      '    for (int i = 0; i < best.length; i++) { best[i] = Integer.MAX_VALUE; }',
      '    for (int x : nums) {',
      '        best[x % best.length] = x;',
      '    }',
      '    return best;',
      '}',
    ].join('\n');
    const javaNotes = broadMemoryNotes('prep-arrays-find-duplicate-and-missing', java);
    expect(javaNotes.get(2)).toBeUndefined();
    expect(javaNotes.get(3)?.cue).toBe('broad-loop');
  });

  it('skips adjacency-build loops and sweeps the ready queue', () => {
    expect(cuesFor('imp-15-find-all-possible-recipes-from-given-supplies')).toEqual(
      expect.arrayContaining([
        ['for len(q) > 0 {', 'broad-loop'],
        ['for _, nb := range adj[cur] {', 'broad-inner'],
        ['if inDeg[nb] == 0 {', 'broad-gate'],
      ]),
    );
    expect(cuesFor('imp-20-course-schedule')).toEqual(
      expect.arrayContaining([
        ['for len(q) > 0 {', 'broad-loop'],
        ['for _, nb := range adj[v] {', 'broad-inner'],
        ['if indeg[nb] == 0 {', 'broad-gate'],
      ]),
    );
    expect(cuesFor('imp-19-maximum-score-of-a-node-sequence')).toEqual(
      expect.arrayContaining([['for _, a := range top3[u] {', 'broad-inner']]),
    );
    for (const id of [
      'imp-15-find-all-possible-recipes-from-given-supplies',
      'imp-18-number-of-good-paths',
      'imp-19-maximum-score-of-a-node-sequence',
      'imp-20-course-schedule',
    ]) {
      const built = cuesFor(id).map(([line]) => line);
      expect(built, id).not.toContain('adj[e[0]] = append(adj[e[0]], e[1])');
      expect(built, id).not.toContain('adj[ing] = append(adj[ing], r)');
      expect(built, id).not.toContain('u, v := e[0], e[1]');
      expect(built, id).not.toContain('course, pre := p[0], p[1]');
    }
  });

  it('keeps an adjacency build that is the whole solution, in any language', () => {
    const python = [
      'def build(n, edges):',
      '    graph = [[] for _ in range(n)]',
      '    for u, v in edges:',
      '        graph[u].append(v)',
      '    queue = [0]',
      '    while queue:',
      '        node = queue.pop()',
      '        for nb in graph[node]:',
      '            queue.append(nb)',
      '    return graph',
    ].join('\n');
    const notes = broadMemoryNotes('imp-20-course-schedule', python);
    expect(notes.get(2)).toBeUndefined();
    expect(notes.get(5)?.cue).toBe('broad-loop');
    const java = [
      'List<List<Integer>> build(int n, int[][] edges) {',
      '    List<List<Integer>> graph = new ArrayList<>();',
      '    for (int[] e : edges) {',
      '        graph.get(e[0]).add(e[1]);',
      '    }',
      '    return graph;',
      '}',
    ].join('\n');
    expect(broadMemoryNotes('imp-20-course-schedule', java).get(2)?.cue).toBe('broad-loop');
  });
});
