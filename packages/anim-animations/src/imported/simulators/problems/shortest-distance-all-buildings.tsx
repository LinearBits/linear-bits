import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface BuildingsInput {
  grid: number[][]; // 0 empty land, 1 building, 2 wall
}

interface BuildingsState {
  grid: number[][];
  total: number[][]; // accumulated travel distance per empty cell
  reach: number[][]; // how many buildings have reached each empty cell
  cur: [number, number] | null;
  buildingsSeen: number;
  buildingsTotal: number;
  answer: number | null; // null until DONE
  done: boolean;
}

const DIRS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

function record({ grid }: BuildingsInput): Frame<BuildingsState>[] {
  const m = grid.length;
  const n = grid[0]!.length;
  const total = Array.from({ length: m }, () => new Array<number>(n).fill(0));
  const reach = Array.from({ length: m }, () => new Array<number>(n).fill(0));
  let buildingsTotal = 0;
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) if (grid[r]![c] === 1) buildingsTotal++;

  let buildingsSeen = 0;
  const every =
    buildingsTotal === 1
      ? 'the only building'
      : buildingsTotal === 2
        ? 'both buildings'
        : `all ${buildingsTotal} buildings`;

  const { emit, frames } = createRecorder<BuildingsState>(() => ({
    grid: grid,
    total: total.map((row) => row.slice()),
    reach: reach.map((row) => row.slice()),
    buildingsSeen: buildingsSeen,
    buildingsTotal: buildingsTotal,
    cur: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `${m}×${n} grid · ${buildingsTotal} buildings`,
    `Find the empty cell (0) with the least total walk to ${every} (1); walls (2) block. Each building's BFS adds its distance to totalDist and bumps reach. Answer: min total over cells all buildings reach, or -1.`,
    { cur: null, answer: null },
  );

  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c] !== 1) continue;
      buildingsSeen++;
      emit(
        'BUILDING',
        `building #${buildingsSeen} at (${r},${c})`,
        `Building #${buildingsSeen} at (${r}, ${c}): run BFS outward, adding each empty cell's distance from here into total.`,
        { cur: [r, c], answer: null },
      );

      const vis = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
      vis[r]![c] = true;
      let q: [number, number][] = [[r, c]];
      let dist = 0;
      while (q.length) {
        dist++;
        const next: [number, number][] = [];
        for (const [cr, cc] of q) {
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr!;
            const nc = cc + dc!;
            if (nr >= 0 && nr < m && nc >= 0 && nc < n && !vis[nr]![nc] && grid[nr]![nc] === 0) {
              vis[nr]![nc] = true;
              total[nr]![nc]! += dist;
              reach[nr]![nc]!++;
              next.push([nr, nc]);
              emit(
                'REACH',
                `(${nr},${nc}) +${dist} → total ${total[nr]![nc]}`,
                `Cell (${nr}, ${nc}) is ${dist} step${dist === 1 ? '' : 's'} from building #${buildingsSeen}; total[${nr}][${nc}] becomes ${total[nr]![nc]}, reached by ${reach[nr]![nc]} building${reach[nr]![nc] === 1 ? '' : 's'} so far.`,
                { cur: [nr, nc], answer: null },
              );
            }
          }
        }
        q = next;
      }
    }
  }

  let res = Infinity;
  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c] === 0 && reach[r]![c] === buildingsTotal && total[r]![c]! < res)
        res = total[r]![c]!;
    }
  }
  const answer = res === Infinity ? -1 : res;

  if (answer === -1) {
    emit(
      'DONE',
      'no reachable cell',
      `No empty cell is reached by ${every}. Answer = -1.`,
      { cur: null, answer: -1, done: true },
      'bad',
    );
  } else {
    emit(
      'DONE',
      `min total = ${answer}`,
      `Smallest total travel distance over cells reached by ${every} = ${answer}.`,
      { cur: null, answer: answer, done: true },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<BuildingsState>) {
  const s = frame.state;
  const display = s.grid.map((row, r) =>
    row.map((v, c) => {
      if (v === 1) return 'B';
      if (v === 2) return '#';
      return s.reach[r]![c]! > 0 ? s.total[r]![c]! : '·';
    }),
  );
  const cellTone = (r: number, c: number) => {
    if (s.cur && s.cur[0] === r && s.cur[1] === c) return 'active';
    if (s.grid[r]![c] === 1) return 'land';
    if (s.grid[r]![c] === 2) return 'water';
    return s.reach[r]![c]! > 0 ? 'visited' : '';
  };
  const rail = (
    <>
      <RailGroup label="progress">
        <RailStat k="buildings" v={`${s.buildingsSeen}/${s.buildingsTotal}`} />
        <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
        {s.cur && <RailStat k="total" v={s.total[s.cur[0]]![s.cur[1]]} tone="accent" />}
        {s.cur && <RailStat k="reach" v={s.reach[s.cur[0]]![s.cur[1]]} />}
      </RailGroup>
      {s.answer !== null && (
        <RailResult label="answer" value={s.answer} tone={s.answer === -1 ? 'bad' : 'good'} />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={display} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BuildingsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="cell total" v={s.cur ? s.total[s.cur[0]]![s.cur[1]] : '—'} />
      <VizStatRow k="cell reach" v={s.cur ? s.reach[s.cur[0]]![s.cur[1]] : '—'} />
      <VizStatRow k="buildings" v={`${s.buildingsSeen}/${s.buildingsTotal}`} />
      <VizStatRow k="answer" v={s.answer === null ? '—' : s.answer} />
    </VizInspector>
  );
}

const G1: BuildingsInput = {
  grid: [
    [1, 0, 2, 0, 1],
    [0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0],
  ],
};
const G2: BuildingsInput = {
  grid: [
    [1, 0, 0],
    [0, 0, 0],
    [0, 0, 1],
  ],
};
// Each empty cell is sealed off from one of the two buildings.
const SEALED: BuildingsInput = {
  grid: [
    [1, 0, 2],
    [2, 2, 2],
    [2, 0, 1],
  ],
};

export const manifestId = 'imp-0-07-shortest-distance-from-all-buildings';
export const title = 'Shortest Distance from All Buildings';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g1', label: '3×5 · 3 buildings · 7', value: G1 },
    { id: 'g2', label: '3×3 · 2 buildings · 4', value: G2 },
    {
      id: 'sealed',
      label: '3×3 · walled off · -1',
      value: SEALED,
      hint: 'Each empty cell is reached by only one of the two buildings, so no cell qualifies and the answer is -1; a minimum over totals without the reach check would return 1.',
    },
  ] satisfies SampleInput<BuildingsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BuildingsState | undefined;
    const a = s?.answer ?? -1;
    return { ok: a !== -1, label: a === -1 ? 'unreachable (-1)' : `min total = ${a}` };
  },
};
