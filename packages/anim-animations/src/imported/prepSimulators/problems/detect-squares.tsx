import practiceQuiz from '@linearbits/course-design/problem-quizzes/detect-squares' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type SqOp = { kind: 'add'; point: [number, number] } | { kind: 'count'; point: [number, number] };

interface SqInput {
  ops: SqOp[];
}

interface SqState {
  points: [number, number][];
  counts: Record<string, number>;
  op: string;
  result: number | null;
  /** Every count() answer so far, in call order — the transcript's output. */
  results: number[];
  done: boolean;
}

const key = (p: [number, number]) => `${p[0]!},${p[1]!}`;

function record({ ops }: SqInput): Frame<SqState>[] {
  const counts: Record<string, number> = {};
  const pts: [number, number][] = [];
  const results: number[] = [];

  const { emit, frames } = createPrepRecorder<SqState>(() => ({
    points: pts.map((p) => [...p] as [number, number]),
    counts: { ...counts },
    op: '',
    result: null,
    results: [...results],
    done: false,
  }));

  emit(
    'INIT',
    'empty',
    'A stored point the same distance away on both axes is a diagonal corner. Multiply its count by the two other corners.',
    {},
  );

  for (const o of ops) {
    if (o.kind === 'add') {
      const p = o.point;
      const k = key(p);
      counts[k]! = (counts[k]! ?? 0) + 1;
      pts.push(p);
      emit(
        'ADD',
        key(p),
        `Add(${p[0]!},${p[1]!}): cnt[(${k})] → ${counts[k]!}${counts[k]! > 1 ? ' (a repeat counts as a separate point)' : ''}. Points added so far: ${pts.length}.`,
        { op: `add (${p[0]!},${p[1]!})` },
      );
    } else {
      const [qx, qy] = o.point;
      let res = 0;
      for (const [k, freq] of Object.entries(counts)) {
        const [px, py] = k.split(',').map(Number) as [number, number];
        if (px === qx || Math.abs(px - qx) !== Math.abs(py - qy)) continue;
        const side = counts[key([px, qy])] ?? 0;
        const other = counts[key([qx, py])] ?? 0;
        const ways = freq * side * other;
        res += ways;
        emit(
          'CORNER',
          `(${px},${py}) +${ways}`,
          `Count(${qx},${qy}): (${px},${py}) ×${freq} is a diagonal corner (side ${Math.abs(px - qx)}). Other corners (${px},${qy}) ×${side} and (${qx},${py}) ×${other} → +${ways}, running total ${res}.`,
          { op: `count (${qx},${qy})`, result: res },
        );
      }
      results.push(res);
      emit(
        'COUNT',
        `(${qx},${qy}) → ${res}`,
        `Count(${qx},${qy}) = ${res}: ${res === 0 ? 'no stored diagonal corner completes a square' : 'the sum of those products'}. Points with x = ${qx} or |dx| ≠ |dy| were skipped, so the query never pairs with itself.`,
        { op: `count (${qx},${qy})`, result: res },
        'good',
      );
    }
  }

  emit(
    'DONE',
    'done',
    `Done. count() returned [${results.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<SqState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isCount = s.op.startsWith('count');
  const coordMatch = /\((\d+),(\d+)\)/.exec(s.op);
  const qx = coordMatch ? Number(coordMatch[1]) : null;
  const qy = coordMatch ? Number(coordMatch[2]) : null;

  const step = s.done ? 3 : isCount ? 2 : s.op.startsWith('add') ? 1 : 0;

  const diagCorners = new Set<string>();
  const sideCorners = new Set<string>();
  const squareProducts: KVSpec[] = [];

  if (isCount && qx !== null && qy !== null) {
    for (const [k, freq] of Object.entries(s.counts)) {
      const [px, py] = k.split(',').map(Number) as [number, number];
      if (px === qx || Math.abs(px - qx) !== Math.abs(py - qy)) continue;
      diagCorners.add(k);
      const k1 = `${px},${qy}`;
      const k2 = `${qx},${py}`;
      sideCorners.add(k1);
      sideCorners.add(k2);
      const c1 = s.counts[k1] ?? 0;
      const c2 = s.counts[k2] ?? 0;
      const ways = freq * c1 * c2;
      squareProducts.push({
        k: `diag (${px},${py}) side=${Math.abs(px - qx)}`,
        v: `${freq}×${c1}×${c2} = +${ways}`,
        state: ways > 0 ? 'hit' : 'idle',
      });
    }
  }

  const pointEntries: KVSpec[] = Object.entries(s.counts).map(([k, freq]) => {
    const prevFreq = prev?.counts[k];
    return {
      k: `(${k})`,
      v: `×${freq}`,
      state: diagCorners.has(k)
        ? 'hit'
        : sideCorners.has(k)
          ? 'bumped'
          : prevFreq === undefined && prev
            ? 'fresh'
            : prevFreq !== undefined && prevFreq !== freq
              ? 'bumped'
              : 'idle',
    };
  });

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'add(p) increments counts[(x,y)]',
        'scan stored p where px != qx && |dx| == |dy|',
        'ways += cnt[px,py] * cnt[px,qy] * cnt[qx,py]',
        'return sum of ways',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'total pts', v: s.points.length, tone: 'mem' },
        { k: 'distinct', v: Object.keys(s.counts).length, tone: 'look' },
        ...(s.result !== null ? [{ k: 'squares', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : isCount ? 'COUNT' : s.op ? 'ADD POINT' : 'INIT'}
          sig={s.op ? `${s.op}${s.result !== null ? ` → ${s.result}` : ''}` : 'DetectSquares()'}
          tone={s.done || (s.result !== null && s.result > 0) ? 'good' : 'now'}
          pills={[
            {
              label: 'points',
              value: `${s.points.length} (${Object.keys(s.counts).length} unique)`,
              tone: 'mem',
            },
            ...(isCount && qx !== null && qy !== null
              ? [{ label: 'query corner', value: `(${qx}, ${qy})`, tone: 'now' as const }]
              : []),
            ...(s.result !== null
              ? [{ label: 'squares', value: s.result, tone: 'good' as const }]
              : []),
          ]}
        />

        <div className="hk-row">
          <Pane
            label="Point Multiplicity Map — counts[(x, y)] → frequency"
            tag={`${Object.keys(s.counts).length} coordinates`}
            tagTone="mem"
          >
            <KVMap entries={pointEntries} emptyText="no points added yet" />
          </Pane>
          <Pane
            label="Diagonal Corner Products — |dx| == |dy| & px != qx"
            tag={
              isCount ? `${squareProducts.length} diagonal candidate(s)` : 'awaiting count(qx, qy)'
            }
            tagTone={s.result && s.result > 0 ? 'good' : 'look'}
          >
            <KVMap
              entries={squareProducts}
              emptyText={
                isCount
                  ? 'no stored diagonal corners with |dx| == |dy|'
                  : 'run count(qx, qy) to evaluate 4-corner products'
              }
            />
          </Pane>
        </div>

        <OutputPill
          label="count([qx, qy]) Return Stream"
          items={outItems}
          tone="good"
          emptyText="no count() queries yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SqState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="points" v={s.points.length} />
      <VizStatRow k="result" v={s.result ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-detect-squares';
export const title = 'Detect Squares';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'sq1',
      label: 'square from 4 corners',
      value: {
        ops: [
          { kind: 'add', point: [0, 0] },
          { kind: 'add', point: [0, 1] },
          { kind: 'add', point: [1, 0] },
          { kind: 'count', point: [1, 1] },
        ],
      },
    },
    {
      id: 'sq2',
      label: 'one side-8 square',
      hint: 'Returns [1]. (3,2) is the corner diagonal to (11,10), 8 away on both axes, and the other two corners (3,10) and (11,2) are stored once each.',
      value: {
        ops: [
          { kind: 'add', point: [3, 10] },
          { kind: 'add', point: [11, 2] },
          { kind: 'add', point: [3, 2] },
          { kind: 'count', point: [11, 10] },
        ],
      },
    },
    {
      id: 'sq3',
      label: 'duplicates, a stored query point, two square sizes',
      hint: 'Returns [3, 1]. count(1,1): the side-1 square can use either copy of (0,0) (2 ways), and the side-2 square (3,3), (3,1), (1,3) adds 1; the stored (1,1) must not pair with itself. count(3,1): only the side-2 square counts.',
      value: {
        ops: [
          { kind: 'add', point: [1, 1] },
          { kind: 'add', point: [0, 0] },
          { kind: 'add', point: [0, 0] },
          { kind: 'add', point: [0, 1] },
          { kind: 'add', point: [1, 0] },
          { kind: 'add', point: [3, 1] },
          { kind: 'add', point: [3, 3] },
          { kind: 'add', point: [1, 3] },
          { kind: 'add', point: [2, 0] },
          { kind: 'count', point: [1, 1] },
          { kind: 'count', point: [3, 1] },
        ],
      },
    },
  ] satisfies SampleInput<SqInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SqState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
