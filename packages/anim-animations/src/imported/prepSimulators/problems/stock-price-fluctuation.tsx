import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { DualHeapScale, OpBanner, dkMeta, dkSteps } from './design-family-kit';

type StockOp =
  | { kind: 'update'; timestamp: number; price: number }
  | { kind: 'current' }
  | { kind: 'maximum' }
  | { kind: 'minimum' };

interface StockInput {
  ops: StockOp[];
}

interface HeapEntry {
  price: number;
  timestamp: number;
}

interface StockState {
  records: Record<number, number>;
  latestTime: number;
  maxH: HeapEntry[];
  minH: HeapEntry[];
  op: string;
  result: number | null;
  highlightMax: boolean;
  highlightMin: boolean;
  outputs: number[];
  done: boolean;
}

function record({ ops }: StockInput): Frame<StockState>[] {
  const records: Record<number, number> = {};
  let latestTime = 0;
  const maxH: HeapEntry[] = [];
  const minH: HeapEntry[] = [];
  const outputs: number[] = [];

  const { emit, frames } = createPrepRecorder<StockState>(() => ({
    records: { ...records },
    latestTime,
    maxH: maxH.map((x) => ({ ...x })),
    minH: minH.map((x) => ({ ...x })),
    op: '',
    result: null,
    highlightMax: false,
    highlightMin: false,
    outputs: outputs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty',
    `Stock Price Fluctuation: the map timestamp → price is the truth and latestTime is the largest timestamp seen. Every update also pushes (price, timestamp) onto a max-heap and a min-heap; maximum/minimum pop tops the map no longer confirms.`,
    {},
  );

  // Pops stale tops (the sort stands in for the heap order) and describes each ghost.
  const clean = (h: HeapEntry[]): string[] => {
    const ghosts: string[] = [];
    while (h.length > 0 && records[h[0]!.timestamp] !== h[0]!.price) {
      const ghost = h.shift()!;
      ghosts.push(
        `${ghost.price}@${ghost.timestamp} (t${ghost.timestamp} now holds ${records[ghost.timestamp]!})`,
      );
    }
    return ghosts;
  };

  for (const o of ops) {
    if (o.kind === 'update') {
      const previous = records[o.timestamp];
      records[o.timestamp] = o.price;
      if (o.timestamp > latestTime) latestTime = o.timestamp;
      maxH.push({ price: o.price, timestamp: o.timestamp });
      minH.push({ price: o.price, timestamp: o.timestamp });
      emit(
        'UPDATE',
        `@${o.timestamp}=${o.price}`,
        `Update(${o.timestamp}, ${o.price}): map[${o.timestamp}] = ${o.price}${previous !== undefined ? ` (correcting ${previous}; the old slip ${previous}@${o.timestamp} stays in both heaps as a ghost)` : ''}, push ${o.price}@${o.timestamp} onto both heaps; latestTime = ${latestTime}.`,
        { op: `update ${o.timestamp}=${o.price}`, records: { ...records }, latestTime },
      );
    } else if (o.kind === 'current') {
      const cur = records[latestTime]!;
      outputs.push(cur);
      emit(
        'CURRENT',
        String(cur),
        `Current(): latest timestamp ${latestTime} → price ${cur}.`,
        { op: 'current', result: cur, latestTime },
        'good',
      );
    } else if (o.kind === 'maximum') {
      maxH.sort((a, b) => b.price - a.price);
      const ghosts = clean(maxH);
      const mx = maxH[0]?.price ?? 0;
      outputs.push(mx);
      emit(
        'MAX',
        String(mx),
        `Maximum(): ${ghosts.length ? `pop the ghost${ghosts.length === 1 ? '' : 's'} ${ghosts.join(', ')}; ` : ''}the top ${mx}@${maxH[0]?.timestamp} matches the map → ${mx}.`,
        { op: 'maximum', result: mx, highlightMax: true, maxH: maxH.map((x) => ({ ...x })) },
        'good',
      );
    } else {
      minH.sort((a, b) => a.price - b.price);
      const ghosts = clean(minH);
      const mn = minH[0]?.price ?? 0;
      outputs.push(mn);
      emit(
        'MIN',
        String(mn),
        `Minimum(): ${ghosts.length ? `pop the ghost${ghosts.length === 1 ? '' : 's'} ${ghosts.join(', ')}; ` : ''}the top ${mn}@${minH[0]?.timestamp} matches the map → ${mn}.`,
        { op: 'minimum', result: mn, highlightMin: true, minH: minH.map((x) => ({ ...x })) },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `[${outputs.join(', ')}]`,
    `current/maximum/minimum returned [${outputs.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<StockState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const sortedMax = [...s.maxH].sort((a, b) => b.price - a.price);
  const sortedMin = [...s.minH].sort((a, b) => a.price - b.price);

  const step = s.done
    ? 3
    : s.highlightMax || s.highlightMin
      ? 2
      : s.op === 'current'
        ? 2
        : s.op
          ? 1
          : 0;

  const recordEntries: KVSpec[] = Object.entries(s.records)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([t, p]) => {
      const ts = Number(t);
      const prevPrice = prev?.records[ts];
      return {
        k: `t=${t}${ts === s.latestTime ? ' (latest)' : ''}`,
        v: `$${p}`,
        state:
          ts === s.latestTime && s.op === 'current'
            ? 'hit'
            : prevPrice !== undefined && prevPrice !== p
              ? 'bumped'
              : prevPrice === undefined && prev
                ? 'fresh'
                : 'idle',
      };
    });

  const outItems: OutputItem[] = s.outputs.map((o, i) => ({
    text: String(o),
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'records[t] = price (ground truth)',
        'push (price, t) to maxHeap & minHeap',
        'lazily pop stale tops where records[t] != price',
        'return current / max / min',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'latestTime', v: s.latestTime ? `t=${s.latestTime}` : '—', tone: 'now' },
        { k: 'timestamps', v: Object.keys(s.records).length, tone: 'mem' },
        ...(s.result !== null ? [{ k: 'return', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={s.op ? `${s.op}${s.result !== null ? ` → ${s.result}` : ''}` : 'StockPrice()'}
          tone={s.result !== null || s.done ? 'good' : 'now'}
          pills={[
            {
              label: 'latest',
              value: s.latestTime ? `t=${s.latestTime} ($${s.records[s.latestTime]})` : '—',
              tone: 'look',
            },
            ...(s.result !== null
              ? [{ label: 'return', value: s.result, tone: 'good' as const }]
              : []),
          ]}
        />

        <DualHeapScale
          leftTitle="Max-Heap (price desc · stale ghosts crossed out)"
          leftBadge={
            sortedMax[0] ? `top: $${sortedMax[0].price}@t${sortedMax[0].timestamp}` : 'empty'
          }
          leftHighlight={s.highlightMax}
          leftItems={sortedMax.slice(0, 6).map((e, i) => {
            const stale = s.records[e.timestamp] !== e.price;
            return {
              id: `max-${e.timestamp}-${e.price}-${i}`,
              label: `$${e.price}`,
              sub: `@t${e.timestamp}${stale ? ' ghost' : ''}`,
              top: i === 0 && !stale,
              stale,
              tone: i === 0 && s.highlightMax ? 'good' : 'look',
            };
          })}
          rightTitle="Min-Heap (price asc · stale ghosts crossed out)"
          rightBadge={
            sortedMin[0] ? `top: $${sortedMin[0].price}@t${sortedMin[0].timestamp}` : 'empty'
          }
          rightHighlight={s.highlightMin}
          rightItems={sortedMin.slice(0, 6).map((e, i) => {
            const stale = s.records[e.timestamp] !== e.price;
            return {
              id: `min-${e.timestamp}-${e.price}-${i}`,
              label: `$${e.price}`,
              sub: `@t${e.timestamp}${stale ? ' ghost' : ''}`,
              top: i === 0 && !stale,
              stale,
              tone: i === 0 && s.highlightMin ? 'good' : 'mem',
            };
          })}
        />

        <div className="hk-row">
          <Pane
            label="Ground-Truth Ledger — records[timestamp] → latest price"
            tag={s.latestTime ? `latest t=${s.latestTime}` : 'empty'}
            tagTone="mem"
          >
            <KVMap entries={recordEntries} emptyText="no timestamps recorded yet" />
          </Pane>
          <OutputPill
            label="Query Return Stream (current / max / min)"
            items={outItems}
            tone="good"
            emptyText="no queries yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<StockState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="latest" v={s.latestTime} />
      <VizStatRow k="result" v={s.result ?? '—'} />
      <VizStatRow k="records" v={Object.keys(s.records).length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-stock-price-fluctuation';
export const title = 'Stock Price Fluctuation';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('stock-price-fluctuation');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'stk1',
      label: 'update + min/max/current',
      value: {
        ops: [
          { kind: 'update', timestamp: 1, price: 10 },
          { kind: 'update', timestamp: 2, price: 5 },
          { kind: 'maximum' },
          { kind: 'minimum' },
          { kind: 'current' },
        ],
      },
    },
    {
      id: 'stk2',
      label: 'correct an old timestamp',
      value: {
        ops: [
          { kind: 'update', timestamp: 1, price: 10 },
          { kind: 'update', timestamp: 2, price: 5 },
          { kind: 'update', timestamp: 1, price: 3 },
          { kind: 'current' },
          { kind: 'maximum' },
          { kind: 'minimum' },
        ],
      },
      hint: 'update(1,3) corrects t1, so current stays 5 (t2 is still the latest), maximum pops the ghost 10@1 and answers 5, and minimum is the corrected 3 → [5, 5, 3]',
    },
    {
      id: 'stk3',
      label: 'queries between updates',
      value: {
        ops: [
          { kind: 'update', timestamp: 1, price: 10 },
          { kind: 'update', timestamp: 2, price: 5 },
          { kind: 'current' },
          { kind: 'maximum' },
          { kind: 'update', timestamp: 1, price: 3 },
          { kind: 'maximum' },
          { kind: 'update', timestamp: 4, price: 2 },
          { kind: 'minimum' },
        ],
      },
      hint: 'current 5 and maximum 10 before the correction; after update(1,3) the ghost 10@1 is popped so maximum is 5; update(4,2) adds the new minimum 2 → [5, 10, 5, 2]',
    },
  ] satisfies SampleInput<StockInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StockState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.outputs.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
