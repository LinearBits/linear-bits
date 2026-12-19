import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface SpgoInput {
  grid: number[][];
  k: number;
}

interface DominanceState {
  grid: number[][];
  k: number;
  /** best[r][c] = largest budget any queued arrival had at that cell, -1 = never reached. */
  best: number[][];
  cur: [number, number] | null;
  /** Budget of the state being expanded. */
  rem: number | null;
  /** Moves taken to reach `cur`. */
  steps: number;
  /** Neighbour judged on this frame and how. */
  probe: [number, number] | null;
  verdict: 'push' | 'prune' | null;
  queued: number;
  pruned: number;
  answer: number | null;
  done: boolean;
}

const DIRECTIONS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

const cell = (r: number, c: number) => `(${r}, ${c})`;
const moves = (count: number) => `${count} ${count === 1 ? 'move' : 'moves'}`;

function record({ grid, k }: SpgoInput): Frame<DominanceState>[] {
  const rows = grid.length;
  const columns = grid[0]!.length;
  const best = Array.from({ length: rows }, () => new Array<number>(columns).fill(-1));
  let cur: [number, number] | null = null;
  let rem: number | null = null;
  let steps = 0;
  let probe: [number, number] | null = null;
  let verdict: DominanceState['verdict'] = null;
  let queued = 0;
  let pruned = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<DominanceState>(() => ({
    grid,
    k,
    best: best.map((row) => row.slice()),
    cur,
    rem,
    steps,
    probe,
    verdict,
    queued,
    pruned,
    answer,
    done: false,
  }));

  if (rows === 1 && columns === 1) {
    emit('INIT', '1×1 grid', `The grid is a single cell, so the start is already the goal.`, {});
    answer = 0;
    emit('DONE', '0 moves', `Start equals goal: return 0.`, { done: true }, 'good');
    return frames;
  }

  emit(
    'INIT',
    `best = -1`,
    `best[r][c] keeps the largest elimination budget any arrival has brought to a cell; it starts at -1 (never reached). An arrival with no more budget than an earlier one is useless.`,
    {},
  );

  best[0]![0] = k;
  const queue: { row: number; column: number; remaining: number; steps: number }[] = [
    { row: 0, column: 0, remaining: k, steps: 0 },
  ];
  queued = 1;
  cur = [0, 0];
  rem = k;
  emit(
    'SEED',
    `queue (0, 0, ${k})`,
    `Queue the start (0, 0) with all k=${k} eliminations and set best[0][0] = ${k}. One number per cell replaces a visited flag per (cell, budget) pair.`,
    {},
  );

  let head = 0;
  while (head < queue.length) {
    const current = queue[head]!;
    head++;
    cur = [current.row, current.column];
    rem = current.remaining;
    steps = current.steps;
    probe = null;
    verdict = null;
    emit(
      'POP',
      `${cell(current.row, current.column)} rem ${current.remaining}`,
      `Dequeue ${cell(current.row, current.column)} reached in ${moves(current.steps)} with ${current.remaining} ${current.remaining === 1 ? 'elimination' : 'eliminations'} left, and try its four neighbours.`,
      {},
    );
    for (const [dr, dc] of DIRECTIONS) {
      const nextRow = current.row + dr;
      const nextColumn = current.column + dc;
      if (nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns) continue;
      const remaining = current.remaining - grid[nextRow]![nextColumn]!;
      if (remaining < 0) continue;
      const held = best[nextRow]![nextColumn]!;
      if (remaining <= held) {
        pruned++;
        probe = [nextRow, nextColumn];
        verdict = 'prune';
        emit(
          'PRUNE',
          `skip ${cell(nextRow, nextColumn)}`,
          `${cell(nextRow, nextColumn)} would arrive with ${remaining} left, but best there is already ${held} from an arrival no later than this one — it can do nothing that one cannot. Skip it.`,
          {},
        );
        continue;
      }
      if (nextRow === rows - 1 && nextColumn === columns - 1) {
        answer = current.steps + 1;
        probe = [nextRow, nextColumn];
        verdict = 'push';
        emit(
          'GOAL',
          `${answer} moves`,
          `${cell(nextRow, nextColumn)} is the goal, reached with ${remaining} left. BFS goes in move order, so return ${current.steps} + 1 = ${answer}, the fewest moves.`,
          { done: true },
          'good',
        );
        return frames;
      }
      best[nextRow]![nextColumn] = remaining;
      queue.push({ row: nextRow, column: nextColumn, remaining, steps: current.steps + 1 });
      queued++;
      probe = [nextRow, nextColumn];
      verdict = 'push';
      emit(
        'PUSH',
        `push ${cell(nextRow, nextColumn)} rem ${remaining}`,
        `${cell(nextRow, nextColumn)}${grid[nextRow]![nextColumn] === 1 ? ' is an obstacle, so breaking it costs one elimination; it' : ''} arrives with ${remaining} left, more than best ${held}. Set best = ${remaining} and queue it at ${moves(current.steps + 1)}.`,
        {},
      );
    }
  }

  cur = null;
  rem = null;
  probe = null;
  verdict = null;
  answer = -1;
  emit(
    'DONE',
    'no path (-1)',
    `The queue is empty and the goal was never reached with a usable budget: return -1. Dominance skipped ${pruned} ${pruned === 1 ? 'arrival' : 'arrivals'} along the way.`,
    { done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DominanceState>) {
  const s = frame.state;
  const cellTone = (r: number, c: number) => {
    if (s.probe && s.probe[0] === r && s.probe[1] === c) {
      return s.verdict === 'prune' ? 'bad' : s.done ? 'found' : 'fill';
    }
    if (s.cur && s.cur[0] === r && s.cur[1] === c) return 'active';
    if (s.best[r]![c]! >= 0) return 'visited';
    return s.grid[r]![c] === 1 ? 'water' : 'land';
  };
  const label = (r: number, c: number) =>
    s.best[r]![c]! >= 0 ? String(s.best[r]![c]) : s.grid[r]![c] === 1 ? '✕' : '·';
  const answerTone = s.done ? (s.answer !== null && s.answer >= 0 ? 'good' : 'bad') : 'accent';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat
              k="moves"
              v={s.answer !== null && s.answer >= 0 ? s.answer : s.steps}
              tone="accent"
            />
            <RailStat k="rem k" v={s.rem ?? '—'} />
          </RailGroup>
          <RailGroup label="states">
            <RailStat k="queued" v={s.queued} />
            <RailStat k="pruned" v={s.pruned} />
          </RailGroup>
          {s.done && (
            <RailResult
              label="answer"
              value={s.answer !== null && s.answer >= 0 ? `${s.answer}` : '-1'}
              tone={answerTone}
            />
          )}
        </>
      }
    >
      <GridBoard grid={s.grid} cellTone={cellTone} label={label} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DominanceState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? cell(s.cur[0], s.cur[1]) : '—'} />
      <VizStatRow k="remaining" v={s.rem ?? '—'} />
      <VizStatRow k="moves" v={s.steps} />
      <VizStatRow
        k="neighbour"
        v={s.probe ? `${cell(s.probe[0], s.probe[1])} ${s.verdict ?? ''}` : '—'}
      />
      <VizStatRow k="queued / pruned" v={`${s.queued} / ${s.pruned}`} />
      <VizStatRow k="answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati';
export const approachId = 'remaining-budget-dominance';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C·K) worst case',
  space: 'O(R·C·K) worst-case queued states',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DominanceState | undefined;
    const ans = s?.answer ?? -1;
    return { ok: ans !== -1, label: ans === -1 ? 'no path (-1)' : `${ans} moves` };
  },
};
