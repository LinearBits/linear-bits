import {
  gridBoard,
  isReachable,
  layerGraph,
  layoutTree,
  simulateCanonical,
  type DelveLevel,
  type DelveMode,
} from '@/surfaces/learning/dojo/games/path-dfs/engine/delve';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which walk a problem runs. Keyed on the problem itself first; a problem the
 * table does not know falls back to the full pattern phrase its seed carries.
 */
const MODE_BY_PLUGIN: Readonly<Record<string, DelveMode>> = {
  'imp-0-06-print-all-paths-from-source-to-destination': 'paths',
  'prep-matrices-find-path-between-cells': 'first',
  'prep-trees-print-all-root-to-leaf-paths': 'leaves',
};

const MODE_BY_PATTERN: Readonly<Record<string, DelveMode>> = {
  'dfs path backtracking': 'paths',
  'grid dfs pathfinding': 'first',
  'dfs path': 'leaves',
};

export function delveModeFor(spec: ProblemArcadeSpec): DelveMode {
  return (
    MODE_BY_PLUGIN[spec.pluginId] ?? MODE_BY_PATTERN[spec.pattern.trim().toLowerCase()] ?? 'paths'
  );
}

const TITLES: Readonly<Record<DelveMode, readonly string[]>> = {
  paths: [
    'Snapshot at the gate',
    'Every road to the gate',
    'Loop closed',
    'Open again on return',
    'The whole delve',
  ],
  first: [
    'Down to the door',
    'Backing out',
    'Right, down, left, up',
    'True climbs the stack',
    'The whole room',
  ],
  leaves: [
    'Leaf copies',
    'Every leaf',
    'Left before right',
    'Inner nodes wait',
    'The whole canopy',
  ],
};

/** Each line is written against the rung it sits on: what that board makes the player do. */
const MECHANICS: Readonly<Record<DelveMode, readonly string[]>> = {
  paths: [
    'Push the node you enter, and read the buffer only at the destination: that snapshot is one answer.',
    'At the destination the walk records and returns; the loop above it goes straight on to its next exit.',
    'An exit into a node already on the path is skipped, so every recorded path is simple.',
    'Popping unmarks the node, so a road that dead-ended from one side is open again from another.',
    'Exits are tried in list order, and that order alone decides the order the paths come out.',
  ],
  first: [
    'Push each cell you step into; the moment the destination is underfoot the buffer is the path.',
    'A dead end pops its cell off the path, but its visited mark stays, so no walk re-enters it.',
    'Exits go right, down, left, up: the first open one is taken, the others wait for a return.',
    'One path is enough: true climbs every frame of the stack and nothing more is explored.',
    'Visited never clears here, which is what keeps this walk O(m·n) instead of exponential.',
  ],
  leaves: [
    'Push on the way down, copy the buffer at a leaf, pop on the way up: every node, no exceptions.',
    'A leaf is any node with no children, and the copy has to happen before that leaf is popped.',
    'Left subtree first, then right: the order the leaves come out is the order the walk meets them.',
    'An inner node never records; it only returns once every child it has has come back.',
    'The buffer is one shared slice, which is why a leaf copies it instead of storing it — the next pop would rewrite what you kept.',
  ],
};

/** Calibrated against the authored Delve ladder (14, 18, 24, 19, 29 actions). */
const PAR_WINDOWS: Readonly<Record<DelveMode, readonly ParWindow[]>> = {
  paths: [
    { min: 8, max: 15 },
    { min: 13, max: 20 },
    { min: 17, max: 24 },
    { min: 20, max: 27 },
    { min: 23, max: 30 },
  ],
  first: [
    { min: 7, max: 13 },
    { min: 10, max: 17 },
    { min: 13, max: 21 },
    { min: 16, max: 25 },
    { min: 19, max: 30 },
  ],
  leaves: [
    { min: 9, max: 14 },
    { min: 12, max: 17 },
    { min: 15, max: 20 },
    { min: 18, max: 25 },
    { min: 21, max: 30 },
  ],
};

type Draft = Pick<DelveLevel, 'id' | 'title' | 'lesson' | 'par'>;

/** Which nodes the walk can enter at all, source included. */
function reachedFrom(adj: readonly (readonly number[])[], source: number): boolean[] {
  const seen = adj.map(() => false);
  const queue = [source];
  seen[source] = true;
  while (queue.length) {
    for (const next of adj[queue.shift()!]!) {
      if (seen[next]) continue;
      seen[next] = true;
      queue.push(next);
    }
  }
  return seen;
}

/** A directed graph 0…n-1 with source 0 and destination n-1; later rungs add roads back. */
function pathsBoard(draft: Draft, index: number, step: number, rng: ArcadeRng): DelveLevel {
  const n = Math.min(8, 4 + index + (index >= 3 ? Math.min(step, 1) : 0));
  const dest = n - 1;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let node = 0; node < dest; node += 1) {
    const ahead = Array.from({ length: dest - node }, (_, k) => node + 1 + k);
    const count = Math.min(ahead.length, rng.int(1, index === 0 ? 2 : 3));
    adj[node] = rng.shuffle(ahead).slice(0, count);
  }
  // Rung 0 is the chain plus one shortcut off the source: two short roads to the
  // gate and nothing else, so the snapshot happens twice and never deep.
  if (index === 0) {
    for (let node = 0; node < dest; node += 1) adj[node] = [node + 1];
    if (n >= 4) adj[0] = [1, rng.int(2, dest)];
  }
  const backs = index >= 2 ? 1 + ((index + rng.int(0, 1)) % 2) : 0;
  for (let count = 0; count < backs; count += 1) {
    const from = rng.int(1, dest - 1);
    const into = rng.int(0, from - 1);
    if (adj[from]!.length >= 4 || adj[from]!.includes(into)) continue;
    adj[from]!.splice(rng.int(0, adj[from]!.length), 0, into);
  }
  // Forward edges are only ever drawn OUT of a node, so a node can end up with
  // nothing pointing at it — a circle on the board no walk could ever enter.
  // Every such node comes off the board, so what is drawn is exactly what can be
  // walked; the rest are renumbered from the source up.
  const seen = reachedFrom(adj, 0);
  const kept = seen.map((hit, node) => (hit ? node : -1)).filter((node) => node >= 0);
  const rank = new Map(kept.map((node, at) => [node, at]));
  const walkable = seen[dest]
    ? kept.map((node) => adj[node]!.filter((into) => rank.has(into)).map((into) => rank.get(into)!))
    : adj;
  // A board whose gate is unreachable is thrown away by the caller's guard.
  const gate = seen[dest] ? rank.get(dest)! : dest;
  const spots = layerGraph(walkable, 0);
  return {
    ...draft,
    objective: `Record every path from 0 to ${gate}, in the order the loop finds them, then return to 0.`,
    mode: 'paths',
    shape: 'graph',
    nodes: walkable.map((_, node) => ({
      label: String(node),
      x: spots[node]![0],
      y: spots[node]![1],
    })),
    adj: walkable,
    source: 0,
    dest: gate,
  };
}

const GRID_ROWS = [3, 4, 4, 5, 5];
const GRID_COLS = [4, 4, 5, 5, 6];

/** A walled room; the door sits low and left so the right-then-down walk has to come back for it. */
function firstBoard(draft: Draft, index: number, step: number, rng: ArcadeRng): DelveLevel {
  const rows = GRID_ROWS[index]! + (index >= 3 ? Math.min(step, 1) : 0);
  const cols = GRID_COLS[index]! + (index >= 2 ? Math.min(step, 1) : 0);
  const density = 18 + index * 3;
  const cells: string[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => (rng.int(1, 100) <= density ? '#' : '.')),
  );
  const sr = rng.int(0, Math.max(0, Math.floor(rows / 3) - 1));
  const sc = rng.int(0, 1);
  const dr = rows - 1 - rng.int(0, Math.min(1, rows - 2));
  const dc = index === 0 ? cols - 1 : rng.int(0, Math.floor(cols / 2));
  cells[sr]![sc] = 'S';
  cells[dr]![dc] = 'D';
  const board = gridBoard(cells.map((row) => row.join('')));
  return {
    ...draft,
    // The board paints these two cells as S and D, so the objective names them
    // the same way rather than by their row,col.
    objective: `Walk from S to D in this ${board.grid.rows}×${board.grid.cols} room; exits go right, down, left, up. Hand the path back the moment D is underfoot.`,
    mode: 'first',
    shape: 'grid',
    ...board,
  };
}

const TREE_SIZES = [5, 6, 7, 9, 11];

/** A random binary tree; children attach in order, the first drawn on the left. */
function leavesBoard(draft: Draft, index: number, step: number, rng: ArcadeRng): DelveLevel {
  const n = TREE_SIZES[index]! + (index >= 3 ? Math.min(step, 1) : 0);
  const adj: number[][] = [[]];
  for (let node = 1; node < n; node += 1) {
    const open = adj.map((kids, id) => (kids.length < 2 ? id : -1)).filter((id) => id >= 0);
    // Rung 0 favours a bushy tree; later rungs let it lean.
    const parent = index === 0 ? open[0]! : rng.pick(open);
    adj[parent]!.push(node);
    adj.push([]);
  }
  const values = rng.shuffle(Array.from({ length: 30 + step * 10 }, (_, k) => k + 1)).slice(0, n);
  const spots = layoutTree(adj, 0);
  const leaves = adj.filter((kids) => kids.length === 0).length;
  return {
    ...draft,
    objective: `Copy the path at each of the ${countLabel(leaves, 'leaf', 'leaves')}, left child first, and pop on every return.`,
    mode: 'leaves',
    shape: 'tree',
    nodes: values.map((value, node) => ({
      label: String(value),
      x: spots[node]![0],
      y: spots[node]![1],
    })),
    adj,
    source: 0,
    dest: null,
  };
}

const BUILDERS: Readonly<
  Record<DelveMode, (draft: Draft, index: number, step: number, rng: ArcadeRng) => DelveLevel>
> = { paths: pathsBoard, first: firstBoard, leaves: leavesBoard };

/**
 * One path-stack DFS ladder in the walk this problem actually runs: five
 * boards of rising size drawn from the problem's own stream, each priced by
 * the canonical push/record/pop run.
 */
export function buildPathDfsArcadeLevels(spec: ProblemArcadeSpec): DelveLevel[] {
  const mode = delveModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|delve`);
  const step = difficultyStep(spec.difficulty);
  const ladder: DelveLevel[] = [];
  // The windows overlap, so the rung below is the real floor: a ladder that dips
  // sells a bigger board as a step up while asking for a shorter walk.
  let floor = 0;
  TITLES[mode].forEach((title, index) => {
    const window = PAR_WINDOWS[mode][index]!;
    const min = Math.max(window.min, floor + 1);
    const level = pickArcadeLevel<DelveLevel>(
      () => {
        const draft = BUILDERS[mode](
          {
            id: arcadeLevelId(index),
            title,
            lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
            par: 12,
          },
          index,
          step,
          rng,
        );
        const unsolvable = { ...draft, par: Number.MAX_SAFE_INTEGER };
        if (!isReachable(draft)) return unsolvable;
        // Nothing on a graph board is scenery: every circle and arrow drawn has to
        // be somewhere the walk could go.
        if (draft.shape === 'graph' && reachedFrom(draft.adj, draft.source).includes(false))
          return unsolvable;
        if (draft.adj.some((exits) => exits.length > 4)) return unsolvable;
        try {
          const run = simulateCanonical(draft);
          // A board that records nothing teaches nothing.
          if (run.state.ledger.length === 0) return unsolvable;
          // Each rung's name is a promise about its board.
          if (mode === 'paths' && index >= 1 && run.state.ledger.length < 2) return unsolvable;
          if (mode === 'first' && index >= 1 && run.actions === run.state.ledger[0]!.length)
            return unsolvable;
          if (mode === 'leaves' && run.state.ledger.length < 2) return unsolvable;
          return { ...draft, par: run.actions };
        } catch {
          return unsolvable;
        }
      },
      { min, max: Math.max(window.max, min) },
    );
    ladder.push(level);
    floor = level.par;
  });
  return ladder;
}
