import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type ShelfProbe,
  type Tone,
} from './hash-family-kit';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayPatternInspector, VizEmpty, type TreeNode } from '@linear-anim/runtime';

interface TwoSumInput {
  nums: number[];
  target: number;
}

interface TwoSumState {
  nums: number[];
  target: number;
  i: number | null; // current index
  need: number | null; // target - nums[i]!, the complement we look up
  seen: [number, number][]; // value -> index entries stored so far
  hit: number | null; // index the complement was found at
  result: [number, number] | null;
  done: boolean;
}

function record({ nums, target }: TwoSumInput): Frame<TwoSumState>[] {
  const seen = new Map<number, number>();
  const { emit, frames } = createPrepRecorder<TwoSumState>(() => ({
    nums,
    target,
    i: null,
    need: null,
    seen: [...seen.entries()],
    hit: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Two Sum: find two indices whose values add up to ${target}. Walk the array once, remembering each value in a hash map so we can look back for the complement target − v.`,
    {},
  );

  for (let i = 0; i < nums.length; i++) {
    const v = nums[i]!;
    const need = target - v!;
    emit(
      'SCAN',
      `need ${need}`,
      `At index ${i} the value is ${v}, so we need its complement ${target} − ${v} = ${need}. Is ${need} already in the map?`,
      { i, need },
    );
    if (seen.has(need)) {
      const j = seen.get(need)!;
      emit(
        'FOUND',
        `${j},${i}`,
        `Yes — ${need} was stored at index ${j}. nums[${j}] + nums[${i}] = ${nums[j]!} + ${v} = ${target}. Return [${j}, ${i}].`,
        { i, need, hit: j, result: [j, i], done: true },
        'good',
      );
      return frames;
    }
    seen.set(v!, i);
    emit(
      'STORE',
      `seen[${v}]=${i}`,
      `${need} is not in the map yet, so remember the current value: seen[${v}] = ${i}. Move on.`,
      { i, need },
    );
  }

  emit(
    'DONE',
    'no pair',
    `Scanned the whole array with no complement match — there is no pair that sums to ${target}.`,
    { done: true },
    'bad',
  );
  return frames;
}

const TWO_SUM_STEPS = [
  { id: 'scan', label: 'Read' },
  { id: 'look', label: 'Look up' },
  { id: 'seen', label: 'Remember' },
  { id: 'pair', label: 'Pair' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<TwoSumState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'STORE' ? 2 : move === 'SCAN' ? 1 : 0;
  const inMap = new Set(s.seen.map(([, index]) => index));
  const diff = diffMap(s.seen, previousFrame?.state.seen);
  const v = s.i === null ? null : s.nums[s.i]!;
  const story = s.result
    ? `${s.nums[s.result[0]!]!} + ${s.nums[s.result[1]!]!} = ${s.target}`
    : s.done
      ? 'no pair'
      : move === 'STORE'
        ? `seen[${v}] = ${s.i}`
        : s.i === null
          ? `target ${s.target}`
          : `need ${s.target} − ${v} = ${s.need}`;
  const cells: RowCell[] = s.nums.map((value, index) => {
    const pair = !!s.result && (index === s.result[0] || index === s.result[1]);
    const tone: Tone | '' = pair
      ? 'good'
      : s.done
        ? 'dim'
        : s.i === index
          ? 'now'
          : inMap.has(index)
            ? 'mem'
            : '';
    const sub =
      s.i === index && s.need !== null && !s.result
        ? `need ${s.need}`
        : pair && s.result && index === s.result[1]
          ? `+${s.nums[s.result[0]!]!}`
          : undefined;
    return { value, tone, sub, subTone: pair ? 'good' : 'look' };
  });
  const probe: ShelfProbe | null =
    s.need === null || s.i === null
      ? null
      : s.result
        ? { k: s.need, state: 'hit', note: `at ${s.hit}` }
        : move === 'STORE'
          ? { k: s.need, state: 'miss', note: 'not yet' }
          : { k: s.need, state: 'ask', note: 'in map?' };
  return (
    <ArrayCanvas
      className="hk-board"
      steps={TWO_SUM_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'target', v: String(s.target) },
        { k: 'need', v: s.need == null ? '—' : String(s.need) },
        {
          k: 'pair',
          v: s.result ? `[${s.result[0]}, ${s.result[1]}]` : s.done ? 'none' : '…',
          ...(s.result ? { tone: 'yes' as const } : s.done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[
          { at: s.i, label: 'i' },
          { at: s.hit, label: 'j', tone: 'good', side: 'left' },
        ]}
        links={
          s.result
            ? [{ from: s.result[1]!, to: s.result[0]!, tone: 'good', label: `= ${s.target}` }]
            : []
        }
      />
      <MapShelf
        label="seen"
        kv="value → index"
        probe={probe}
        tiles={s.seen.map(([value, index]) => ({
          id: String(value),
          k: value,
          v: index,
          tone: s.result && s.hit === index ? 'hit' : diff.added.has(value) ? 'new' : undefined,
          ...(diff.was.has(value) ? { was: diff.was.get(value) as number } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TwoSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  // `seen` is a value -> index map: show it as an indented, multi-row tree
  // (one row per entry) instead of squeezing it onto a single flat line.
  const seenRows: TreeNode[] = s.seen.map(([v, idx]) => ({ k: `value ${v}`, v: `index ${idx}` }));
  return (
    <ArrayPatternInspector
      rows={[
        ['target', s.target],
        ['i', s.i ?? '—'],
        ['nums[i]', s.i !== null ? s.nums[s.i]! : '—'],
        ['need (target−v)', s.need ?? '—'],
        ['seen', seenRows.length > 0 ? seenRows : 'empty'],
        ['result', s.result ? `[${s.result.join(', ')}]` : s.done ? 'none' : '…'],
      ]}
    />
  );
}

export const manifestId = 'prep-arrays-two-sum';
export const title = 'Two sum';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-two-sum');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ts1', label: '[11,15,2,8,7] → 9', value: { nums: [11, 15, 2, 8, 7], target: 9 } },
    { id: 'ts2', label: '[3,2,8,7,4] → 6', value: { nums: [3, 2, 8, 7, 4], target: 6 } },
    {
      id: 'ts3',
      label: '[3,5,8,2,3] → 6 (equal values)',
      value: { nums: [3, 5, 8, 2, 3], target: 6 },
      hint: 'Expected [0,4]. The first 3 is looked up before it is stored, so it cannot pair with itself; the second 3 then finds it at index 0. Skipping a value whose complement equals itself would miss this pair.',
    },
  ] satisfies SampleInput<TwoSumInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TwoSumState | undefined;
    return s?.result
      ? { ok: true, label: `[${s.result.join(',')}]` }
      : { ok: false, label: 'no pair' };
  },
};
