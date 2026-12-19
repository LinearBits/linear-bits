import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import {
  Choice,
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface KnapInput {
  weights: number[];
  values: number[];
  capacity: number;
}

interface KnapState {
  weights: number[];
  values: number[];
  capacity: number;
  dp: number[][]; // (n+1) × (capacity+1); -1 = not yet filled
  cur: [number, number] | null; // [i, w] in dp coords
  done: boolean;
}

function record({ weights, values, capacity }: KnapInput): Frame<KnapState>[] {
  const n = weights.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(capacity + 1).fill(-1),
  );
  const { emit, frames } = createRecorder<KnapState>(() => ({
    weights: weights,
    values: values,
    capacity: capacity,
    dp: dp.map((r) => r.slice()),
    cur: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n} items, cap ${capacity}`,
    'Each item is used once. dp[i][w] = best value from the first i items within capacity w. The code keeps one row dp[c], walking c downward; the table shows every row it rolls through.',
    { cur: null },
  );

  // Base row: zero items → value 0 for every capacity.
  for (let w = 0; w <= capacity; w++) dp[0]![w] = 0;
  emit(
    'BASE',
    'row 0 = 0',
    `Base case: with 0 items there is nothing to pack, so dp[0][w] = 0 for every capacity w from 0 to ${capacity}.`,
    { cur: [0, capacity] },
  );

  for (let i = 1; i <= n; i++) {
    const wt = weights[i - 1];
    const val = values[i - 1];
    for (let w = capacity; w >= 0; w--) {
      const skip = dp[i - 1]![w];
      if (wt! <= w) {
        const take = dp[i - 1]![w - wt!]! + val!;
        dp[i]![w] = Math.max(skip!, take);
        const choice =
          take > skip!
            ? ' (take it)'
            : take < skip!
              ? ' (skip it)'
              : ' (a tie: both choices give the same value)';
        emit(
          'FILL',
          `dp[${i}][${w}]=${dp[i]![w]}`,
          `Item ${i} (weight ${wt}, value ${val}) fits in capacity ${w}: skip it for dp[${i - 1}][${w}] = ${skip}, or take it for dp[${i - 1}][${w - wt!}] + ${val} = ${take}. dp[${i}][${w}] = max(${skip}, ${take}) = ${dp[i]![w]}${choice}.`,
          { cur: [i, w] },
        );
      } else {
        dp[i]![w] = skip!;
        emit(
          'FILL',
          `dp[${i}][${w}]=${dp[i]![w]}`,
          `Item ${i} (weight ${wt}) is too heavy for capacity ${w}, so the downward loop stops before it and the cell keeps the previous row: dp[${i}][${w}] = dp[${i - 1}][${w}] = ${skip}.`,
          { cur: [i, w] },
        );
      }
    }
  }

  const ans = dp[n]![capacity];
  emit(
    'DONE',
    `value ${ans}`,
    `The table is full. dp[${n}][${capacity}] = ${ans}, so the best value we can pack within capacity ${capacity} is ${ans}.`,
    { cur: [n, capacity], done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<KnapState>) {
  const s = frame.state;
  const n = s.weights.length;
  const cells = shownGrid(s.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const done = s.done;
  const ans = done ? s.dp[n]![s.capacity] : null;
  const i = s.cur ? s.cur[0] : -1;
  const w = s.cur ? s.cur[1] : -1;
  const wt = i >= 1 ? (s.weights[i - 1] ?? null) : null;
  const skipVal = s.dp[i - 1]?.[w];
  const skip = i >= 1 && w >= 0 && skipVal !== undefined && skipVal >= 0 ? skipVal : null;
  const takePrev = wt !== null && wt <= w ? s.dp[i - 1]?.[w - wt] : undefined;
  const take =
    i >= 1 && wt !== null && wt <= w && takePrev !== undefined && takePrev >= 0
      ? takePrev + s.values[i - 1]!
      : null;
  const sources: DpCoord[] = [];
  if (i >= 1) sources.push([i - 1, w]);
  if (i >= 1 && wt !== null && wt <= w) sources.push([i - 1, w - wt]);
  const picked =
    take !== null && skip !== null
      ? take > skip
        ? 'take'
        : 'skip'
      : take !== null
        ? 'take'
        : skip !== null
          ? 'skip'
          : null;
  const story = s.done
    ? `value ${ans}`
    : i >= 1 && take !== null
      ? `dp[${i}][${w}] = max(skip ${skip}, take ${take})`
      : i >= 1
        ? `dp[${i}][${w}] = skip ${skip}`
        : i >= 0
          ? `dp[${i}][${w}] = ${cells[i]![w]}`
          : `${n} items, cap ${s.capacity}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'item', v: i >= 1 ? `w${wt} v${s.values[i - 1]}` : i === 0 ? '∅' : '—' },
        { k: 'w', v: w >= 0 ? String(w) : '—' },
        {
          k: 'value',
          v: ans == null ? '…' : String(ans),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['∅', ...s.weights.map((weight, index) => `w${weight}`)]}
        colHeads={Array.from({ length: s.capacity + 1 }, (_, cap) => cap)}
        corner="i\\w"
        active={s.cur}
        sources={sources}
        prev={prev}
        done={s.done}
      />
      <Choice
        options={[
          {
            id: 'skip',
            label: 'skip',
            value: skip == null ? '—' : String(skip),
            picked: picked === 'skip',
          },
          {
            id: 'take',
            label: 'take',
            value: take == null ? '—' : String(take),
            picked: picked === 'take',
          },
        ]}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<KnapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const n = s.weights.length;
  const cell = (i: number, w: number) => {
    const v = s.dp[i]?.[w];
    return i >= 0 && w >= 0 && v !== undefined && v >= 0 ? v : '—';
  };
  const done = s.done;
  const i = s.cur ? s.cur[0] : -1;
  const w = s.cur ? s.cur[1] : -1;
  const wt = i >= 1 ? (s.weights[i - 1] ?? null) : null;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? `dp[${i}][${w}]` : '—'} />
      <VizStatRow k="item weight" v={wt ?? '—'} />
      <VizStatRow k="item value" v={i >= 1 ? s.values[i - 1] : '—'} />
      <VizStatRow k="skip = dp[i−1][w]" v={i >= 1 ? cell(i - 1, w) : '—'} />
      <VizStatRow
        k="take = dp[i−1][w−wt]+v"
        v={(() => {
          if (i < 1 || wt === null || wt > w) return '—';
          const prev = s.dp[i - 1]?.[w - wt];
          return prev !== undefined && prev >= 0 ? prev + s.values[i - 1]! : '—';
        })()}
      />
      <VizStatRow k="answer" v={done ? `value ${s.dp[n]![s.capacity]}` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-63-0-1-knapsack';
export const title = '0/1 Knapsack';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'classic',
      label: 'w{1,3,4,5} v{1,4,5,7}, cap 7',
      value: { weights: [1, 3, 4, 5], values: [1, 4, 5, 7], capacity: 7 },
    },
    {
      id: 'small',
      label: 'w{1,2,3} v{6,10,12}, cap 5',
      value: { weights: [1, 2, 3], values: [6, 10, 12], capacity: 5 },
    },
    {
      id: 'free-item',
      label: 'w{1,0} v{5,7}, cap 1',
      value: { weights: [1, 0], values: [5, 7], capacity: 1 },
      hint: 'Expected 12: the weight-0 item still fits after item 1 fills the bag, so take both (5 + 7); a search that stops as soon as the capacity reaches 0 drops it and answers 7.',
    },
  ] satisfies SampleInput<KnapInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KnapState | undefined;
    const v = s ? s.dp[s.weights.length]![s.capacity] : 0;
    return { ok: true, label: `value ${v}` };
  },
};
