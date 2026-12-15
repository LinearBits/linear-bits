import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';

interface MaxRegionInput {
  mat: number[][];
}

interface MaxRegionState {
  // 0 = water, 1 = unvisited land, 2 = land claimed by the region being grown now,
  // 3 = land already counted in a previous (settled) region.
  grid: number[][];
  active: [number, number] | null; // current cell DFS is inspecting
  area: number; // size of the region currently being grown
  best: number; // largest region area found so far
  bestCells: [number, number][]; // cells of the largest settled region
  done: boolean;
}

const WATER = 0;
const LAND = 1;
const CURRENT = 2;
const SETTLED = 3;

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function record({ mat }: MaxRegionInput): Frame<MaxRegionState>[] {
  const m = mat.length;
  const n = m > 0 ? mat[0]!.length : 0;
  // grid mirrors mat but uses the richer 0..3 encoding for the view.
  const grid: number[][] = mat.map((row) => row.map((v) => (v === 1 ? LAND : WATER)));

  let best = 0;
  let bestCells: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<MaxRegionState>(() => ({
    grid: grid.map((row) => row.slice()),
    best: best,
    bestCells: bestCells.map(([r, c]) => [r, c] as [number, number]),
    active: null,
    area: 0,
    done: false,
  }));

  emit(
    'INIT',
    `${m}×${n} grid`,
    `Max Region: find the largest blob of connected 1s, where connectivity counts all 8 neighbours (orthogonal AND diagonal). Scan the grid; every time we hit an unclaimed 1 we flood-fill its whole region and measure its area, keeping the biggest. Time O(m·n), Space O(m·n) for the recursion stack.`,
    { active: null, area: 0 },
  );

  // Recursive 8-direction DFS in the same neighbour order as the Go reference
  // (right, down, left, up, then the four diagonals): sink on entry, area = 1 + sum(dfs).
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      if (grid[i]![j] !== LAND) continue;

      emit(
        'SEED',
        `region at (${i},${j})`,
        `Found an unclaimed 1 at (${i}, ${j}). Start a new region here and flood-fill outward to every 8-directionally connected 1.`,
        { active: [i, j], area: 0 },
      );

      let entered = 0; // cells sunk so far in this region
      const dfs = (ci: number, cj: number): number => {
        grid[ci]![cj] = CURRENT; // sink on entry, like Go's `mat[i][j] = 0`
        entered += 1;
        emit(
          'VISIT',
          `dfs(${ci},${cj})`,
          `Enter dfs(${ci}, ${cj}): it is an unvisited 1, so sink it now (the code sets it to 0) so no other path can count it again. This region has ${entered} cell${entered === 1 ? '' : 's'} so far. Next try its 8 neighbours: right, down, left, up, then the four diagonals.`,
          { active: [ci, cj], area: entered },
        );
        let sub = 1;
        for (const [di, dj] of DIRS) {
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= m || nj >= n) continue;
          if (grid[ni]![nj] !== LAND) continue;
          sub += dfs(ni, nj);
        }
        emit(
          'RETURN',
          `dfs(${ci},${cj})=${sub}`,
          sub === 1
            ? `dfs(${ci}, ${cj}) returns 1: every neighbour is water, off the grid, or already sunk, so it adds only itself.`
            : `dfs(${ci}, ${cj}) returns ${sub}: 1 for itself + ${sub - 1} reached through its neighbours.`,
          { active: [ci, cj], area: entered },
        );
        return sub;
      };
      const area = dfs(i, j);

      // Region fully grown: settle it and update best.
      const cells: [number, number][] = [];
      for (let r = 0; r < m; r++) {
        for (let c = 0; c < n; c++) {
          if (grid[r]![c] === CURRENT) {
            grid[r]![c] = SETTLED;
            cells.push([r, c]);
          }
        }
      }
      const improved = area > best;
      if (improved) {
        best = area;
        bestCells = cells;
      }
      emit(
        improved ? 'BEST' : 'CLOSE',
        improved ? `best=${best}` : `area=${area}`,
        improved
          ? `Region complete with area ${area}. That beats the previous best, so best = ${best}.`
          : `Region complete with area ${area}. The best so far (${best}) is at least as large, so leave it unchanged.`,
        { active: null, area: area, done: false },
      );
    }
  }

  emit(
    'DONE',
    `max = ${best}`,
    best === 0
      ? `Every cell has been scanned and none is a 1, so there is no region and the answer is 0.`
      : `Every cell has been scanned. The largest 8-connected region has area ${best}.`,
    { active: null, area: best, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<MaxRegionState>) {
  const s = frame.state;
  const inBest = (r: number, c: number) => s.bestCells.some(([br, bc]) => br === r && bc === c);
  // Green marks the region being flooded and the largest region so far; a
  // settled region that lost the comparison is dimmed. Cells keep showing 0/1.
  const tone = (r: number, c: number): string => {
    const v = s.grid[r]![c];
    if (v === CURRENT) return 'path';
    if (v === SETTLED) return inBest(r, c) ? 'visited' : 'water';
    if (v === LAND) return 'land';
    return 'water';
  };
  const label = (r: number, c: number) => (s.grid[r]![c] === WATER ? 0 : 1);
  const status = s.done ? 'done' : s.active ? 'flooding' : 'scanning';
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="cell" v={s.active ? `(${s.active[0]!},${s.active[1]!})` : '—'} tone="accent" />
        <RailStat k="area" v={s.area} />
        <RailStat k="best" v={s.best} tone={s.best > 0 ? 'good' : undefined} />
        <RailStat k="status" v={status} />
      </RailGroup>
      {s.done && <RailResult label="max region" value={s.best} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.grid} cellTone={tone} label={label} active={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MaxRegionState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell (i,j)" v={s.active ? `(${s.active[0]!}, ${s.active[1]!})` : '—'} />
      <VizStatRow k="current area" v={s.area} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="status" v={s.done ? 'done' : s.active ? 'flooding' : 'scanning'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-max-region';
export const title = 'Max region';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-max-region');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'mr1',
      label: '4×4 diagonal blob',
      value: {
        mat: [
          [1, 1, 0, 0],
          [0, 1, 1, 0],
          [0, 0, 1, 0],
          [1, 0, 0, 1],
        ],
      },
    },
    {
      id: 'mr2',
      label: '3×4 two regions',
      value: {
        mat: [
          [1, 0, 0, 1],
          [1, 0, 1, 1],
          [0, 0, 0, 1],
        ],
      },
    },
    {
      id: 'mr3',
      label: '3×5 up-right corner chain',
      hint: 'Expected 4: (2,1), (1,2), (0,3) and (0,4) form one region, but (2,1)–(1,2) and (1,2)–(0,3) touch only at up-right corners. With four neighbours, or with only the ↘/↖ diagonals, the biggest piece is (0,3)–(0,4), size 2. The 1 at (2,4) is a region of its own.',
      value: {
        mat: [
          [0, 0, 0, 1, 1],
          [0, 0, 1, 0, 0],
          [0, 1, 0, 0, 1],
        ],
      },
    },
    {
      id: 'mr4',
      label: '2×3 all zeros',
      hint: 'Expected 0: there are no 1s, so no region exists. Code that takes the max of an empty list of region sizes crashes here instead.',
      value: {
        mat: [
          [0, 0, 0],
          [0, 0, 0],
        ],
      },
    },
    {
      id: 'mr5',
      label: '3×3 corner chain that turns back up',
      hint: 'Expected 4: (0,0), (1,0), (2,1) and (1,2) form one region — (1,0)–(2,1) touch at a down-right corner and (2,1)–(1,2) at an up-right corner. Code that checks only the two downward diagonals (the scan has "already seen" the rows above) reaches (2,1) but never climbs back to (1,2), and answers 3.',
      value: {
        mat: [
          [1, 0, 0],
          [1, 0, 1],
          [0, 1, 0],
        ],
      },
    },
  ] satisfies SampleInput<MaxRegionInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxRegionState | undefined;
    const best = s?.best ?? 0;
    return { ok: true, label: `max region = ${best}` };
  },
};
