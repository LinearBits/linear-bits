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

interface SelfExcludeInput {
  nums: number[];
}

type Phase = 'init' | 'prefix' | 'suffix' | 'done';

interface SelfExcludeState {
  nums: number[];
  out: (number | null)[]; // null = not filled yet (only step 0 is seeded first)
  phase: Phase;
  i: number | null; // index currently being written
  ref: number | null; // index read from (i-1 on prefix pass, i on suffix pass)
  suffix: number | null; // running product of elements to the right (suffix pass only)
  done: boolean;
}

function record({ nums }: SelfExcludeInput): Frame<SelfExcludeState>[] {
  const n = nums.length;
  const out = new Array<number | null>(n).fill(null);
  const { emit, frames } = createPrepRecorder<SelfExcludeState>(() => ({
    nums,
    out: out.slice(),
    phase: 'init',
    i: null,
    ref: null,
    suffix: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `out[i] must be the product of every element except nums[i]. Allocate out (${n} slots), then fill it in two passes with no division — prefix left-to-right, suffix right-to-left. O(n) time, O(1) extra.`,
    { phase: 'init' },
  );

  // Prefix pass: out[i]! = product of all elements left of i.
  out[0]! = 1;
  emit(
    'PREFIX',
    'out[0] = 1',
    `Prefix pass begins. There is nothing to the left of index 0, so its prefix product is the identity 1. out[0] = 1.`,
    { phase: 'prefix', i: 0 },
  );

  for (let i = 1; i < n; i++) {
    out[i]! = out[i - 1]! * nums[i - 1]!;
    emit(
      'PREFIX',
      `out[${i}]=${out[i]!}`,
      `Carry the prefix forward: out[${i}] = out[${i - 1}] (=${out[i - 1]!}) × nums[${i - 1}] (=${nums[i - 1]!}) = ${out[i]!}. Now out[${i}] holds the product of everything to the LEFT of index ${i}.`,
      { phase: 'prefix', i, ref: i - 1 },
    );
  }

  // Suffix pass: multiply out[i]! by the running product of elements right of i.
  let suffix = 1;
  emit(
    'SUFFIX',
    'suffix=1',
    `Suffix pass begins from the right. We keep a single running variable suffix = product of everything seen so far to the RIGHT, starting at the identity 1.`,
    { phase: 'suffix', suffix },
  );

  for (let i = n - 1; i >= 0; i--) {
    const before = out[i]!;
    out[i]! = before * suffix;
    emit(
      'SUFFIX',
      `out[${i}]=${out[i]!}`,
      `out[${i}] = prefix(${before}) × suffix(${suffix}) = ${out[i]!}. Multiplying the left product by the right product gives the product of all elements except nums[${i}].`,
      { phase: 'suffix', i, suffix },
    );
    suffix *= nums[i]!;
    emit(
      'SUFFIX',
      `suffix=${suffix}`,
      i > 0
        ? `Fold nums[${i}] (=${nums[i]!}) into the running suffix so the next (more-left) index sees everything to its right: suffix = ${suffix}.`
        : `Fold nums[0] (=${nums[0]!}) into the running suffix (now the product of the whole array, ${suffix}). No index is left, so the pass ends.`,
      { phase: 'suffix', i, suffix },
    );
  }

  emit(
    'DONE',
    'complete',
    `Both passes are finished: out = [${out.join(', ')}]. Each slot is (product left of i) × (product right of i), computed in O(n) time with O(1) extra space besides out.`,
    { phase: 'done', done: true },
    'good',
  );
  return frames;
}

const PRODUCT_PASS = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'out', label: 'Except' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<SelfExcludeState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.out, previousFrame?.state.out);
  const step = s.done ? 2 : s.phase === 'suffix' ? 1 : 0;
  const written = s.i !== null ? s.out[s.i] : null;
  const story = s.done
    ? `[${s.out.map((value) => value ?? '·').join(', ')}]`
    : s.phase === 'suffix' && s.suffix !== null
      ? written !== null
        ? `× suffix ${s.suffix}`
        : `suffix ${s.suffix}`
      : s.i === null
        ? 'left then right'
        : written !== null
          ? `out[${s.i}] = ${written}`
          : 'left of each index';
  return (
    <ArrayCanvas
      steps={PRODUCT_PASS}
      step={step}
      story={story}
      meta={[
        { k: 'pass', v: s.phase },
        { k: 'suffix', v: s.suffix == null ? '—' : String(s.suffix) },
        {
          k: 'out',
          v: s.i !== null && written !== null ? String(written) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="nums">
        <Track n={s.nums.length}>
          <Cells n={s.nums.length}>
            {s.nums.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={index === s.i ? 'is-now' : index === s.ref ? 'is-pick' : ''}
              />
            ))}
          </Cells>
          <Hopper at={s.i} label="i" />
        </Track>
      </Lane>
      <Lane label="out">
        <Track n={s.out.length}>
          <Cells n={s.out.length}>
            {s.out.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value ?? '·'}
                prev={replaced[index]}
                indexOutside
                tone={
                  s.done
                    ? 'is-good'
                    : index === s.i
                      ? 'is-now'
                      : value !== null
                        ? 'is-window'
                        : 'is-dim'
                }
              />
            ))}
          </Cells>
          <Hopper at={s.i} label="out" tone="good" />
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SelfExcludeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const outAt = (i: number | null) =>
    i !== null && i >= 0 && i < s.out.length ? (s.out[i]! === null ? '·' : s.out[i]!) : '—';
  return (
    <VizInspector>
      <VizStatRow k="pass" v={s.phase} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="out[i]" v={outAt(s.i)} />
      <VizStatRow k="suffix" v={s.suffix ?? '—'} />
      <VizStatRow k="filled" v={s.out.filter((v) => v !== null).length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-self-exclude-product';
export const title = 'Self exclude product';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-self-exclude-product');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sep1', label: '[1,2,3,4]', value: { nums: [1, 2, 3, 4] } },
    { id: 'sep2', label: '[2,3,5]', value: { nums: [2, 3, 5] } },
    {
      id: 'sep3',
      label: '[4,2,0,3,6] (one zero)',
      value: { nums: [4, 2, 0, 3, 6] },
      hint: 'Expected [0,0,144,0,0]. Every slot except the zero’s own has the 0 as a factor; that slot gets 4 × 2 from its left times 3 × 6 from its right = 144. Dividing the total product by nums[i] would divide by zero here.',
    },
    {
      id: 'sep4',
      label: '[0,-2,0,3] (two zeros)',
      value: { nums: [0, -2, 0, 3] },
      hint: 'Expected [0,0,0,0]. With two zeros, every slot’s product still contains the other zero — even at the zero positions, so a zero-count shortcut must not write the product of the nonzero values (-6) there.',
    },
  ] satisfies SampleInput<SelfExcludeInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SelfExcludeState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const out = s.out.map((v) => (v === null ? 0 : v));
    return { ok: true, label: `[${out.join(',')}]` };
  },
};
