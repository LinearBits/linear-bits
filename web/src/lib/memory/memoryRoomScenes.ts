/**
 * The memory-room registry: every named room a problem can be filed under.
 *
 * A room is one painting in the catalog. `folder` + `id` names the canonical
 * plate; anything published as `<id>-<variant>.webp` in the same folder (or
 * `memory-scenes/alternatives/<id>-alt-NN.webp`) is a re-shoot of the SAME room
 * that a learner may prefer instead. Nothing here enumerates those variants —
 * they are discovered from the catalog manifest at read time, so publishing a
 * new painting is all it takes to offer another room.
 */

type MemoryRoomSceneKind = 'technique' | 'structure';

export type MemoryRoomSceneDef = Readonly<{
  /** Catalog basename, and the persisted room id when this plate is picked. */
  id: string;
  kind: MemoryRoomSceneKind;
  /** Folder under `memory-scenes/`. */
  folder: 'algorithms-house' | 'data-structures-cabin' | 'design';
  /** Room name shown in the dialog header. */
  name: string;
  /** One line naming what the room encodes. */
  blurb: string;
  /**
   * Extra filename prefixes holding themed re-shoots of this room, for the
   * cases where the art was published under a different stem than the id
   * (`binary-tree-*` plates belong to the `binary-search-tree` room).
   */
  variantPrefixes?: readonly string[];
}>;

export const MEMORY_ROOM_SCENES: readonly MemoryRoomSceneDef[] = [
  // ── Algorithms House — one hall per technique ──────────────────────────────
  {
    id: 'two-pointers',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Two Pointers Hall',
    blurb: 'Two walkers start at opposite ends and close on the answer.',
  },
  {
    id: 'sliding-window',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Sliding Window Gallery',
    blurb: 'A frame slides along the row, letting one end in as the other leaves.',
  },
  {
    id: 'prefix-sum',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Prefix Sum Ledger',
    blurb: 'Running totals on the wall turn any range into one subtraction.',
  },
  {
    id: 'hash-map',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Hash Map Cloakroom',
    blurb: 'Every value gets a numbered hook, so the lookup is instant.',
  },
  {
    id: 'sort-then-solve',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Sorting Workshop',
    blurb: 'Order the room first; the answer becomes a single sweep.',
  },
  {
    id: 'binary-search',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Binary Search Staircase',
    blurb: 'Halve the corridor at every step until one door is left.',
  },
  {
    id: 'monotonic-stack',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Monotonic Stack Tower',
    blurb: 'Shorter blocks are evicted so the tower only ever climbs.',
  },
  {
    id: 'merge-intervals',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Interval Merge Yard',
    blurb: 'Overlapping spans are fused into one longer span.',
  },
  {
    id: 'intervals',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Interval Timetable',
    blurb: 'Sorted starts and ends on one board decide every overlap.',
  },
  {
    id: 'top-k',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Top-K Podium',
    blurb: 'A heap of size K keeps only the contenders that still matter.',
  },
  {
    id: 'fast-slow-pointers',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Fast & Slow Track',
    blurb: 'One runner at double speed meets the other only inside a loop.',
  },
  {
    id: 'reverse-linked-list',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Reversal Workshop',
    blurb: 'Every arrow is flipped one node at a time, holding three hands.',
  },
  {
    id: 'trie',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Trie Library',
    blurb: 'Shared prefixes share a corridor; the branch is the next letter.',
  },
  {
    id: 'bit-manipulation',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Bit Manipulation Forge',
    blurb: 'Switches flipped in place — mask, shift, and cancel.',
  },
  {
    id: 'breadth-first-search',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'BFS Ripple Pool',
    blurb: 'A queue spreads outward one ring at a time, so first found is nearest.',
  },
  {
    id: 'depth-first-search',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'DFS Cave',
    blurb: 'Follow one tunnel to its end, then unwind and take the next.',
  },
  {
    id: 'graph-coloring',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Two-Colour Studio',
    blurb: 'Neighbours must differ — a clash proves the graph is not bipartite.',
  },
  {
    id: 'topological-sort',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Topological Order Dock',
    blurb: 'Nothing ships until everything it depends on has shipped.',
  },
  {
    id: 'union-find',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Union-Find Guildhall',
    blurb: 'Every member points at one leader; merging joins two banners.',
  },
  {
    id: 'minimum-spanning-tree',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Spanning Tree Bridgeworks',
    blurb: 'Cheapest safe links only — never one that closes a cycle.',
  },
  {
    id: 'dijkstra',
    kind: 'technique',
    folder: 'algorithms-house',
    name: "Dijkstra's Lantern Road",
    blurb: 'Always expand the cheapest frontier lantern next.',
  },
  {
    id: 'greedy-choice',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Greedy Choice Market',
    blurb: 'Take the locally best deal and never look back.',
  },
  {
    id: 'greedy',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Greedy Stall',
    blurb: 'One rule, applied every step, that provably never regrets.',
  },
  {
    id: 'backtracking',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Backtracking Maze',
    blurb: 'Choose, explore, undo — and prune the moment a rule breaks.',
  },
  {
    id: 'dynamic-programming',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Dynamic Programming Vault',
    blurb: 'Every solved subproblem is filed once and re-read for free.',
  },
  {
    id: 'divide-and-conquer',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Divide & Conquer Hall',
    blurb: 'Split into halves, solve each, then merge the two answers.',
  },
  {
    id: 'directed-cycle-detection',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Cycle Detection Watchtower',
    blurb: 'A node still on the current path means the trail loops back.',
  },
  {
    id: 'math',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Number Theory Observatory',
    blurb: 'Digits, bases, and remainders read off the instruments.',
  },
  {
    id: 'graphs',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Graph Atrium',
    blurb: 'Nodes and edges laid out before any traversal begins.',
  },
  {
    id: 'algorithms',
    kind: 'technique',
    folder: 'algorithms-house',
    name: 'Algorithms House',
    blurb: 'The entrance hall every technique room opens off.',
  },
  {
    id: 'design',
    kind: 'technique',
    folder: 'design',
    name: 'System Design Floor',
    blurb: 'Objects, invariants, and the operations they must keep O(1).',
  },

  // ── Data Structures Cabin — one room per structure ─────────────────────────
  {
    id: 'array',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Array Room',
    blurb: 'Numbered shelves in a row — any index reached in one step.',
  },
  {
    id: 'dynamic-array',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Dynamic Array Room',
    blurb: 'When the shelf fills, a bigger shelf takes over the contents.',
  },
  {
    id: 'linked-list',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Linked List Room',
    blurb: 'Each carriage knows only the next one; there is no index.',
  },
  {
    id: 'stack',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Stack Room',
    blurb: 'Last in, first out — only the top of the pile is reachable.',
  },
  {
    id: 'queue',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Queue Room',
    blurb: 'First in, first out — join at the back, leave at the front.',
  },
  {
    id: 'hash-table',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Hash Table Room',
    blurb: 'A key is hashed straight to its drawer, collisions chained behind.',
  },
  {
    id: 'set',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Set Room',
    blurb: 'Membership only — a duplicate simply never lands twice.',
  },
  {
    id: 'binary-search-tree',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Binary Tree Room',
    blurb: 'Smaller left, larger right — the search halves at every node.',
    variantPrefixes: ['binary-tree-'],
  },
  {
    id: 'heap',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Heap Room',
    blurb: 'The extreme value always surfaces to the root of the pile.',
  },
  {
    id: 'graph',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Graph Room',
    blurb: 'Rooms joined by corridors — cycles and all.',
  },
  {
    id: 'matrix',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Matrix Room',
    blurb: 'A grid addressed by row and column, walked in four directions.',
  },
  {
    id: 'string',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'String Room',
    blurb: 'Characters in a fixed sequence; a slice is a new sequence.',
  },
  {
    id: 'tries',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Trie Room',
    blurb: 'One node per letter, shared as far as two words agree.',
  },
  {
    id: 'database',
    kind: 'structure',
    folder: 'data-structures-cabin',
    name: 'Database Room',
    blurb: 'Rows, indexes, and the joins that read them together.',
  },
] as const;

const SCENE_BY_ID = new Map(MEMORY_ROOM_SCENES.map((scene) => [scene.id, scene]));

export function memoryRoomScene(id: string): MemoryRoomSceneDef | undefined {
  return SCENE_BY_ID.get(id);
}
