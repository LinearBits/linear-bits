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
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  KVMap,
  type KVSpec,
  OutputPill,
  type OutputItem,
  Pane,
} from './hash-family-kit';
import { IntervalTrack, OpBanner, dkMeta, dkSteps } from './design-family-kit';

type RangeOp =
  | { kind: 'add'; left: number; right: number }
  | { kind: 'query'; left: number; right: number }
  | { kind: 'remove'; left: number; right: number };

interface RangeInput {
  ops: RangeOp[];
}

interface RangeState {
  intervals: [number, number][];
  op: string;
  left: number | null;
  right: number | null;
  result: boolean | null;
  answers: boolean[];
  done: boolean;
}

function addRange(intervals: [number, number][], left: number, right: number): [number, number][] {
  const merged: [number, number][] = [];
  let i = 0;
  const n = intervals.length;
  while (i < n && intervals[i]![1] < left) {
    merged.push(intervals[i]!);
    i++;
  }
  while (i < n && intervals[i]![0] <= right) {
    left = Math.min(left, intervals[i]![0]);
    right = Math.max(right, intervals[i]![1]);
    i++;
  }
  merged.push([left, right]);
  while (i < n) {
    merged.push(intervals[i]!);
    i++;
  }
  return merged;
}

function queryRange(intervals: [number, number][], left: number, right: number): boolean {
  let lo = 0;
  let hi = intervals.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (intervals[mid]![1] <= left) lo = mid + 1;
    else hi = mid;
  }
  return lo < intervals.length && intervals[lo]![0] <= left && intervals[lo]![1] >= right;
}

function removeRange(
  intervals: [number, number][],
  left: number,
  right: number,
): [number, number][] {
  const result: [number, number][] = [];
  for (const iv of intervals) {
    if (iv[1]! <= left || iv[0]! >= right) {
      result.push(iv);
    } else {
      if (iv[0]! < left) result.push([iv[0]!, left]);
      if (iv[1]! > right) result.push([right, iv[1]!]);
    }
  }
  return result;
}

function record({ ops }: RangeInput): Frame<RangeState>[] {
  let intervals: [number, number][] = [];
  const answers: boolean[] = [];
  const show = () => `[${intervals.map((x) => `[${x[0]!},${x[1]!})`).join(', ')}]`;

  const { emit, frames } = createPrepRecorder<RangeState>(() => ({
    intervals: intervals.map((x) => [...x] as [number, number]),
    op: '',
    left: null,
    right: null,
    result: null,
    answers: answers.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty',
    `Range Module: keep sorted, disjoint, non-touching half-open intervals. AddRange absorbs every overlapping or touching interval; QueryRange needs one interval covering [left, right); RemoveRange clips intervals.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'add') {
      intervals = addRange(intervals, o.left, o.right);
      emit(
        'ADD',
        `[${o.left},${o.right})`,
        `AddRange(${o.left},${o.right}): absorb overlapping or touching intervals → ${show()}.`,
        {
          op: `add [${o.left},${o.right}]`,
          left: o.left,
          right: o.right,
          intervals: intervals.map((x) => [...x] as [number, number]),
        },
      );
    } else if (o.kind === 'query') {
      const ok = queryRange(intervals, o.left, o.right);
      answers.push(ok);
      emit(
        ok ? 'QUERY' : 'MISS',
        String(ok),
        `QueryRange(${o.left},${o.right}): ${ok ? `one interval of ${show()} covers [${o.left},${o.right})` : `no single interval of ${show()} covers [${o.left},${o.right})`} → ${ok}.`,
        {
          op: `query [${o.left},${o.right}]`,
          left: o.left,
          right: o.right,
          result: ok,
          intervals: intervals.map((x) => [...x] as [number, number]),
        },
        ok ? 'good' : 'bad',
      );
    } else {
      intervals = removeRange(intervals, o.left, o.right);
      emit(
        'REMOVE',
        `[${o.left},${o.right})`,
        `RemoveRange(${o.left},${o.right}): clip overlapping intervals → ${show()}.`,
        {
          op: `remove [${o.left},${o.right}]`,
          left: o.left,
          right: o.right,
          intervals: intervals.map((x) => [...x] as [number, number]),
        },
      );
    }
  }

  emit(
    'DONE',
    `answers [${answers.join(', ')}]`,
    `QueryRange answers [${answers.join(', ')}]; tracked intervals end as ${show()}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<RangeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const coords = [
    ...s.intervals.flat(),
    ...(s.left !== null && s.right !== null ? [s.left, s.right] : []),
  ];
  const minT = coords.length ? Math.min(0, ...coords) : 0;
  const maxT = coords.length ? Math.max(35, ...coords) : 35;

  const isQuery = s.op.startsWith('query');
  const isRemove = s.op.startsWith('remove');
  const step = s.done ? 3 : isRemove ? 2 : isQuery ? 1 : 0;
  const tone = s.result === false ? 'bad' : s.result === true || s.done ? 'good' : 'now';

  const ivEntries: KVSpec[] = s.intervals.map(([a, b], i) => {
    const coversQuery =
      isQuery && s.left !== null && s.right !== null && a <= s.left && b >= s.right;
    const wasExactInPrev = prev?.intervals.some(([pa, pb]) => pa === a && pb === b) ?? false;
    return {
      k: `seg #${i + 1}`,
      v: `[${a}, ${b})`,
      state: coversQuery ? 'hit' : !wasExactInPrev && prev ? 'fresh' : 'idle',
    };
  });

  const outItems: OutputItem[] = s.answers.map((ans, i) => ({
    text: String(ans),
    fresh: i === s.answers.length - 1 && prev?.answers.length !== s.answers.length,
    tag: ans ? 'covered' : 'gap',
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps('addRange coalesces overlapping/touching',
        'queryRange binary searches single cover',
        'removeRange clips/splits overlaps',
        'maintain sorted disjoint list',)}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'segments', v: s.intervals.length, tone: 'mem' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.result !== null
          ? [
              {
                k: 'query()',
                v: String(s.result),
                tone: (s.result ? 'good' : 'bad') as 'good' | 'bad',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={s.op ? `${s.op}${s.result !== null ? ` → ${s.result}` : ''}` : 'RangeModule()'}
          tone={tone}
          pills={[
            { label: 'disjoint segs', value: s.intervals.length, tone: 'mem' },
            ...(s.left !== null && s.right !== null
              ? [{ label: 'target', value: `[${s.left}, ${s.right})`, tone: 'now' as const }]
              : []),
            ...(s.result !== null
              ? [
                  {
                    label: 'covered',
                    value: String(s.result),
                    tone: (s.result ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label={`Coalesced Disjoint Timeline — [0 .. ${maxT})`}
          tag={`${s.intervals.length} interval(s)`}
          tagTone={s.result === false ? 'bad' : 'good'}
        >
          <IntervalTrack
            minCoord={minT}
            maxCoord={maxT}
            segments={s.intervals.map(([a, b]) => ({
              start: a,
              end: b,
              label: `[${a},${b})`,
              tone:
                isQuery && s.left !== null && s.right !== null && a <= s.left && b >= s.right
                  ? 'now'
                  : 'good',
            }))}
            probe={
              isQuery && s.result === false && s.left !== null && s.right !== null
                ? {
                    start: s.left,
                    end: s.right,
                    label: `? [${s.left},${s.right})`,
                    tone: 'bad',
                  }
                : null
            }
          />
        </Pane>

        <div className="hk-row">
          <Pane
            label="Tracked Intervals — Non-Touching Sorted [left, right)"
            tag="invariant: a[i].end < a[i+1].start"
            tagTone="look"
          >
            <KVMap entries={ivEntries} emptyText="no tracked ranges — awaiting addRange(l, r)" />
          </Pane>
          <OutputPill
            label="queryRange(left, right) Return Stream"
            items={outItems}
            tone={s.result === false ? 'bad' : 'good'}
            emptyText="no queryRange() calls yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RangeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="intervals" v={s.intervals.length} />
      <VizStatRow k="result" v={s.result === null ? '—' : String(s.result)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-range-module';
export const title = 'Range Module';









const practiceQuiz: QuizQuestion[] = designPracticeQuiz('range-module');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rm1',
      label: 'add, query, remove',
      value: {
        ops: [
          { kind: 'add', left: 10, right: 20 },
          { kind: 'add', left: 15, right: 25 },
          { kind: 'query', left: 12, right: 18 },
          { kind: 'remove', left: 14, right: 16 },
        ],
      },
    },
    {
      id: 'rm2',
      label: 'touching add, hole, trimmed remove',
      value: {
        ops: [
          { kind: 'add', left: 10, right: 20 },
          { kind: 'add', left: 20, right: 30 },
          { kind: 'query', left: 15, right: 25 },
          { kind: 'remove', left: 14, right: 16 },
          { kind: 'query', left: 12, right: 18 },
          { kind: 'query', left: 16, right: 30 },
          { kind: 'remove', left: 5, right: 12 },
          { kind: 'query', left: 10, right: 13 },
          { kind: 'query', left: 12, right: 14 },
        ],
      },
      hint: 'Touching adds merge into [10,30); remove(14,16) leaves a hole, so query(12,18) is false while query(16,30) is true; remove(5,12) trims to [12,14) → [true, false, true, false, true]',
    },
  ] satisfies SampleInput<RangeInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RangeState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.answers.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
