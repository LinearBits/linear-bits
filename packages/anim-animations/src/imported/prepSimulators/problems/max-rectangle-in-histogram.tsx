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

interface HistogramInput {
  heights: number[];
}

interface HistogramState {
  heights: number[];
  i: number | null; // current bar (or sentinel = heights.length)
  h: number | null; // current bar height (0 at the sentinel)
  stack: number[]; // monotonic-increasing stack of indices
  top: number | null; // index just popped (the bar whose rectangle we settle)
  width: number | null; // width of the settled rectangle
  area: number | null; // area of the settled rectangle
  best: number; // best area seen so far
  bestIdx: number | null; // bar that produced the current best
  bestSpan: [number, number] | null; // index range of the best rectangle
  done: boolean;
}

function record({ heights }: HistogramInput): Frame<HistogramState>[] {
  const stack: number[] = [];
  let best = 0;
  let bestIdx: number | null = null;
  let bestSpan: [number, number] | null = null;

  const { emit, frames } = createPrepRecorder<HistogramState>(() => ({
    heights,
    i: null,
    h: null,
    stack: stack.slice(),
    top: null,
    width: null,
    area: null,
    best,
    bestIdx,
    bestSpan,
    done: false,
  }));

  emit(
    'INIT',
    `n=${heights.length}`,
    `Max Rectangle in Histogram: keep a stack of bar indices whose heights never decrease. When a shorter bar arrives, each taller bar on top settles the widest rectangle it can make.`,
    {},
  );

  for (let i = 0; i <= heights.length; i++) {
    const h = i < heights.length ? heights[i]! : 0;
    if (i < heights.length) {
      const topIdx = stack.length > 0 ? stack[stack.length - 1]! : null;
      emit(
        'VISIT',
        `i=${i}, h=${h}`,
        topIdx === null
          ? `Look at bar ${i} with height ${h}. The stack is empty, so there is nothing to pop.`
          : h < heights[topIdx]!
            ? `Look at bar ${i} with height ${h}. It is shorter than the stack top, bar ${topIdx} (height ${heights[topIdx]!}), so that taller bar cannot extend right any more — pop it and settle its rectangle.`
            : `Look at bar ${i} with height ${h}. It is not shorter than the stack top, bar ${topIdx} (height ${heights[topIdx]!}), so nothing pops.`,
        { i, h },
      );
    } else {
      emit(
        'FLUSH',
        `sentinel h=0`,
        `Past the last bar we use a sentinel height of 0. Being shorter than everything, it forces every remaining bar on the stack to settle its rectangle.`,
        { i, h },
      );
    }

    let pops = 0;
    while (stack.length > 0 && h! < heights[stack[stack.length - 1]!]!) {
      const top = stack[stack.length - 1]!;
      pops++;
      stack.pop();
      let width = i;
      if (stack.length > 0) {
        width = i - stack[stack.length - 1]! - 1;
      }
      const area = heights[top!]! * width;
      const leftBound = stack.length > 0 ? stack[stack.length - 1]! : -1;
      emit(
        'POP',
        `area=${heights[top!]!}×${width}=${area}`,
        `${pops > 1 ? `${h} is still shorter than bar ${top}, so pop` : 'Pop'} bar ${top} (height ${heights[top!]!}). It spans from ${leftBound >= 0 ? `just right of index ${leftBound}` : 'the left edge'} up to ${i - 1}, a width of ${width}. Its rectangle area is ${heights[top!]!} × ${width} = ${area}.${leftBound >= 0 && heights[leftBound] === heights[top!] ? ` Bar ${leftBound} has the same height, so its own pop measures the wider span.` : ''}`,
        { i, h, top, width, area },
      );
      if (area > best) {
        const prevBest = best;
        best = area;
        bestIdx = top;
        bestSpan = [leftBound + 1, i - 1];
        emit(
          'BEST',
          `best=${best}`,
          `That ${area} beats the previous best (${prevBest}), so best = ${area}: bar ${top}'s height ${heights[top!]!} across width ${width}.`,
          { i, h, top, width, area },
          'good',
        );
      }
    }

    stack.push(i);
    if (i < heights.length) {
      emit(
        'PUSH',
        `push ${i}`,
        stack.length === 1
          ? `The stack is empty, so push bar ${i} (height ${h}).`
          : `Bar ${i} (height ${h}) is at least as tall as the stack top now, so push its index. The stack heights never decrease.`,
        { i, h },
      );
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    `Every bar has settled. The largest rectangle has area ${best}.`,
    { i: heights.length, h: 0, best, bestIdx, bestSpan, done: true },
    'good',
  );
  return frames;
}

const HIST_STEPS = [
  { id: 'visit', label: 'Visit' },
  { id: 'pop', label: 'Pop' },
  { id: 'best', label: 'Area' },
] as const;

function View({ frame }: PluginViewProps<HistogramState>) {
  const s = frame.state;
  const max = Math.max(1, ...s.heights);
  const step = s.done ? 2 : s.top !== null ? 1 : 0;
  const span = s.done ? s.bestSpan : s.top !== null && s.width ? [s.i! - s.width, s.i! - 1] : null;
  const shownStack = s.stack.filter((index) => index < s.heights.length);
  const story = s.done
    ? `area ${s.best}`
    : s.area !== null && s.top !== null
      ? `${s.heights[s.top]} × ${s.width} = ${s.area}`
      : s.i === s.heights.length
        ? 'flush the stack'
        : s.i !== null
          ? `bar ${s.i} · h ${s.h}`
          : 'rising stack';
  return (
    <ArrayCanvas
      steps={HIST_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'stack', v: shownStack.length ? shownStack.join(' ') : '—' },
        { k: 'rect', v: s.area == null ? '—' : String(s.area) },
        { k: 'best', v: String(s.best), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.heights.length}>
        <div className="ac-bars" style={{ ['--n' as string]: s.heights.length }}>
          {s.heights.map((height, index) => {
            const inSpan = span && index >= span[0]! && index <= span[1]!;
            const tone =
              s.done && index === s.bestIdx
                ? 'is-good'
                : index === s.top
                  ? 'is-bad'
                  : index === s.i
                    ? 'is-now'
                    : inSpan
                      ? 'is-window'
                      : s.stack.includes(index)
                        ? 'is-good'
                        : '';
            return (
              <div key={index} className={`ac-col ${tone}`}>
                <div className="shaft">
                  <b style={{ height: `${(height / max) * 100}%` }} />
                </div>
                <small>{height}</small>
              </div>
            );
          })}
        </div>
        <Hopper at={s.i !== null && s.i < s.heights.length ? s.i : null} label="i" />
        <Hopper at={s.top} label="pop" tone="bad" side="left" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<HistogramState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="h (current)" v={s.h ?? '—'} />
      <VizStatRow k="stack" v={`[${s.stack.join(', ')}]`} />
      <VizStatRow k="popped bar" v={s.top ?? '—'} />
      <VizStatRow k="width" v={s.width ?? '—'} />
      <VizStatRow k="rect area" v={s.area ?? '—'} />
      <VizStatRow k="best" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-rectangle-in-histogram';
export const title = 'Max rectangle in histogram';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-arrays-max-rectangle-in-histogram',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mh1', label: '[2,1,5,6,2,3]', value: { heights: [2, 1, 5, 6, 2, 3] } },
    { id: 'mh2', label: '[2,4]', value: { heights: [2, 4] } },
    {
      id: 'mh3',
      label: '[3,1,3,2,2]',
      value: { heights: [3, 1, 3, 2, 2] },
      hint: 'Answer 6 from [3,2,2] at height 2: that rectangle reaches left over the taller 3, so widths must stop at the previous smaller bar, not at the popped index.',
    },
  ] satisfies SampleInput<HistogramInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as HistogramState | undefined;
    const best = s?.best ?? 0;
    return { ok: true, label: `max area ${best}` };
  },
};
