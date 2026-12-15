import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { minHeapPopGeneric, minHeapPushGeneric } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
} from '@linear-anim/runtime';

interface StreamItem {
  val: number;
  stream: number;
  idx: number;
}

interface MergeStreamsInput {
  streams: number[][];
}

interface MergeStreamsState {
  streams: number[][];
  /** Each stream's next unread index. */
  cursors: number[];
  heap: StreamItem[];
  out: number[];
  popped: StreamItem | null;
  done: boolean;
}

const cmpStreamItem = (a: StreamItem, b: StreamItem) => a.val - b.val;

function record({ streams }: MergeStreamsInput): Frame<MergeStreamsState>[] {
  const cursors = streams.map(() => 0);
  let heap: StreamItem[] = [];
  const out: number[] = [];

  const { emit, frames } = createPrepRecorder<MergeStreamsState>(() => ({
    streams,
    cursors: cursors.slice(),
    heap: heap.slice(),
    out: out.slice(),
    popped: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${streams.length}`,
    `Merge K sorted streams: seed a min-heap with the first element of each non-empty stream. Repeatedly popMin, append to output, push that stream's next.`,
    {},
  );

  for (let si = 0; si < streams.length; si++) {
    if (streams[si]!.length > 0) {
      const it: StreamItem = { val: streams[si]![0]!, stream: si, idx: 0 };
      heap = minHeapPushGeneric(heap, it, cmpStreamItem);
      emit('SEED', `s${si}→${it.val}`, `Seed heap with stream ${si}'s head: ${it.val}.`, {
        heap: heap.slice(),
        cursors: cursors.slice(),
      });
    } else {
      emit('SKIP', `s${si} empty`, `Stream ${si} is empty — it gets no heap slot.`, {
        heap: heap.slice(),
        cursors: cursors.slice(),
      });
    }
  }

  while (heap.length > 0) {
    let popped: StreamItem;
    [heap, popped] = minHeapPopGeneric(heap, cmpStreamItem);
    out.push(popped.val);
    emit(
      'POP',
      `take ${popped.val}`,
      `PopMin: value ${popped.val} from stream ${popped.stream} (index ${popped.idx}). Append to merged output.`,
      { heap: heap.slice(), out: out.slice(), popped, cursors: cursors.slice() },
      'good',
    );
    cursors[popped.stream]! = popped.idx + 1;
    const next = popped.idx + 1;
    if (next < streams[popped.stream]!.length) {
      const nxt: StreamItem = {
        val: streams[popped.stream]![next]!,
        stream: popped.stream,
        idx: next,
      };
      heap = minHeapPushGeneric(heap, nxt, cmpStreamItem);
      emit(
        'PUSH',
        `s${nxt.stream}→${nxt.val}`,
        `Stream ${popped.stream} has a next element ${nxt.val} — push it into the heap.`,
        { heap: heap.slice(), cursors: cursors.slice(), out: out.slice(), popped },
      );
    }
  }

  emit(
    'DONE',
    `[${out.join(', ')}]`,
    `Heap empty — all streams exhausted. Merged sorted output: [${out.join(', ')}].`,
    { out: out.slice(), done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MergeStreamsState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailStack
        label="min-heap"
        items={
          s.heap.length
            ? [...s.heap].sort((a, b) => a.val - b.val).map((it) => `s${it.stream}:${it.val}`)
            : []
        }
        topLabel="min"
      />
      <RailGroup label="last pop">
        <RailStat k="stream" v={s.popped ? `s${s.popped.stream}` : '—'} />
        <RailStat k="val" v={s.popped ? s.popped.val : '—'} tone="accent" />
      </RailGroup>
      <RailResult
        label="merged"
        value={s.out.length ? `[${s.out.join(', ')}]` : '—'}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>streams (cursors mark next unread)</div>
      {s.streams.map((st, si) => (
        <div key={si} className={cn('font-mono', vizText.sm)}>
          s{si}:{' '}
          {st.map((v, i) => (
            <span
              key={i}
              className={cn(
                'mr-1',
                i < s.cursors[si]!
                  ? 'text-ink3 line-through'
                  : i === s.cursors[si]!
                    ? 'rounded bg-accentbg text-accent'
                    : 'text-ink',
              )}
            >
              {v}
            </span>
          ))}
        </div>
      ))}
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MergeStreamsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="heap size" v={s.heap.length} />
      <VizStatRow k="heap min" v={s.heap.length ? Math.min(...s.heap.map((h) => h.val)) : '—'} />
      <VizStatRow k="merged len" v={s.out.length} />
      <VizStatRow k="last popped" v={s.popped ? `s${s.popped.stream}:${s.popped.val}` : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-merge-k-sorted-streams-in-one';
export const title = 'Merge K sorted streams in one';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-streams-io-merge-k-sorted-streams-in-one');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'mks1',
      label: '[[1,4,7],[2,5,8],[3,6,9]]',
      value: {
        streams: [
          [1, 4, 7],
          [2, 5, 8],
          [3, 6, 9],
        ],
      },
    },
    {
      id: 'mks2',
      label: '[[1,10],[2,3,4]]',
      value: {
        streams: [
          [1, 10],
          [2, 3, 4],
        ],
      },
    },
    {
      id: 'mks3',
      label: '[[-2,0,5],[],[0,0,3],[7]]',
      hint: 'Expect [-2, 0, 0, 0, 3, 5, 7]: the empty stream is never seeded (reading its head would crash), equal values from different streams are all emitted, and the one-item stream [7] drains last.',
      value: {
        streams: [[-2, 0, 5], [], [0, 0, 3], [7]],
      },
    },
    {
      id: 'mks4',
      label: '[[],[]]',
      hint: 'Expect []: no stream has a head, so the heap starts empty and the merge returns an empty list (in Go an empty slice, not nil).',
      value: {
        streams: [[], []],
      },
    },
  ] satisfies SampleInput<MergeStreamsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MergeStreamsState | undefined;
    if (!s?.done) return { ok: false, label: 'incomplete' };
    const flat = s.streams.flat().sort((a, b) => a - b);
    const ok = s.out.length === flat.length && s.out.every((v, i) => v === flat[i]!);
    return { ok, label: `[${s.out.join(', ')}]` };
  },
};
