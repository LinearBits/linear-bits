import { CATEGORY_UNLOCK_EDGES } from '@/content/taxonomy';
import type { Difficulty, Item } from '@/content/types';

export interface RoadmapNodeSpec {
  readonly id: string;
  readonly label: string;
  readonly shortDesc: string;
  /** Row tier (0 = top foundation, increasing downward). */
  readonly tier: number;
  /** Horizontal slot index inside its tier (0-based, centered automatically). */
  readonly col: number;
  readonly group:
    | 'foundations'
    | 'linear'
    | 'trees-heaps'
    | 'search-graphs'
    | 'optimization'
    | 'applied';
}

export interface RoadmapNodeLayout extends RoadmapNodeSpec {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly Item[];
  readonly total: number;
  readonly solved: number;
  readonly attempted: number;
  readonly difficulty: Readonly<Record<Difficulty, { total: number; solved: number }>>;
  readonly prereqIds: readonly string[];
  readonly dependentIds: readonly string[];
  readonly status: 'mastered' | 'in-progress' | 'recommended' | 'todo';
}

interface RoadmapEdgeLayout {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly path: string;
}

export interface SkillRoadmapGraph {
  readonly nodes: readonly RoadmapNodeLayout[];
  readonly edges: readonly RoadmapEdgeLayout[];
  readonly width: number;
  readonly height: number;
  readonly totalProblems: number;
  readonly solvedProblems: number;
  readonly recommendedNodeId: string | null;
}

/**
 * NeetCode-style DSA Skill Tree topology anchored directly on LinearBits'
 * canonical categories and `CATEGORY_UNLOCK_EDGES` from `taxonomy.ts`.
 */
export const ROADMAP_NODE_SPECS: readonly RoadmapNodeSpec[] = [
  // Tier 0 — Universal Root
  {
    id: 'arrays',
    label: 'Arrays & Two Pointers',
    shortDesc: 'Indexing, in-place pointers & scans',
    tier: 0,
    col: 0,
    group: 'foundations',
  },
  // Tier 1 — Direct array derivatives
  {
    id: 'strings',
    label: 'Strings',
    shortDesc: 'Parsing, palindromes & rolling chars',
    tier: 1,
    col: 0,
    group: 'foundations',
  },
  {
    id: 'sliding-window',
    label: 'Sliding Window',
    shortDesc: 'Dynamic & fixed subarray bounds',
    tier: 1,
    col: 1,
    group: 'foundations',
  },
  {
    id: 'prefix-sum',
    label: 'Prefix Sum',
    shortDesc: 'Cumulative range & subarray sums',
    tier: 1,
    col: 2,
    group: 'foundations',
  },
  {
    id: 'sorting',
    label: 'Sorting',
    shortDesc: 'Order statistics & custom comparators',
    tier: 1,
    col: 3,
    group: 'foundations',
  },
  // Tier 2 — Core lookup & ordered search
  {
    id: 'hash-maps',
    label: 'Hash Maps',
    shortDesc: 'O(1) frequency, complements & grouping',
    tier: 2,
    col: 0,
    group: 'linear',
  },
  {
    id: 'intervals',
    label: 'Intervals',
    shortDesc: 'Merge, sweep-line & room scheduling',
    tier: 2,
    col: 1,
    group: 'linear',
  },
  {
    id: 'binary-search',
    label: 'Binary Search',
    shortDesc: 'Monotonic boundaries & search on answer',
    tier: 2,
    col: 2,
    group: 'linear',
  },
  {
    id: 'matrices',
    label: 'Matrices & Grids',
    shortDesc: '2D traversal, rotation & spirals',
    tier: 2,
    col: 3,
    group: 'linear',
  },
  // Tier 3 — Pointer structures & stacks
  {
    id: 'linked-lists',
    label: 'Linked Lists',
    shortDesc: 'Rewiring, fast/slow pointers & merges',
    tier: 3,
    col: 0,
    group: 'linear',
  },
  {
    id: 'stacks-queues',
    label: 'Stacks & Queues',
    shortDesc: 'Monotonic stacks, matching & BFS queues',
    tier: 3,
    col: 1,
    group: 'linear',
  },
  {
    id: 'math',
    label: 'Math & Bitwise',
    shortDesc: 'Fast power, arithmetic & bit tricks',
    tier: 3,
    col: 2,
    group: 'applied',
  },
  // Tier 4 — Hierarchical structures
  {
    id: 'trees',
    label: 'Trees & BSTs',
    shortDesc: 'DFS/BFS traversals, LCA & serialization',
    tier: 4,
    col: 0,
    group: 'trees-heaps',
  },
  {
    id: 'graphs',
    label: 'Graphs',
    shortDesc: 'BFS/DFS, topological sort, Union-Find & Dijkstra',
    tier: 4,
    col: 1,
    group: 'search-graphs',
  },
  // Tier 5 — Tree extensions & decision search
  {
    id: 'tries',
    label: 'Tries',
    shortDesc: 'Prefix search & dictionary indexing',
    tier: 5,
    col: 0,
    group: 'trees-heaps',
  },
  {
    id: 'heaps',
    label: 'Heaps / Priority Queue',
    shortDesc: 'Top-K, streaming medians & schedulers',
    tier: 5,
    col: 1,
    group: 'trees-heaps',
  },
  {
    id: 'backtracking',
    label: 'Backtracking',
    shortDesc: 'Subsets, permutations & constraint pruning',
    tier: 5,
    col: 2,
    group: 'search-graphs',
  },
  // Tier 6 — Optimization & synthesis
  {
    id: 'dynamic-programming',
    label: 'Dynamic Programming',
    shortDesc: '1D/2D states, memoization & transitions',
    tier: 6,
    col: 0,
    group: 'optimization',
  },
  {
    id: 'greedy',
    label: 'Greedy',
    shortDesc: 'Local optimal choices & exchange proofs',
    tier: 6,
    col: 1,
    group: 'optimization',
  },
  // Tier 7 — Systems & Applied Data
  {
    id: 'design',
    label: 'System & DS Design',
    shortDesc: 'LRU cache, rate limiters & stateful APIs',
    tier: 7,
    col: 0,
    group: 'applied',
  },
  {
    id: 'streams-io',
    label: 'Streams & Iterators',
    shortDesc: 'Online streams, k-way merges & iterators',
    tier: 7,
    col: 1,
    group: 'applied',
  },
  {
    id: 'database',
    label: 'SQL & Databases',
    shortDesc: 'Joins, windows & relational aggregation',
    tier: 7,
    col: 2,
    group: 'applied',
  },
];

/**
 * Supplemental pedagogical edges linking the extra DSA topics (`matrices`, `math`,
 * `graphs`, `streams-io`, `database`) into `CATEGORY_UNLOCK_EDGES` so the skill
 * tree forms one cohesive NeetCode-style prerequisite DAG.
 */
const SUPPLEMENTAL_ROADMAP_EDGES: ReadonlyArray<readonly [string, string]> = [
  ['arrays', 'prefix-sum'],
  ['arrays', 'matrices'],
  ['sorting', 'intervals'],
  ['hash-maps', 'stacks-queues'],
  ['stacks-queues', 'graphs'],
  ['matrices', 'graphs'],
  ['trees', 'heaps'],
  ['trees', 'backtracking'],
  ['backtracking', 'dynamic-programming'],
  ['intervals', 'greedy'],
  ['heaps', 'streams-io'],
  ['heaps', 'design'],
  ['hash-maps', 'design'],
  ['hash-maps', 'database'],
  ['sorting', 'math'],
];

const SKILL_ROADMAP_EDGES: ReadonlyArray<readonly [string, string]> = (() => {
  const seen = new Set<string>();
  const out: Array<readonly [string, string]> = [];
  for (const edge of [...CATEGORY_UNLOCK_EDGES, ...SUPPLEMENTAL_ROADMAP_EDGES]) {
    const key = `${edge[0]}->${edge[1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(edge);
  }
  return out;
})();

const NODE_WIDTH = 204;
const NODE_HEIGHT = 76;
const H_GAP = 28;
const V_GAP = 46;
const PAD_X = 32;
const PAD_Y = 28;

export interface BuildSkillRoadmapInput {
  readonly itemsByCategory: ReadonlyMap<string, readonly Item[]>;
  readonly solvedIds: ReadonlySet<string>;
  readonly attemptedIds: ReadonlySet<string>;
  /** Optional item filter set (e.g. Core 75, Interview 150, Free 24, or a custom list). */
  readonly sheetItemIds?: ReadonlySet<string> | null;
}

const DIFF_ORDER: Readonly<Record<string, number>> = { Easy: 0, Medium: 1, Hard: 2 };

export function buildSkillRoadmap(input: BuildSkillRoadmapInput): SkillRoadmapGraph {
  const { itemsByCategory, solvedIds, attemptedIds, sheetItemIds } = input;

  // Group active specs by tier (keep only nodes that have items in the catalog,
  // or keep all 22 when no sheet filter is active so the full tree stays stable).
  const activeSpecs = ROADMAP_NODE_SPECS.filter((spec) => {
    const raw = itemsByCategory.get(spec.id) ?? [];
    if (!sheetItemIds) return raw.length > 0;
    return raw.some((item) => sheetItemIds.has(item.id));
  });
  const activeIdSet = new Set(activeSpecs.map((s) => s.id));

  const prereqsByNode = new Map<string, string[]>();
  const dependentsByNode = new Map<string, string[]>();
  for (const [from, to] of SKILL_ROADMAP_EDGES) {
    if (!activeIdSet.has(from) || !activeIdSet.has(to)) continue;
    const p = prereqsByNode.get(to) ?? [];
    p.push(from);
    prereqsByNode.set(to, p);
    const d = dependentsByNode.get(from) ?? [];
    d.push(to);
    dependentsByNode.set(from, d);
  }

  // Group into contiguous tiers so filtered sheets don't leave empty vertical gaps.
  const tierMap = new Map<number, RoadmapNodeSpec[]>();
  for (const spec of activeSpecs) {
    const list = tierMap.get(spec.tier) ?? [];
    list.push(spec);
    tierMap.set(spec.tier, list);
  }
  const orderedTiers = [...tierMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, list]) => list.sort((a, b) => a.col - b.col));

  const maxCols = Math.max(1, ...orderedTiers.map((row) => row.length));
  const canvasWidth = PAD_X * 2 + maxCols * NODE_WIDTH + Math.max(0, maxCols - 1) * H_GAP;
  const canvasHeight =
    PAD_Y * 2 + orderedTiers.length * NODE_HEIGHT + Math.max(0, orderedTiers.length - 1) * V_GAP;

  const rawProgress = new Map<
    string,
    { total: number; solved: number; attempted: number; items: Item[] }
  >();
  let totalProblems = 0;
  let solvedProblems = 0;

  for (const spec of activeSpecs) {
    const base = itemsByCategory.get(spec.id) ?? [];
    const filtered = (sheetItemIds ? base.filter((it) => sheetItemIds.has(it.id)) : [...base]).sort(
      (a, b) =>
        (DIFF_ORDER[a.difficulty ?? 'Medium'] ?? 1) - (DIFF_ORDER[b.difficulty ?? 'Medium'] ?? 1) ||
        a.title.localeCompare(b.title),
    );
    let solved = 0;
    let attempted = 0;
    for (const item of filtered) {
      if (solvedIds.has(item.id)) solved += 1;
      else if (attemptedIds.has(item.id)) attempted += 1;
    }
    totalProblems += filtered.length;
    solvedProblems += solved;
    rawProgress.set(spec.id, { total: filtered.length, solved, attempted, items: filtered });
  }

  // Determine the single best "Recommended Next" node: first non-mastered node in
  // topological tier order whose prerequisites are at least started (or has none).
  let recommendedNodeId: string | null = null;
  for (const row of orderedTiers) {
    for (const spec of row) {
      const prog = rawProgress.get(spec.id);
      if (!prog || prog.total === 0 || prog.solved >= prog.total) continue;
      const prereqs = prereqsByNode.get(spec.id) ?? [];
      const prereqsReady =
        prereqs.length === 0 ||
        prereqs.every((pid) => {
          const pp = rawProgress.get(pid);
          return (
            !pp ||
            pp.total === 0 ||
            pp.solved >= Math.min(2, pp.total) ||
            pp.solved / pp.total >= 0.4
          );
        });
      if (prereqsReady) {
        recommendedNodeId = spec.id;
        break;
      }
    }
    if (recommendedNodeId) break;
  }

  const nodeLayouts: RoadmapNodeLayout[] = [];
  const nodeById = new Map<string, RoadmapNodeLayout>();

  orderedTiers.forEach((row, rowIndex) => {
    const rowWidth = row.length * NODE_WIDTH + Math.max(0, row.length - 1) * H_GAP;
    const startX = Math.round((canvasWidth - rowWidth) / 2);
    const y = PAD_Y + rowIndex * (NODE_HEIGHT + V_GAP);

    row.forEach((spec, idx) => {
      const x = startX + idx * (NODE_WIDTH + H_GAP);
      const prog = rawProgress.get(spec.id) ?? { total: 0, solved: 0, attempted: 0, items: [] };
      const difficulty = {
        Easy: { total: 0, solved: 0 },
        Medium: { total: 0, solved: 0 },
        Hard: { total: 0, solved: 0 },
      };
      for (const item of prog.items) {
        if (
          item.difficulty === 'Easy' ||
          item.difficulty === 'Medium' ||
          item.difficulty === 'Hard'
        ) {
          difficulty[item.difficulty].total += 1;
          if (solvedIds.has(item.id)) difficulty[item.difficulty].solved += 1;
        }
      }
      const status: RoadmapNodeLayout['status'] =
        prog.total > 0 && prog.solved >= prog.total
          ? 'mastered'
          : spec.id === recommendedNodeId
            ? 'recommended'
            : prog.solved > 0 || prog.attempted > 0
              ? 'in-progress'
              : 'todo';

      const layout: RoadmapNodeLayout = {
        ...spec,
        x,
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        items: prog.items,
        total: prog.total,
        solved: prog.solved,
        attempted: prog.attempted,
        difficulty,
        prereqIds: prereqsByNode.get(spec.id) ?? [],
        dependentIds: dependentsByNode.get(spec.id) ?? [],
        status,
      };
      nodeLayouts.push(layout);
      nodeById.set(spec.id, layout);
    });
  });

  const edgeLayouts: RoadmapEdgeLayout[] = [];
  for (const [from, to] of SKILL_ROADMAP_EDGES) {
    const src = nodeById.get(from);
    const dst = nodeById.get(to);
    if (!src || !dst) continue;
    const sx = src.x + src.width / 2;
    const sy = src.y + src.height;
    const tx = dst.x + dst.width / 2;
    const ty = dst.y;
    const midY = sy + (ty - sy) * 0.5;
    const path = `M ${sx} ${sy} C ${sx} ${midY}, ${tx} ${midY}, ${tx} ${ty}`;
    edgeLayouts.push({ id: `${from}->${to}`, from, to, path });
  }

  return {
    nodes: nodeLayouts,
    edges: edgeLayouts,
    width: canvasWidth,
    height: canvasHeight,
    totalProblems,
    solvedProblems,
    recommendedNodeId,
  };
}

/** Transitive prerequisites + direct dependents for clear roadmap path highlighting. */
export function relatedRoadmapNodeIds(
  nodeId: string,
  nodes: readonly RoadmapNodeLayout[],
): { ancestors: Set<string>; descendants: Set<string> } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const ancestors = new Set<string>();
  const stackA = [...(byId.get(nodeId)?.prereqIds ?? [])];
  while (stackA.length) {
    const cur = stackA.pop()!;
    if (ancestors.has(cur)) continue;
    ancestors.add(cur);
    stackA.push(...(byId.get(cur)?.prereqIds ?? []));
  }
  const descendants = new Set<string>();
  const stackD = [...(byId.get(nodeId)?.dependentIds ?? [])];
  while (stackD.length) {
    const cur = stackD.pop()!;
    if (descendants.has(cur)) continue;
    descendants.add(cur);
    stackD.push(...(byId.get(cur)?.dependentIds ?? []));
  }
  return { ancestors, descendants };
}
