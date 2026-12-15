import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface IslandInput {
  grid: string[][]; // '1' land, '0' water
}

interface IslandState {
  grid: string[][];
  /** Cells the flood fill has sunk to '0' (the code overwrites grid; the board keeps the original). */
  seen: boolean[][];
  cur: [number, number] | null;
  count: number;
  /** Open flood-fill calls that sank a cell, outermost first. */
  depth?: number;
  done: boolean;
}

const islandsLabel = (count: number) => `${count} island${count === 1 ? '' : 's'}`;

/** The order the reference recurses in: down, up, right, left. */
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function record({ grid }: IslandInput): Frame<IslandState>[] {
  const m = grid.length;
  const n = grid[0]!.length;
  const seen = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
  let count = 0;
  let depth = 0;

  const { emit, frames } = createRecorder<IslandState>(() => ({
    grid,
    seen: seen.map((r) => r.slice()),
    cur: null,
    count,
    depth,
    done: false,
  }));

  const snap = (
    type: string,
    note: string,
    caption: string,
    cur: [number, number] | null,
    tone?: 'good',
  ) => emit(type, note, caption, { cur, done: type === 'DONE' }, tone);

  snap(
    'INIT',
    `${m}×${n} grid`,
    `cnt = 0. Scan the ${m}×${n} grid row by row: every '1' the scan meets starts a new island, and a flood fill sinks its 4-connected land to '0' so it is never counted again.`,
    null,
  );

  const floodFill = (r: number, c: number) => {
    if (r < 0 || r >= m || c < 0 || c >= n || grid[r]![c] !== '1' || seen[r]![c]) return;
    seen[r]![c] = true;
    depth += 1;
    snap(
      'FILL',
      `sink (${r},${c})`,
      `Flood fill reaches (${r}, ${c}): it is land, so sink it to '0' as part of island #${count}, then recurse down, up, right and left. ${depth} call${depth === 1 ? '' : 's'} deep.`,
      [r, c],
    );
    for (const [dr, dc] of DIRS) floodFill(r + dr!, c + dc!);
    depth -= 1;
  };

  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c] === '1' && !seen[r]![c]) {
        count++;
        snap(
          'ISLAND',
          `island #${count}`,
          `Cell (${r}, ${c}) is still '1' — land no earlier flood reached — so cnt becomes ${count} and the flood fill starts here.`,
          [r, c],
        );
        floodFill(r, c);
      } else if (grid[r]![c] === '0') {
        snap('WATER', `(${r},${c}) water`, `Cell (${r}, ${c}) is water — skip.`, [r, c]);
      }
    }
  }

  snap(
    'DONE',
    islandsLabel(count),
    `Whole grid scanned and every island sunk: return cnt = ${count}.`,
    null,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<IslandState>) {
  const s = frame.state;
  const display = s.grid.map((row) => row.slice());
  // The current cell keeps its tone; GridBoard rings it.
  const cellTone = (r: number, c: number) => {
    if (s.seen[r]![c]) return 'visited';
    return s.grid[r]![c] === '1' ? 'land' : 'water';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="progress">
            <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
            {s.depth !== undefined && <RailStat k="depth" v={s.depth} />}
          </RailGroup>
          <RailResult label="islands" value={s.count} tone={s.done ? 'good' : 'accent'} />
        </>
      }
    >
      <GridBoard grid={display} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<IslandState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="islands" v={s.count} />
    </VizInspector>
  );
}

const G1: IslandInput = {
  grid: [
    ['1', '1', '0', '0'],
    ['1', '0', '0', '1'],
    ['0', '0', '1', '1'],
    ['0', '0', '0', '0'],
  ],
};
const G2: IslandInput = {
  grid: [
    ['1', '1', '1'],
    ['0', '1', '0'],
    ['1', '0', '1'],
  ],
};
// One cup-shaped island: the flood must climb back up the right arm.
const G3: IslandInput = {
  grid: [
    ['1', '0', '1'],
    ['1', '0', '1'],
    ['1', '1', '1'],
  ],
};

export const manifestId = 'imp-24-number-of-islands';
export const title = 'Number of Islands';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g1', label: '4×4 · 2 islands', value: G1 },
    { id: 'g2', label: '3×3 · 3 islands', value: G2 },
    {
      id: 'g3-cup',
      label: '3×3 cup · 1 island',
      value: G3,
      hint: 'Expected 1. The scan opens the island at (0, 0); the flood runs down the left arm, along the bottom row and back up the right arm to (0, 2). A flood that never steps up leaves the right arm and counts it as a second island.',
    },
  ] satisfies SampleInput<IslandInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IslandState | undefined;
    return { ok: true, label: islandsLabel(s ? s.count : 0) };
  },
};
