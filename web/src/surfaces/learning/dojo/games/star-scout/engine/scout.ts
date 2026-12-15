export interface ScoutLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
  grid: readonly string[];
  start: [number, number];
  goal: [number, number];
  hint: string;
}

interface ScoutNode {
  r: number;
  c: number;
  g: number;
  h: number;
  f: number;
  parent: [number, number] | null;
}

export interface ScoutState {
  open: ScoutNode[];
  closed: string[]; // "r,c"
  /** Each closed cell's parent, so the goal can walk the whole route back. */
  cameFrom: Record<string, [number, number] | null>;
  path: [number, number][];
  expansions: number;
  done: boolean;
}

export const LEVEL_IDS = ['sc-01', 'sc-02', 'sc-03', 'sc-04', 'sc-05'] as const;

export function manhattan(r1: number, c1: number, r2: number, c2: number): number {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

export const LEVELS: readonly ScoutLevel[] = [
  {
    id: 'sc-01',
    title: 'Open Frontier',
    objective: 'Chart straight diagonal course via Manhattan priority',
    lesson:
      'A* uses f = g + h to explore directly toward the goal without wasting steps on backwards nodes.',
    par: 7,
    grid: ['S...', '....', '....', '...G'],
    start: [0, 0],
    goal: [3, 3],
    hint: 'Nodes with lower Manhattan distance h get prioritized first.',
  },
  {
    id: 'sc-02',
    title: 'The Stone Ridge',
    objective: 'Navigate around vertical wall barrier',
    lesson: 'When a direct path is blocked, A* naturally wraps around the barrier as g increases.',
    par: 7,
    grid: ['S.#.', '..#.', '..#.', '...G'],
    start: [0, 0],
    goal: [3, 3],
    hint: 'Watch how nodes with higher g yield priority to detour candidates with smaller f.',
  },
  {
    id: 'sc-03',
    title: 'L-Corridor',
    objective: 'Squeeze through the turning choke-point',
    lesson: 'An admissible heuristic never overestimates the true remaining distance.',
    par: 7,
    grid: ['S##.', '...#', '##..', '...G'],
    start: [0, 0],
    goal: [3, 3],
    hint: 'Follow the open channel toward the lower right.',
  },
  {
    id: 'sc-04',
    title: 'Slalom Pass',
    objective: 'Thread the alternating obstacle rows',
    lesson: 'Manhattan distance h = |dr| + |dc| on 4-neighbor grid is monotone and consistent.',
    par: 8,
    grid: ['S.##.', '#..#.', '.#...', '..##G'],
    start: [0, 0],
    goal: [3, 4],
    hint: 'Pick the node that minimizes f = g + h at each turn.',
  },
  {
    id: 'sc-05',
    title: 'Citadel Gates',
    objective: 'Penetrate fortress perimeter to extract target',
    lesson:
      'A* expands far fewer nodes than Dijkstra because the heuristic pulls the search front forward.',
    par: 9,
    grid: ['S..#.', '.##..', '...#.', '##.#.', '....G'],
    start: [0, 0],
    goal: [4, 4],
    hint: 'Target goal in bottom-right corner. Maintain min-f priority expansion.',
  },
];

export function createState(level: ScoutLevel): ScoutState {
  const [sr, sc] = level.start;
  const [gr, gc] = level.goal;
  const h0 = manhattan(sr, sc, gr, gc);
  const startNode: ScoutNode = {
    r: sr,
    c: sc,
    g: 0,
    h: h0,
    f: h0,
    parent: null,
  };

  return {
    open: [startNode],
    closed: [],
    cameFrom: {},
    path: [],
    expansions: 0,
    done: false,
  };
}

export function isDone(state: ScoutState): boolean {
  return state.done;
}

export interface ScoutMoveResult {
  ok: boolean;
  reason?: string;
  nextState: ScoutState;
  reachedGoal?: boolean;
}

export function expandNextNode(state: ScoutState, level: ScoutLevel): ScoutMoveResult {
  if (state.done) {
    return { ok: false, reason: 'Already reached goal.', nextState: state };
  }
  if (state.open.length === 0) {
    return { ok: false, reason: 'No reachable path to goal.', nextState: state };
  }

  // Find node with min f in open set (break ties by smaller h)
  let bestIdx = 0;
  for (let i = 1; i < state.open.length; i++) {
    const curr = state.open[i]!;
    const best = state.open[bestIdx]!;
    if (curr.f < best.f || (curr.f === best.f && curr.h < best.h)) {
      bestIdx = i;
    }
  }

  const current = state.open[bestIdx]!;
  const newOpen = state.open.filter((_, idx) => idx !== bestIdx);
  const currentKey = `${current.r},${current.c}`;
  const newClosed = [...state.closed, currentKey];
  const cameFrom = { ...state.cameFrom, [currentKey]: current.parent };
  const newExpansions = state.expansions + 1;

  // Check if reached goal!
  const [gr, gc] = level.goal;
  if (current.r === gr && current.c === gc) {
    const path: [number, number][] = [];
    let step: [number, number] | null = [current.r, current.c];
    while (step) {
      path.unshift(step);
      step = cameFrom[`${step[0]},${step[1]}`] ?? null;
    }

    const nextState: ScoutState = {
      open: newOpen,
      closed: newClosed,
      cameFrom,
      path,
      expansions: newExpansions,
      done: true,
    };
    return { ok: true, nextState, reachedGoal: true };
  }

  // Generate 4-directional neighbors
  const DIRS: readonly (readonly [number, number])[] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  const rows = level.grid.length;
  const cols = level.grid[0]?.length ?? 0;
  const closedSet = new Set(newClosed);

  for (const [dr, dc] of DIRS) {
    const nr = current.r + dr;
    const nc = current.c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const char = level.grid[nr]?.[nc];
    if (char === '#') continue; // obstacle
    const key = `${nr},${nc}`;
    if (closedSet.has(key)) continue;

    const g = current.g + 1;
    const h = manhattan(nr, nc, gr, gc);
    const f = g + h;

    const existingIdx = newOpen.findIndex((node) => node.r === nr && node.c === nc);
    if (existingIdx >= 0) {
      const existing = newOpen[existingIdx]!;
      if (g < existing.g) {
        newOpen[existingIdx] = {
          r: nr,
          c: nc,
          g,
          h,
          f,
          parent: [current.r, current.c],
        };
      }
    } else {
      newOpen.push({
        r: nr,
        c: nc,
        g,
        h,
        f,
        parent: [current.r, current.c],
      });
    }
  }

  const nextState: ScoutState = {
    open: newOpen,
    closed: newClosed,
    cameFrom,
    path: state.path,
    expansions: newExpansions,
    done: false,
  };

  return { ok: true, nextState };
}
