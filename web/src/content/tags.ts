import { hasOwn } from '@/lib/runtime/hasOwn';

export type TagKind = 'pattern' | 'structure' | 'skill' | 'meta';

export interface Tag {
  id: string;
  label: string;
  kind: TagKind;
}

/**
 * Known tags. Items reference tags by id; unknown ids degrade gracefully via
 * getTag(). Add new tags here — the catalog indexes whatever items use.
 */
const TAGS: Readonly<Record<string, Readonly<Tag>>> = {
  graph: { id: 'graph', label: 'Graph', kind: 'structure' },
  queue: { id: 'queue', label: 'Queue', kind: 'structure' },
  stack: { id: 'stack', label: 'Stack', kind: 'structure' },
  tree: { id: 'tree', label: 'Tree', kind: 'structure' },
  heap: { id: 'heap', label: 'Heap', kind: 'structure' },
  'priority-queue': { id: 'priority-queue', label: 'Priority queue', kind: 'structure' },
  trie: { id: 'trie', label: 'Trie', kind: 'structure' },
  array: { id: 'array', label: 'Array', kind: 'structure' },
  grid: { id: 'grid', label: 'Grid', kind: 'structure' },
  string: { id: 'string', label: 'String', kind: 'structure' },
  'linked-list': { id: 'linked-list', label: 'Linked list', kind: 'structure' },
  intervals: { id: 'intervals', label: 'Intervals', kind: 'structure' },
  database: { id: 'database', label: 'Database', kind: 'structure' },
  sql: { id: 'sql', label: 'SQL', kind: 'skill' },
  joins: { id: 'joins', label: 'Joins', kind: 'pattern' },
  'anti-join': { id: 'anti-join', label: 'Anti join', kind: 'pattern' },
  aggregation: { id: 'aggregation', label: 'Aggregation', kind: 'pattern' },
  subquery: { id: 'subquery', label: 'Subquery', kind: 'pattern' },
  'window-functions': { id: 'window-functions', label: 'Window functions', kind: 'pattern' },
  cte: { id: 'cte', label: 'CTE', kind: 'pattern' },
  'recursive-cte': { id: 'recursive-cte', label: 'Recursive CTE', kind: 'pattern' },
  bfs: { id: 'bfs', label: 'BFS', kind: 'pattern' },
  dfs: { id: 'dfs', label: 'DFS', kind: 'pattern' },
  '2-coloring': { id: '2-coloring', label: '2-coloring', kind: 'pattern' },
  'union-find': { id: 'union-find', label: 'Union-Find', kind: 'pattern' },
  'topological-sort': { id: 'topological-sort', label: 'Topological sort', kind: 'pattern' },
  'shortest-path': { id: 'shortest-path', label: 'Shortest path', kind: 'pattern' },
  dijkstra: { id: 'dijkstra', label: 'Dijkstra', kind: 'pattern' },
  mst: { id: 'mst', label: 'Minimum spanning tree', kind: 'pattern' },
  'binary-search': { id: 'binary-search', label: 'Binary search', kind: 'pattern' },
  'two-pointers': { id: 'two-pointers', label: 'Two pointers', kind: 'pattern' },
  'sliding-window': { id: 'sliding-window', label: 'Sliding window', kind: 'pattern' },
  sorting: { id: 'sorting', label: 'Sorting', kind: 'pattern' },
  dp: { id: 'dp', label: 'Dynamic programming', kind: 'pattern' },
  greedy: { id: 'greedy', label: 'Greedy', kind: 'pattern' },
  backtracking: { id: 'backtracking', label: 'Backtracking', kind: 'pattern' },
  recursion: { id: 'recursion', label: 'Recursion', kind: 'skill' },
  'cycle-detection': { id: 'cycle-detection', label: 'Cycle detection', kind: 'skill' },
};

function normalizeTagId(id: string): string {
  return id.trim().toLowerCase();
}

function formatUnknownTagLabel(id: string): string {
  const words = id
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean);
  if (words.length === 0) return 'Tag';
  return words
    .map((word) =>
      word.length <= 3 && word === word.toLowerCase()
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

export function getTag(id: string): Tag {
  const key = normalizeTagId(id);
  // Own keys only: `TAGS['constructor']` is the inherited Object function.
  return hasOwn(TAGS, key)
    ? TAGS[key]!
    : { id: key || 'unknown', label: formatUnknownTagLabel(key), kind: 'meta' };
}
