import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface BuildingsInput {
  grid: number[][]; // 0 empty land, 1 building, 2 wall
}

interface MarkState {
  /** The grid as the code mutates it: empty land drops to 0, -1, -2, … as each BFS stamps it. */
  grid: number[][];
  distances: number[][];
  mark: number;
  /** BFS level of the current building (0 before its first level). */
  distance: number;
  cur: [number, number] | null;
  building: number;
  buildingsTotal: number;
  best: number | null;
  answer: number | null;
}

const DIRECTIONS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;
const INF = 1 << 30;
const steps = (d: number) => `${d} step${d === 1 ? '' : 's'}`;

function record(input: BuildingsInput): Frame<MarkState>[] {
  const grid = input.grid.map((row) => row.slice());
  const rows = grid.length;
  const columns = grid[0]!.length;
  const distances = Array.from({ length: rows }, () => new Array<number>(columns).fill(0));
  let buildingsTotal = 0;
  for (const row of grid) for (const v of row) if (v === 1) buildingsTotal++;
  const every =
    buildingsTotal === 1
      ? 'the only building'
      : buildingsTotal === 2
        ? 'both buildings'
        : `all ${buildingsTotal} buildings`;
  let mark = 0;
  let distance = 0;
  let cur: [number, number] | null = null;
  let building = 0;
  let best: number | null = null;
  let answer: number | null = null;

  const { emit, frames } = createRecorder<MarkState>(() => ({
    grid: grid.map((row) => row.slice()),
    distances: distances.map((row) => row.slice()),
    mark,
    distance,
    cur,
    building,
    buildingsTotal,
    best,
    answer,
  }));

  emit(
    'INIT',
    `distances all 0 · mark = 0`,
    `distances[r][c] starts at 0 for every cell and mark = 0. No visited array: each BFS walks only cells whose grid value equals mark and stamps them mark - 1, so the grid itself remembers who reached what.`,
    {},
  );

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (grid[row]![column] !== 1) continue;
      building++;
      cur = [row, column];
      distance = 0;
      emit(
        'BUILDING',
        `building #${building} at (${row},${column})`,
        building === 1
          ? `Building #1 at (${row}, ${column}): queue it and BFS into cells equal to mark = ${mark}, which is every empty cell.`
          : `Building #${building} at (${row}, ${column}): queue it and BFS only into cells equal to mark = ${mark} — the cells ${building === 2 ? 'building #1' : `all ${building - 1} earlier buildings`} reached.`,
        {},
      );
      const queue: [number, number][] = [[row, column]];
      let head = 0;
      while (head < queue.length) {
        const levelEnd = queue.length;
        distance++;
        while (head < levelEnd) {
          const cell = queue[head]!;
          head++;
          for (const [dr, dc] of DIRECTIONS) {
            const nextRow = cell[0] + dr;
            const nextColumn = cell[1] + dc;
            if (
              nextRow < 0 ||
              nextRow >= rows ||
              nextColumn < 0 ||
              nextColumn >= columns ||
              grid[nextRow]![nextColumn] !== mark
            ) {
              const v =
                nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns
                  ? null
                  : grid[nextRow]![nextColumn]!;
              if (v !== null && v <= 0 && v > mark) {
                cur = [nextRow, nextColumn];
                emit(
                  'SKIP',
                  `(${nextRow},${nextColumn}) = ${v} ≠ mark ${mark}`,
                  `(${nextRow}, ${nextColumn}) still holds ${v}, not mark ${mark}: an earlier building never reached it, so it can never qualify. Skip it — this BFS prunes it for free.`,
                  {},
                );
              }
              continue;
            }
            grid[nextRow]![nextColumn] = mark - 1;
            distances[nextRow]![nextColumn]! += distance;
            queue.push([nextRow, nextColumn]);
            cur = [nextRow, nextColumn];
            emit(
              'REACH',
              `(${nextRow},${nextColumn}) → ${mark - 1} · +${distance}`,
              `(${nextRow}, ${nextColumn}) equals mark ${mark}: stamp it ${mark - 1} so this BFS won't revisit it, add distance ${distance} → distances = ${distances[nextRow]![nextColumn]}.`,
              {},
            );
          }
        }
      }
      mark--;
      cur = [row, column];
      emit(
        'MARK',
        `mark = ${mark}`,
        `BFS from building #${building} is done — ${distance > 1 ? `its farthest cell is ${steps(distance - 1)} away` : 'it reached no cell'}. mark drops to ${mark}: only cells this BFS stamped ${mark} stay eligible for the next building.`,
        {},
      );
    }
  }

  let bestValue = INF;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (grid[row]![column] === mark && distances[row]![column]! < bestValue) {
        bestValue = distances[row]![column]!;
        best = bestValue;
        cur = [row, column];
        emit(
          'BEST',
          `best = ${bestValue} at (${row},${column})`,
          `(${row}, ${column}) holds the final mark ${mark}, so ${every} reached it; its distance sum ${bestValue} beats the best so far — best = ${bestValue}.`,
          {},
        );
      }
    }
  }

  if (bestValue === INF) {
    answer = -1;
    cur = null;
    emit(
      'DONE',
      'no cell holds the final mark',
      `No cell holds the final mark ${mark}, so no empty cell is reached by ${every}. best is still 1<<30 — return -1.`,
      {},
      'bad',
    );
  } else {
    answer = bestValue;
    emit(
      'DONE',
      `min total = ${bestValue}`,
      `Return best = ${bestValue}: the smallest distance sum among cells stamped by ${every}.`,
      {},
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<MarkState>) {
  const s = frame.state;
  const display = s.grid.map((row, r) =>
    row.map((v, c) => {
      if (v === 1) return 'B';
      if (v === 2) return '#';
      return v < 0 ? s.distances[r]![c]! : '·';
    }),
  );
  const cellTone = (r: number, c: number) => {
    const v = s.grid[r]![c]!;
    if (s.cur && s.cur[0] === r && s.cur[1] === c) {
      if (frame.move.type === 'SKIP') return 'bad';
      return s.answer !== null || frame.move.type === 'BEST' ? 'found' : 'active';
    }
    if (v === 1) return 'land';
    if (v === 2) return 'water';
    if (v === s.mark - 1) return 'path';
    if (v === s.mark) return v < 0 ? 'visited' : '';
    return 'blocked';
  };
  const rail = (
    <>
      <RailGroup label="marking">
        <RailStat k="buildings" v={`${s.building}/${s.buildingsTotal}`} />
        <RailStat k="mark" v={s.mark} tone="accent" />
        <RailStat k="distance" v={s.distance} />
        <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
        {s.best !== null && <RailStat k="best" v={s.best} />}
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

function Inspector({ frame }: InspectorProps<MarkState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="mark" v={s.mark} />
      <VizStatRow k="distance" v={s.distance} />
      <VizStatRow k="cell" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="cell grid value" v={s.cur ? s.grid[s.cur[0]]![s.cur[1]] : '—'} />
      <VizStatRow k="buildings" v={`${s.building}/${s.buildingsTotal}`} />
      <VizStatRow k="best" v={s.best ?? '—'} />
      <VizStatRow k="answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-07-shortest-distance-from-all-buildings';
export const approachId = 'progressive-grid-marking';

export const simulator: AlternativeSimulator = {
  time: 'O(B·R·C)',
  space: 'O(R·C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const a = (frames[frames.length - 1]?.state as MarkState | undefined)?.answer ?? -1;
    return { ok: a !== -1, label: a === -1 ? 'unreachable (-1)' : `min total = ${a}` };
  },
};
