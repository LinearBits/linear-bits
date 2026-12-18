import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { verdictAlwaysOk } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces, goSolution } from './practice';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

export interface WindowInput {
  values: number[];
  k: number;
}

export interface WindowState {
  values: number[];
  k: number;
  left: number;
  right: number;
  sum: number;
  best: number;
  bestStart: number;
  done: boolean;
}

function record({ values, k }: WindowInput): Frame<WindowState>[] {
  const frames: Frame<WindowState>[] = [];
  const n = values.length;

  let left = 0;
  let right = k - 1;
  let sum = 0;
  let best = 0;
  let bestStart = 0;
  let done = false;

  const emit = (type: string, note: string, caption: string, tone?: 'good' | 'bad') =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: { values, k, left, right, sum, best, bestStart, done },
    });

  if (n === 0 || k <= 0 || k > n) {
    emit(
      'INIT',
      `k=${k}`,
      `Guard: k = ${k} does not fit in ${n} value${n === 1 ? '' : 's'}, so no window of width ${k} exists.`,
    );
    done = true;
    left = 0;
    right = -1;
    emit('DONE', 'best 0', `No window of width ${k} exists, so return 0.`, 'bad');
    return frames;
  }

  emit(
    'INIT',
    `k=${k}`,
    `Fixed window of width ${k}: sum the first ${k} elements, then slide one step at a time, adding the entering value and dropping the leaving one.`,
  );

  for (let i = 0; i < k; i++) sum += values[i]!;
  best = sum;
  bestStart = 0;
  emit(
    'BUILD',
    `sum ${sum}`,
    `Initial window [0,${right}] has sum ${sum}. That's our first candidate for the best.`,
  );

  const signed = (v: number) => (v < 0 ? `(${v})` : `${v}`);
  for (right = k; right < n; right++) {
    left = right - k + 1;
    const entering = values[right]!;
    const leaving = values[left - 1]!;
    const previous = sum;
    sum += entering - leaving;
    const step = `Slide to [${left},${right}]: ${previous} + ${signed(entering)} (values[${right}]) − ${signed(leaving)} (values[${left - 1}]) = ${sum}.`;
    if (sum > best) {
      best = sum;
      bestStart = left;
      emit('BEST', `best ${best}`, `${step} New best!`);
    } else {
      emit('SLIDE', `sum ${sum}`, `${step} Best stays ${best}.`);
    }
  }

  done = true;
  left = bestStart;
  right = bestStart + k - 1;
  emit(
    'DONE',
    `best ${best}`,
    `Done. The maximum sum is ${best}, from window [${bestStart},${right}].`,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<WindowState>) {
  const s = frame.state;
  const hasValidWindow = s.values.length > 0 && s.k > 0 && s.k <= s.values.length && s.right >= 0;
  const bestEnd = s.bestStart + s.k - 1;
  const pointers: ArrayPointer[] = hasValidWindow
    ? [
        { i: s.left, label: 'L', tone: 'accent', place: 'below' },
        { i: s.right, label: 'R', tone: 'bad', place: 'below' },
      ]
    : [];
  const tone = (i: number) => {
    if (s.done && hasValidWindow && i >= s.bestStart && i <= bestEnd) return 'match';
    return '';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="window">
            <RailStat k="sum" v={s.sum} tone="accent" />
            <RailStat k="best" v={s.best} tone={s.done ? 'good' : undefined} />
          </RailGroup>
          {s.done && <RailResult label="answer" value={s.best} tone="good" />}
        </>
      }
    >
      <ArrayRow
        values={s.values}
        {...(hasValidWindow ? { windowRange: [s.left, s.right] as [number, number] } : {})}
        cellTone={tone}
        pointers={pointers}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<WindowState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="window" v={`[${s.left}, ${s.right}]`} />
      <VizStatRow k="sum" v={s.sum} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="best start" v={s.bestStart} />
    </VizInspector>
  );
}

const inputs = [
  { id: 'a', label: '[2,1,5,1,3,2,7,1] · k=3', value: { values: [2, 1, 5, 1, 3, 2, 7, 1], k: 3 } },
  {
    id: 'b',
    label: '[1,4,2,10,2,3,1,0,20] · k=4',
    value: { values: [1, 4, 2, 10, 2, 3, 1, 0, 20], k: 4 },
  },
  { id: 'c', label: '[5,2,1,1,1,1,1,8] · k=2', value: { values: [5, 2, 1, 1, 1, 1, 1, 8], k: 2 } },
  {
    id: 'neg',
    label: '[-4,-2,-7,-1,-3] · k=2',
    value: { values: [-4, -2, -7, -1, -3], k: 2 },
    hint: 'Expected −4: every window sum is negative (−6, −9, −8, −4), so seeding best with 0 would wrongly return 0.',
  },
];
const verdict = verdictAlwaysOk('max');
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro, goodLabel: 'window steps' },
    simulateQuestion: 'How does the window shift next?',
  },
});

export const maxSubarraySumKPlugin = definePlugin<WindowInput, WindowState>({
  meta: {
    id: 'max-subarray-sum-k',
    title: 'Maximum Subarray Sum of Size K',
    difficulty: 'Medium',
    tags: ['array', 'sliding-window'],
    summary:
      'Seed the sum of the first k elements, then slide the window one step at a time, adding the entering value and dropping the leaving one, to track the best window in O(n).',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1];
    if (
      !last ||
      last.state.values.length === 0 ||
      last.state.k <= 0 ||
      last.state.k > last.state.values.length
    ) {
      return { ok: false, label: 'k > n' };
    }
    return { ok: true, label: `best ${last.state.best}` };
  },
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [
    { key: 'values', label: 'Array', type: 'numberArray', min: -9, max: 99 },
    { key: 'k', label: 'Window size (k)', type: 'number', min: 1, max: 12 },
  ],
});
