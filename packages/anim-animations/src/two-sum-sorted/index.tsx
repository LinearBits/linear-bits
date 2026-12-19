import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces } from './practice';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Track,
} from '../imported/prepSimulators/problems/array-canvas';
import { VizStatRow, VizEmpty, VizInspector } from '@linear-anim/runtime';

export interface TwoSumInput {
  values: number[];
  target: number;
}

export interface TwoSumState {
  values: number[];
  target: number;
  left: number;
  right: number;
  sum: number | null;
  found: [number, number] | null;
  done: boolean;
}

function record({ values, target }: TwoSumInput): Frame<TwoSumState>[] {
  const frames: Frame<TwoSumState>[] = [];
  let left = 0;
  let right = values.length - 1;
  let found: [number, number] | null = null;

  const emit = (
    type: string,
    note: string,
    caption: string,
    sum: number | null,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: { values, target, left, right, sum, found, done: tone != null },
    });

  emit(
    'INIT',
    `t=${target}`,
    `Array is sorted, so put one pointer at each end. Their sum tells us which way to move: too big → pull right in, too small → push left in.`,
    null,
  );

  while (left < right) {
    const leftVal = values[left]!;
    const rightVal = values[right]!;
    const sum = leftVal + rightVal;
    if (sum === target) {
      found = [left, right];
      emit(
        'FOUND',
        `[${left + 1}, ${right + 1}]`,
        `${leftVal} + ${rightVal} = ${target} at indices ${left} and ${right}, so return the 1-based positions [${left + 1}, ${right + 1}].`,
        sum,
        'good',
      );
      return frames;
    }
    if (sum < target) {
      emit(
        'LOW',
        `sum ${sum} < ${target}`,
        `${leftVal} + ${rightVal} = ${sum}, below ${target}. The smallest value can't help — move left rightward to a bigger number.`,
        sum,
      );
      left++;
    } else {
      emit(
        'HIGH',
        `sum ${sum} > ${target}`,
        `${leftVal} + ${rightVal} = ${sum}, above ${target}. The largest value is too big — move right leftward to a smaller number.`,
        sum,
      );
      right--;
    }
  }

  emit(
    'MISS',
    'no pair',
    `The pointers met without hitting ${target}, so no two numbers sum to it — return null.`,
    null,
    'bad',
  );
  return frames;
}

const SORTED_STEPS = [
  { id: 'ends', label: 'Ends' },
  { id: 'move', label: 'Move' },
  { id: 'pair', label: 'Pair' },
] as const;

function View({ frame }: PluginViewProps<TwoSumState>) {
  const s = frame.state;
  const step = s.found || s.done ? 2 : s.sum === null ? 0 : 1;
  const story = s.found
    ? `${s.values[s.found[0]]} + ${s.values[s.found[1]]} = ${s.target}`
    : s.done
      ? 'no pair'
      : s.sum === null
        ? `target ${s.target}`
        : `${s.values[s.left]} + ${s.values[s.right]} = ${s.sum}`;
  return (
    <ArrayCanvas
      steps={SORTED_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'target', v: String(s.target) },
        { k: 'sum', v: s.sum == null ? '—' : String(s.sum) },
        {
          k: 'answer',
          v: s.found ? `[${s.found[0] + 1}, ${s.found[1] + 1}]` : s.done ? 'null' : '…',
          ...(s.found ? { tone: 'yes' as const } : s.done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <Track n={s.values.length}>
        <Cells n={s.values.length}>
          {s.values.map((value, index) => {
            const pair = s.found && (index === s.found[0] || index === s.found[1]);
            const outside = index < s.left || index > s.right;
            const edge = index === s.left || index === s.right;
            const tone = pair ? 'is-good' : edge && !s.done ? 'is-now' : outside ? 'is-dim' : '';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={s.left} label="l" side="left" />
        <Hopper
          at={s.right}
          label="r"
          tone={s.sum !== null && s.sum > s.target ? 'bad' : 'good'}
          side="right"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TwoSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="left" v={`${s.left} (=${s.values[s.left]})`} />
      <VizStatRow k="right" v={`${s.right} (=${s.values[s.right]})`} />
      <VizStatRow k="sum" v={s.sum ?? '—'} />
      <VizStatRow
        k="result"
        v={s.found ? `[${s.found[0] + 1}, ${s.found[1] + 1}]` : s.done ? 'null' : '…'}
      />
    </VizInspector>
  );
}

const goSolution = codePieces.map(({ code }) => code).join('\n') + '\n';

const inputs = [
  { id: 'hit', label: '[2,7,11,15] · t=9', value: { values: [2, 7, 11, 15], target: 9 } },
  { id: 'mid', label: '[1,3,4,5,7,11] · t=9', value: { values: [1, 3, 4, 5, 7, 11], target: 9 } },
  { id: 'miss', label: '[1,2,3,4] · t=99', value: { values: [1, 2, 3, 4], target: 99 } },
  {
    id: 'twins',
    label: '[1,3,3,7] · t=6',
    value: { values: [1, 3, 3, 7], target: 6 },
    hint: 'The two 3s sit at different positions, so equal values may pair.',
  },
  {
    id: 'self',
    label: '[2,3,5,9] · t=4',
    value: { values: [2, 3, 5, 9], target: 4 },
    hint: 'Only 2 + 2 makes 4, and one position cannot pair with itself.',
  },
];
const verdict = (frames: Frame<TwoSumState>[]) => {
  const found = frames[frames.length - 1]?.state.found;
  return { ok: true, label: found ? `[${found[0] + 1}, ${found[1] + 1}]` : 'null' };
};
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro, goodLabel: 'two-pointer moves' },
    simulateQuestion: 'Which pointer moves next?',
  },
});

export const twoSumSortedPlugin = definePlugin<TwoSumInput, TwoSumState>({
  meta: {
    id: 'two-sum-sorted',
    title: 'Two Sum II - Input Array Is Sorted',
    difficulty: 'Medium',
    tags: ['array', 'two-pointers'],
    summary:
      'Two pointers from both ends of a sorted array; the running sum decides which pointer to move inward.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    selfFitCanvas: true,
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [
    { key: 'values', label: 'Sorted array', type: 'numberArray', min: 0, max: 99 },
    { key: 'target', label: 'Target', type: 'number', min: 0, max: 99 },
  ],
});
