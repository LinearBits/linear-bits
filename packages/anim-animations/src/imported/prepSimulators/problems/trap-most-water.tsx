import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from './array-canvas';

interface TrapInput {
  height: number[];
}

interface TrapState {
  height: number[];
  l: number; // left pointer
  r: number; // right pointer
  w: number | null; // current width r - l
  h: number | null; // current min(height[l]!, height[r]!)
  area: number | null; // current candidate area w * h
  best: number; // best area so far
  bestPair: [number, number] | null; // [l, r] that produced best
  improved: boolean; // did this candidate beat best
  moved: 'l' | 'r' | null; // which pointer we advanced this step
  done: boolean;
}

function record({ height }: TrapInput): Frame<TrapState>[] {
  let best = 0;
  let bestPair: [number, number] | null = null;
  let l = 0;
  let r = height.length - 1;

  const { emit, frames } = createPrepRecorder<TrapState>(() => ({
    height,
    l: 0,
    r: height.length - 1,
    w: null,
    h: null,
    area: null,
    best,
    bestPair: bestPair ? [bestPair[0]!, bestPair[1]!] : null,
    improved: false,
    moved: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${height.length}`,
    `Container With Most Water: treat each value as a vertical line. The water a pair (l, r) holds is width (r − l) times the shorter line min(height[l], height[r]). Start with the widest pair and walk the two pointers inward.`,
    { l, r },
  );

  while (l < r) {
    const w = r - l;
    const h = Math.min(height[l]!, height[r]!);
    const area = w * h;
    const prevBest = best;
    const improved = area > best;
    if (improved) {
      best = area;
      bestPair = [l, r];
    }
    emit(
      'MEASURE',
      `area=${area}`,
      `Lines at l=${l} (${height[l]!}) and r=${r} (${height[r]!}): width = ${r} − ${l} = ${w}, height is the shorter line min(${height[l]!}, ${height[r]!}) = ${h}, so area = ${w} × ${h} = ${area}.${improved ? ` That beats the previous best (${prevBest}) — new best = ${area}.` : ` Best stays ${best}.`}`,
      {
        l,
        r,
        w,
        h,
        area,
        best,
        bestPair: bestPair ? [bestPair[0]!, bestPair[1]!] : null,
        improved,
      },
      improved ? 'good' : undefined,
    );

    if (height[l]! < height[r]!) {
      emit(
        'MOVE',
        `l→${l + 1}`,
        `The left line (${height[l]!}) is shorter than the right (${height[r]!}). The shorter line caps the area, so moving it is the only way to possibly gain — advance l to ${l + 1}.`,
        { l, r, w, h, area, moved: 'l' },
      );
      l++;
    } else {
      emit(
        'MOVE',
        `r→${r - 1}`,
        height[r]! < height[l]!
          ? `The right line (${height[r]!}) is shorter than the left (${height[l]!}), so it caps the area. Move the shorter (right) pointer inward — advance r to ${r - 1}.`
          : `Both lines are ${height[r]!}, a tie: any narrower pair keeping either one holds less water, so moving either pointer is safe. The code moves r — advance r to ${r - 1}.`,
        { l, r, w, h, area, moved: 'r' },
      );
      r--;
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    `The pointers met. Each skipped pair kept a wall that was already the shorter side of a wider measured pair, so it could only hold less water. The most water any container holds is ${best}${bestPair ? `, from lines at indices ${bestPair[0]!} and ${bestPair[1]!}` : ''}.`,
    { l, r, best, bestPair: bestPair ? [bestPair[0]!, bestPair[1]!] : null, done: true },
    'good',
  );

  return frames;
}

const MOST_STEPS = [
  { id: 'wide', label: 'Wide' },
  { id: 'short', label: 'Shorter' },
  { id: 'best', label: 'Most' },
] as const;

function View({ frame }: PluginViewProps<TrapState>) {
  const s = frame.state;
  const n = s.height.length;
  const max = Math.max(1, ...s.height);
  const step = s.done ? 2 : s.moved ? 1 : 0;
  const pair =
    s.done && s.bestPair ? s.bestPair : s.l < s.r ? ([s.l, s.r] as [number, number]) : null;
  const bandH = pair ? Math.min(s.height[pair[0]!] ?? 0, s.height[pair[1]!] ?? 0) : 0;
  const story = s.done
    ? `most ${s.best}`
    : s.area !== null
      ? `${s.w} × ${s.h} = ${s.area}`
      : 'widest pair';
  return (
    <ArrayCanvas
      steps={MOST_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'width', v: s.w == null ? '—' : String(s.w) },
        { k: 'height', v: s.h == null ? '—' : String(s.h) },
        { k: 'best', v: String(s.best), ...(s.done || s.improved ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={n}>
        <div className="ac-bars" style={{ ['--n' as string]: n, ['--max' as string]: max }}>
          {pair && bandH > 0 ? (
            <div
              className="ac-band"
              style={{
                ['--l' as string]: pair[0],
                ['--r' as string]: pair[1],
                ['--h' as string]: bandH,
                ['--max' as string]: max,
                ['--n' as string]: n,
              }}
            />
          ) : null}
          {s.height.map((height, index) => {
            const edge = pair && (index === pair[0] || index === pair[1]);
            const inside = pair && index > pair[0]! && index < pair[1]!;
            const best = s.bestPair && (index === s.bestPair[0] || index === s.bestPair[1]);
            const leaving = s.moved !== null && index === (s.moved === 'l' ? s.l : s.r);
            const tone =
              best && s.done
                ? 'is-good'
                : leaving
                  ? 'is-bad'
                  : edge
                    ? 'is-now'
                    : inside
                      ? 'is-window'
                      : 'is-dim';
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
        <Hopper at={s.done ? (s.bestPair?.[0] ?? null) : s.l} label="l" side="left" />
        <Hopper at={s.done ? (s.bestPair?.[1] ?? null) : s.r} label="r" tone="good" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TrapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const inBounds = (i: number) => i >= 0 && i < s.height.length;
  return (
    <VizInspector>
      <VizStatRow k="l" v={s.done ? '—' : s.l} />
      <VizStatRow k="r" v={s.done ? '—' : s.r} />
      <VizStatRow k="height[l]" v={!s.done && inBounds(s.l) ? s.height[s.l]! : '—'} />
      <VizStatRow k="height[r]" v={!s.done && inBounds(s.r) ? s.height[s.r]! : '—'} />
      <VizStatRow k="width (r−l)" v={s.w ?? '—'} />
      <VizStatRow k="height (min)" v={s.h ?? '—'} />
      <VizStatRow k="area (w×h)" v={s.area ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="best pair" v={s.bestPair ? `[${s.bestPair.join(', ')}]` : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-trap-most-water';
export const title = 'Trap most water';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-trap-most-water');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'tmw1', label: '[1,8,6,2,5,4,8,3]', value: { height: [1, 8, 6, 2, 5, 4, 8, 3] } },
    { id: 'tmw2', label: '[1,2,4,3]', value: { height: [1, 2, 4, 3] } },
  ] satisfies SampleInput<TrapInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TrapState | undefined;
    return s ? { ok: true, label: `best ${s.best}` } : { ok: false, label: 'no data' };
  },
};
