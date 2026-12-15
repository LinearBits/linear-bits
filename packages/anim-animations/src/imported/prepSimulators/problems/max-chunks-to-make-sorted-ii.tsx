import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailResult,
  vizText,
} from '@linear-anim/runtime';

interface ChunksInput {
  arr: number[];
}

interface ChunksState {
  arr: number[];
  i: number | null; // current index being processed
  val: number | null; // arr[i]!
  mx: number | null; // running max for the chunk being built
  stack: number[]; // monotonic stack of chunk maxima
  poppedTop: number | null; // value just popped from the stack (merge step)
  pushedThisStep: boolean; // did we just push mx onto the stack
  done: boolean;
}

function record({ arr }: ChunksInput): Frame<ChunksState>[] {
  const stack: number[] = [];

  const { emit, frames } = createPrepRecorder<ChunksState>(() => ({
    arr,
    i: null,
    val: null,
    mx: null,
    stack: stack.slice(),
    poppedTop: null,
    pushedThisStep: false,
    done: false,
  }));

  emit(
    'INIT',
    `n=${arr.length}`,
    `Max Chunks To Make Sorted II: split the array into the most chunks so that sorting each chunk independently yields the fully sorted array. We keep a monotonic stack where each entry is the max of one chunk; the final stack size is the answer.`,
    {},
  );

  for (let i = 0; i < arr.length; i++) {
    const val = arr[i]!;
    let mx = val;
    emit(
      'SCAN',
      `arr[${i}]=${val}`,
      `Look at arr[${i}] = ${val}. A new chunk can start here only if every existing chunk-max to the left is <= ${val}; otherwise this value belongs inside an earlier chunk, so we must merge. Start the running max at ${val}.`,
      { i, val, mx },
    );

    let merged = false;
    while (stack.length > 0 && stack[stack.length - 1]! > val!) {
      const top = stack[stack.length - 1]!;
      stack.pop();
      merged = true;
      if (top! > mx!) mx = top;
      emit(
        'MERGE',
        `pop ${top}`,
        `The top chunk-max ${top} is greater than ${val}, so ${val} can't begin a new chunk — that chunk must absorb it. Pop ${top} and fold it into the running max: max becomes ${mx}.`,
        { i, val, mx, poppedTop: top },
      );
    }

    stack.push(mx!);
    emit(
      'PUSH',
      `push ${mx}`,
      merged
        ? `No remaining chunk-max exceeds ${val}, so the merged chunk (now holding ${val}) keeps max ${mx}. Push ${mx} back as its representative. Stack size (chunk count so far) is ${stack.length}.`
        : `No chunk-max on the stack exceeds ${val}, so ${val} opens a chunk of its own with max ${mx}. Push ${mx}. Stack size (chunk count so far) is ${stack.length}.`,
      { i, val, mx, pushedThisStep: true },
    );
  }

  const chunkWord = stack.length === 1 ? 'chunk' : 'chunks';
  emit(
    'DONE',
    `${stack.length} ${chunkWord}`,
    stack.length === 1
      ? `Every element is placed. The stack holds a single chunk maximum, so the array cannot be cut: the answer is 1 chunk.`
      : `Every element is placed. The stack holds ${stack.length} chunk maxima, so the array can be cut into at most ${stack.length} chunks that each sort independently into the final sorted order.`,
    { done: true },
    'good',
  );

  return frames;
}

function View({ frame, compact }: PluginViewProps<ChunksState>) {
  const s = frame.state;
  const tone = (i: number): BarTone => {
    if (s.done) return 'sorted';
    if (s.i === i) return 'pivot';
    if (s.i !== null && i > s.i) return 'idle';
    return 'compare';
  };
  const stackItems = s.stack.map((mx, i) => ({
    label: mx,
    ...(s.pushedThisStep && i === s.stack.length - 1
      ? { tone: 'good' as const }
      : i === s.stack.length - 1
        ? { tone: 'accent' as const }
        : {}),
  }));
  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="chunk max" items={stackItems} topLabel="top" />
          {s.poppedTop !== null && <RailResult label="popped" value={s.poppedTop} tone="bad" />}
          {s.done && (
            <RailResult
              label="chunks"
              value={s.stack.length}
              tone="good"
            />
          )}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        chunks so far = <span className="font-mono text-ink">{s.stack.length}</span>
        {s.val !== null && !s.done && (
          <>
            {' · '}val = <span className="font-mono text-ink">{s.val}</span>
            {s.mx !== null && (
              <>
                {' · '}running max = <span className="font-mono text-ink">{s.mx}</span>
              </>
            )}
          </>
        )}
      </div>
      <ArrayBars values={s.arr} tone={tone} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ChunksState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="arr[i]" v={s.val ?? '—'} />
      <VizStatRow k="running max" v={s.mx ?? '—'} />
      <VizStatRow k="stack top" v={s.stack.length ? s.stack[s.stack.length - 1]! : '—'} />
      <VizStatRow k="stack (chunks)" v={`[${s.stack.join(', ')}]`} />
      <VizStatRow k="chunk count" v={s.stack.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-sorting-max-chunks-to-make-sorted-ii';
export const title = 'Max Chunks To Make Sorted II';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-sorting-max-chunks-to-make-sorted-ii');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mc1', label: '[5,4,3,2,1]', value: { arr: [5, 4, 3, 2, 1] } },
    { id: 'mc2', label: '[2,1,3,4,4]', value: { arr: [2, 1, 3, 4, 4] } },
    {
      id: 'mc3',
      label: '[0,3,1,2,5,4]',
      value: { arr: [0, 3, 1, 2, 5, 4] },
      hint: 'Answer 3: [0] | [3,1,2] | [5,4]. When 1 and 2 merge into the chunk opened by 3, the plate pushed back must stay 3; pushing the smaller value would let 2 open a false chunk and answer 4.',
    },
  ] satisfies SampleInput<ChunksInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ChunksState | undefined;
    const n = s ? s.stack.length : 0;
    return { ok: true, label: `${n} chunk${n === 1 ? '' : 's'}` };
  },
};
