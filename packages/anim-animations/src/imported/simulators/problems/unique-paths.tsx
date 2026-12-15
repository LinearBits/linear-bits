import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import {
  DP_STEPS,
  DpCanvas,
  DpTable,
  dpPhase,
  neighborSources,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface UPInput {
  m: number; // rows
  n: number; // cols
}

interface UPState {
  m: number;
  n: number;
  dp: number[][]; // -1 = not yet filled
  cur: [number, number] | null;
  done: boolean;
}

const pathsLabel = (count: number) => `${count} ${count === 1 ? 'path' : 'paths'}`;

function record({ m, n }: UPInput): Frame<UPState>[] {
  const dp: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(-1));

  const { emit, frames } = createRecorder<UPState>(() => ({
    m,
    n,
    dp: dp.map((r) => r.slice()),
    cur: null,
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
    `${m}×${n}`,
    `Count right/down paths from the top-left to the bottom-right of a ${m}×${n} grid. The board shows every cell (i, j); the code keeps one row dp of ${n} and overwrites it row by row.`,
    null,
  );

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      if (i === 0 && j === 0) {
        dp[i]![j] = 1;
        snap(
          'BASE',
          `dp[0][0]=1`,
          `Base case: dp[0] = 1, exactly 1 way to be at the start cell (0, 0).`,
          [i, j],
        );
      } else if (i === 0) {
        dp[i]![j] = 1;
        snap(
          'EDGE',
          `dp[0][${j}]=1`,
          `Top row: dp[${j}] = 1, since cell (0, ${j}) is only reachable by moving right the whole way.`,
          [i, j],
        );
      } else if (j === 0) {
        dp[i]![j] = 1;
        snap(
          'EDGE',
          `dp[${i}][0]=1`,
          `Row ${i} starts: dp[0] keeps its 1, since cell (${i}, 0) is only reachable by moving down the whole way.`,
          [i, j],
        );
      } else {
        const up = dp[i - 1]![j];
        const left = dp[i]![j - 1];
        dp[i]![j] = up! + left!;
        snap(
          'FILL',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `dp[${j}] += dp[${j - 1}]: dp[${j}] still holds above (${i - 1}, ${j}) = ${up}, dp[${j - 1}] is the left (${i}, ${j - 1}) = ${left}, so (${i}, ${j}) = ${up} + ${left} = ${dp[i]![j]}.`,
          [i, j],
        );
      }
    }
  }

  const total = dp[m - 1]![n - 1]!;
  snap(
    'DONE',
    pathsLabel(total),
    total === 1
      ? `The grid is full. Return dp[${n - 1}] = 1 for cell (${m - 1}, ${n - 1}): exactly 1 unique path.`
      : `The grid is full. Return dp[${n - 1}] = ${total} for cell (${m - 1}, ${n - 1}): ${total} unique paths.`,
    [m - 1, n - 1],
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<UPState>) {
  const s = frame.state;
  const cells = shownGrid(s.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const ans = s.dp[s.m - 1]![s.n - 1]! >= 0 ? s.dp[s.m - 1]![s.n - 1] : null;
  const story = s.done
    ? pathsLabel(ans ?? 0)
    : s.cur && s.cur[0] > 0 && s.cur[1] > 0
      ? `dp[${s.cur[0]}][${s.cur[1]}] = ↑ + ←`
      : s.cur
        ? `dp[${s.cur[0]}][${s.cur[1]}] = ${cells[s.cur[0]]![s.cur[1]]}`
        : `${s.m}×${s.n}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'cell', v: s.cur ? `[${s.cur[0]},${s.cur[1]}]` : '—' },
        { k: 'val', v: s.cur ? String(cells[s.cur[0]]![s.cur[1]]) : '—' },
        {
          k: 'paths',
          v: ans == null ? '…' : String(ans),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={Array.from({ length: s.m }, (_, row) => row)}
        colHeads={Array.from({ length: s.n }, (_, col) => col)}
        active={s.cur}
        sources={neighborSources(s.cur, ['up', 'left'])}
        prev={prev}
        done={s.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<UPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (r: number, c: number) => {
    const v = s.dp[r]?.[c];
    return r >= 0 && c >= 0 && v !== undefined && v >= 0 ? v : '—';
  };
  const done = s.dp[s.m - 1]![s.n - 1]! >= 0;
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${s.m}×${s.n}`} />
      <VizStatRow k="cell" v={s.cur ? `dp[${s.cur[0]}][${s.cur[1]}]` : '—'} />
      <VizStatRow k="from above" v={s.cur ? cell(s.cur[0] - 1, s.cur[1]) : '—'} />
      <VizStatRow k="from left" v={s.cur ? cell(s.cur[0], s.cur[1] - 1) : '—'} />
      <VizStatRow k="answer" v={done ? `${s.dp[s.m - 1]![s.n - 1]} paths` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-77-unique-paths';
export const title = 'Unique Paths';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: '3x3', label: '3 × 3', value: { m: 3, n: 3 } },
    { id: '3x4', label: '3 × 4', value: { m: 3, n: 4 } },
    {
      id: '1x1',
      label: '1 × 1 single cell',
      value: { m: 1, n: 1 },
      hint: 'Expected 1: the start cell is already the finish, so the empty route counts once. A table that seeds the borders but leaves dp[0][0] = 0 wrongly returns 0.',
    },
  ] satisfies SampleInput<UPInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as UPState | undefined;
    const v = s ? s.dp[s.m - 1]![s.n - 1] : 0;
    return { ok: true, label: pathsLabel(v ?? 0) };
  },
};
