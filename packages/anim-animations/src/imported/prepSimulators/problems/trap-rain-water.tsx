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
import { ArrayCanvas, Hopper, Track } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface TrapInput {
  height: number[];
}

interface TrapState {
  height: number[];
  l: number | null; // left pointer
  r: number | null; // right pointer
  leftMax: number; // tallest wall seen from the left, up to l
  rightMax: number; // tallest wall seen from the right, up to r
  moved: 'l' | 'r' | null; // which pointer just advanced
  added: number | null; // water trapped at the cell we just landed on (0 = none)
  ans: number; // running total of trapped water
  water: number[]; // water settled over each cell so far
  done: boolean;
}

function record({ height }: TrapInput): Frame<TrapState>[] {
  const water = height.map(() => 0);
  const { emit, frames } = createPrepRecorder<TrapState>(() => ({
    height,
    l: null,
    r: null,
    leftMax: 0,
    rightMax: 0,
    moved: null,
    added: null,
    ans: 0,
    water: water.slice(),
    done: false,
  }));

  if (height.length === 0) {
    emit(
      'DONE',
      '0',
      'The elevation map is empty, so no water can be trapped. Answer = 0.',
      { done: true },
      'good',
    );
    return frames;
  }

  let l = 0;
  let r = height.length - 1;
  let leftMax = height[l]!;
  let rightMax = height[r]!;
  let ans = 0;

  emit(
    'INIT',
    `l=${l} r=${r}`,
    `Two pointers start at the ends: l = 0, r = ${r}, with leftMax = ${leftMax} and rightMax = ${rightMax}. Each step moves the side whose max is lower, because that max caps the water its next cell can hold.`,
    { l, r, leftMax, rightMax },
  );

  while (l < r) {
    if (leftMax! < rightMax!) {
      l++;
      if (height[l]! > leftMax!) {
        const prev = leftMax;
        leftMax = height[l]!;
        emit(
          'WALL-L',
          `leftMax→${leftMax}`,
          `leftMax (${prev}) < rightMax (${rightMax}), so advance the left pointer to ${l}. height[${l}] = ${height[l]!} is a new tallest-left wall, so it traps no water itself — raise leftMax to ${leftMax}.`,
          { l, r, leftMax, rightMax, moved: 'l', added: 0, ans },
        );
      } else {
        const add = leftMax! - height[l]!;
        ans += add;
        water[l] = add;
        emit(
          'FILL-L',
          `+${add} (=${ans})`,
          `leftMax (${leftMax}) < rightMax (${rightMax}), so advance the left pointer to ${l}. height[${l}] = ${height[l]!} ${add > 0 ? 'sits below' : 'is level with'} leftMax, so it traps leftMax − height[${l}] = ${leftMax} − ${height[l]!} = ${add} unit${add === 1 ? '' : 's'}. Total = ${ans}.`,
          { l, r, leftMax, rightMax, moved: 'l', added: add, ans },
          add > 0 ? 'good' : undefined,
        );
      }
    } else {
      r--;
      if (height[r]! > rightMax!) {
        const prev = rightMax;
        rightMax = height[r]!;
        emit(
          'WALL-R',
          `rightMax→${rightMax}`,
          `leftMax (${leftMax}) ≥ rightMax (${prev}), so advance the right pointer to ${r}. height[${r}] = ${height[r]!} is a new tallest-right wall, so it traps no water itself — raise rightMax to ${rightMax}.`,
          { l, r, leftMax, rightMax, moved: 'r', added: 0, ans },
        );
      } else {
        const add = rightMax! - height[r]!;
        ans += add;
        water[r] = add;
        emit(
          'FILL-R',
          `+${add} (=${ans})`,
          `leftMax (${leftMax}) ≥ rightMax (${rightMax}), so advance the right pointer to ${r}. height[${r}] = ${height[r]!} ${add > 0 ? 'sits below' : 'is level with'} rightMax, so it traps rightMax − height[${r}] = ${rightMax} − ${height[r]!} = ${add} unit${add === 1 ? '' : 's'}. Total = ${ans}.`,
          { l, r, leftMax, rightMax, moved: 'r', added: add, ans },
          add > 0 ? 'good' : undefined,
        );
      }
    }
  }

  emit(
    'DONE',
    `${ans}`,
    `The pointers have met (l = r = ${l}), so every cell has been accounted for. Total trapped water = ${ans}.`,
    { l, r, leftMax, rightMax, ans, done: true },
    'good',
  );
  return frames;
}

const RAIN_STEPS = [
  { id: 'ends', label: 'Ends' },
  { id: 'fill', label: 'Fill' },
  { id: 'total', label: 'Water' },
] as const;

function View({ frame }: PluginViewProps<TrapState>) {
  const s = frame.state;
  const max = Math.max(1, ...s.height, s.leftMax, s.rightMax);
  const step = s.done ? 2 : s.added && s.added > 0 ? 1 : 0;
  const story = s.done
    ? `${s.ans} trapped`
    : s.added && s.added > 0
      ? `+${s.added} water`
      : s.l === null
        ? 'both ends'
        : `left ${s.leftMax} · right ${s.rightMax}`;
  return (
    <ArrayCanvas
      steps={RAIN_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'left', v: String(s.leftMax) },
        { k: 'right', v: String(s.rightMax) },
        { k: 'water', v: String(s.ans), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={Math.max(s.height.length, 1)}>
        <div className="ac-bars" style={{ ['--n' as string]: Math.max(s.height.length, 1) }}>
          {s.height.map((height, index) => {
            const water = s.water[index] ?? 0;
            const tone =
              !s.done && (index === s.l || index === s.r) ? 'is-now' : water > 0 ? 'is-window' : '';
            return (
              <div key={index} className={`ac-col ${tone}`}>
                <div className="shaft">
                  {water > 0 ? <em style={{ height: `${(water / max) * 100}%` }} /> : null}
                  <b style={{ height: `${(height / max) * 100}%` }} />
                </div>
                <small>{height}</small>
              </div>
            );
          })}
        </div>
        <Hopper at={s.l} label="l" side="left" />
        <Hopper at={s.r} label="r" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TrapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const hl = s.l !== null ? s.height[s.l]! : null;
  const hr = s.r !== null ? s.height[s.r]! : null;
  return (
    <VizInspector>
      <VizStatRow k="l" v={s.l ?? '—'} />
      <VizStatRow k="r" v={s.r ?? '—'} />
      <VizStatRow k="height[l]" v={hl ?? '—'} />
      <VizStatRow k="height[r]" v={hr ?? '—'} />
      <VizStatRow k="leftMax" v={s.leftMax} />
      <VizStatRow k="rightMax" v={s.rightMax} />
      <VizStatRow k="trapped (this step)" v={s.added ?? '—'} />
      <VizStatRow k="ans (total)" v={s.ans} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-trap-rain-water';
export const title = 'Trap rain water';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-trap-rain-water');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'trw1', label: '[4,2,0,3,2,5]', value: { height: [4, 2, 0, 3, 2, 5] } },
    { id: 'trw2', label: '[3,0,2,0,4]', value: { height: [3, 0, 2, 0, 4] } },
    {
      id: 'trw3',
      label: '[0,1,0,2,1,0,1,3,2,1,2,1]',
      value: { height: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] },
      hint: 'Expected 6: 1 unit at index 2, 1 + 2 + 1 at indices 4–6 and 1 at index 9. Unlike the first two cases the right pointer moves too: with rightMax (2) no higher than leftMax, the right side settles index 9 (+1) and index 8, which is level with rightMax and adds 0.',
    },
  ] satisfies SampleInput<TrapInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TrapState | undefined;
    const v = s?.ans ?? 0;
    return { ok: true, label: `${v} units` };
  },
};
