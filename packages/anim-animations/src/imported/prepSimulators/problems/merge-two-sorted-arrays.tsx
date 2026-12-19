import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Lane, Track, useReplacedValues } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface MergeInput {
  /** First m entries are the real values of a; the rest are 0-padding slots to fill. */
  a: number[];
  m: number;
  b: number[];
  n: number;
}

interface MergeState {
  a: number[]; // a, mutated in place as we merge from the back
  b: number[];
  m: number;
  n: number;
  i: number | null; // tail pointer into a's real prefix (a[0..m-1]!)
  j: number | null; // tail pointer into b
  k: number | null; // write pointer into a (from the back)
  filled: boolean[]; // which a-slots have been written this run
  chose: 'a' | 'b' | null; // which source supplied a[k]! this step
  done: boolean;
}

function record({ a, m, b, n }: MergeInput): Frame<MergeState>[] {
  const work = a.slice();
  const filled = new Array<boolean>(work.length).fill(false);

  const { emit, frames } = createPrepRecorder<MergeState>(() => ({
    a: work.slice(),
    b,
    m,
    n,
    i: null,
    j: null,
    k: null,
    filled: filled.slice(),
    chose: null,
    done: false,
  }));

  let i = m - 1;
  let j = n - 1;
  let k = m + n - 1;

  emit(
    'INIT',
    `m=${m}, n=${n}`,
    `Merge ${n} values of b into a, which holds ${m} real values followed by ${n} empty slots. Walk all three pointers from the back: i over a's prefix, j over b, k over a's write position. Writing largest-first means we never overwrite an a-value we still need.`,
    { i, j, k },
  );

  while (j >= 0) {
    if (i >= 0 && work[i]! > b[j]!) {
      emit(
        'COMPARE',
        `a[${i}]=${work[i]!} > b[${j}]=${b[j]!}`,
        `a[${i}] = ${work[i]!} is larger than b[${j}] = ${b[j]!}, so a[${i}] is the biggest remaining value. It belongs at a[${k}].`,
        { i, j, k, chose: 'a' },
      );
      work[k]! = work[i]!;
      filled[k]! = true;
      emit(
        'WRITE',
        `a[${k}]=${work[k]!}`,
        `Place ${work[k]!} at a[${k}] and step i back to ${i - 1}.`,
        { i: i - 1, j, k, filled: filled.slice(), chose: 'a' },
      );
      i--;
    } else {
      const reason =
        i < 0
          ? `a's prefix is exhausted (i < 0), so the rest of b just drops in.`
          : `b[${j}] = ${b[j]!} is at least a[${i}] = ${work[i]!}, so b[${j}] is the biggest remaining value.`;
      emit(
        'COMPARE',
        i >= 0 ? `b[${j}]=${b[j]!} ≥ a[${i}]=${work[i]!}` : `b[${j}]=${b[j]!} (a done)`,
        `${reason} It belongs at a[${k}].`,
        { i, j, k, chose: 'b' },
      );
      work[k]! = b[j]!;
      filled[k]! = true;
      emit(
        'WRITE',
        `a[${k}]=${work[k]!}`,
        `Place ${work[k]!} at a[${k}] and step j back to ${j - 1}.`,
        { i, j: j - 1, k, filled: filled.slice(), chose: 'b' },
      );
      j--;
    }
    k--;
  }

  emit(
    'DONE',
    `merged [${work.join(',')}]`,
    k >= 0
      ? `j = ${j}, so j >= 0 fails and the loop ends: every b-value is placed. a[0..${k}] = [${work.slice(0, k + 1).join(', ')}] were already in place and never moved. a = [${work.join(', ')}].`
      : `j = ${j}, so j >= 0 fails and the loop ends: every b-value is placed and every slot was written. a = [${work.join(', ')}].`,
    { i, j, k, done: true },
    'good',
  );

  return frames;
}

const MERGE_STEPS = [
  { id: 'compare', label: 'Compare' },
  { id: 'write', label: 'Write' },
  { id: 'merged', label: 'Merged' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<MergeState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.a, previousFrame?.state.a);
  const wrote = s.filled.some(Boolean);
  const step = s.done ? 2 : wrote ? 1 : 0;
  const story = s.done
    ? `[${s.a.join(', ')}]`
    : s.chose && s.k !== null
      ? `take ${s.chose} → ${s.k}`
      : 'from the back';
  return (
    <ArrayCanvas
      steps={MERGE_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        { k: 'j', v: s.j == null ? '—' : String(s.j) },
        {
          k: 'write',
          v: s.k == null ? '—' : String(s.k),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="a">
        <Track n={s.a.length}>
          <Cells n={s.a.length}>
            {s.a.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                prev={replaced[index]}
                indexOutside
                tone={
                  s.done
                    ? 'is-good'
                    : s.k === index
                      ? 'is-now'
                      : s.filled[index]
                        ? 'is-good'
                        : index < s.m && !s.filled[index]
                          ? ''
                          : 'is-dim'
                }
              />
            ))}
          </Cells>
          <Hopper at={!s.done && s.i !== null && s.i >= 0 ? s.i : null} label="i" side="left" />
          <Hopper
            at={!s.done && s.k !== null && s.k >= 0 ? s.k : null}
            label="k"
            tone="bad"
            side="right"
          />
        </Track>
      </Lane>
      <Lane label="b">
        <Track n={s.b.length}>
          <Cells n={s.b.length}>
            {s.b.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={
                  !s.done && s.j === index ? 'is-now' : s.j !== null && index > s.j ? 'is-dim' : ''
                }
              />
            ))}
          </Cells>
          <Hopper at={!s.done && s.j !== null && s.j >= 0 ? s.j : null} label="j" tone="good" />
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MergeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const aiVal = s.i !== null && s.i >= 0 && s.i < s.a.length ? s.a[s.i]! : '—';
  const bjVal = s.j !== null && s.j >= 0 && s.j < s.b.length ? s.b[s.j]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="i (a tail)" v={s.i ?? '—'} />
      <VizStatRow k="a[i]" v={aiVal} />
      <VizStatRow k="j (b tail)" v={s.j ?? '—'} />
      <VizStatRow k="b[j]" v={bjVal} />
      <VizStatRow k="k (write)" v={s.k ?? '—'} />
      <VizStatRow k="source" v={s.chose ?? '—'} />
      <VizStatRow k="result" v={s.done ? `[${s.a.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-merge-two-sorted-arrays';
export const title = 'Merge two sorted arrays';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-merge-two-sorted-arrays');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'm1',
      label: '[1,2,3,_,_,_] + [2,5,6]',
      value: { a: [1, 2, 3, 0, 0, 0], m: 3, b: [2, 5, 6], n: 3 },
    },
    {
      id: 'm2',
      label: '[4,5,6,_,_] + [1,2]',
      value: { a: [4, 5, 6, 0, 0], m: 3, b: [1, 2], n: 2 },
    },
  ] satisfies SampleInput<MergeInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MergeState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const sorted = s.a.every((v, idx) => idx === 0 || s.a[idx - 1]! <= v);
    return { ok: sorted, label: `[${s.a.join(', ')}]` };
  },
};
