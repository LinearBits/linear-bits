import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface HistogramInput {
  heights: number[];
}

interface ExpandState {
  heights: number[];
  center: number | null;
  left: number | null;
  right: number | null;
  area: number | null;
  best: number;
  bestSpan: [number, number] | null;
  bestCenter: number | null;
  /** Neighbour comparisons so far: the repeated work this method pays for. */
  checks: number;
  done: boolean;
}

function record({ heights }: HistogramInput): Frame<ExpandState>[] {
  let best = 0;
  let bestSpan: [number, number] | null = null;
  let bestCenter: number | null = null;
  let checks = 0;
  const { emit, frames } = createPrepRecorder<ExpandState>(() => ({
    heights,
    center: null,
    left: null,
    right: null,
    area: null,
    best,
    bestSpan: bestSpan ? [bestSpan[0], bestSpan[1]] : null,
    bestCenter,
    checks,
    done: false,
  }));

  emit(
    'INIT',
    'best=0',
    `Expand around each bar: best = 0. Treat every bar as the rectangle's height and widen left and right while the neighbours are at least that tall.`,
    {},
  );

  for (let center = 0; center < heights.length; center++) {
    const h = heights[center]!;
    let left = center;
    let right = center;
    emit(
      'CENTER',
      `center=${center}`,
      `Bar ${center} (height ${h}) sets the rectangle's height. Start the span at the bar itself: left = right = ${center}.`,
      { center, left, right },
    );
    while (left > 0) {
      checks += 1;
      if (!(heights[left - 1]! >= h)) break;
      left--;
      emit(
        'LEFT',
        `left=${left}`,
        `heights[${left}] = ${heights[left]} ≥ ${h}, so the rectangle can reach bar ${left}: left = ${left}.`,
        { center, left, right },
      );
    }
    const leftStop = left === 0 ? 'the left edge' : `bar ${left - 1} (${heights[left - 1]} < ${h})`;
    while (right + 1 < heights.length) {
      checks += 1;
      if (!(heights[right + 1]! >= h)) break;
      right++;
      emit(
        'RIGHT',
        `right=${right}`,
        `heights[${right}] = ${heights[right]} ≥ ${h}, so the rectangle can reach bar ${right}: right = ${right}.`,
        { center, left, right },
      );
    }
    const rightStop =
      right === heights.length - 1
        ? 'the right edge'
        : `bar ${right + 1} (${heights[right + 1]} < ${h})`;
    const width = right - left + 1;
    const area = h * width;
    const improved = area > best;
    emit(
      'AREA',
      `area=${area}`,
      `Span ${left}..${right}: stopped by ${leftStop} and ${rightStop}. Area = ${h} × ${width} = ${area}.${improved ? ` That beats best ${best}.` : ` Best stays ${best}.`}`,
      { center, left, right, area },
    );
    if (improved) {
      const prev = best;
      best = area;
      bestSpan = [left, right];
      bestCenter = center;
      emit(
        'BEST',
        `best=${best}`,
        `${area} > ${prev}, so best = ${area}: height ${h} across bars ${left}..${right}.`,
        { center, left, right, area },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    `Every bar has been tried as the height, using ${checks} neighbour comparisons. The largest rectangle has area ${best}.`,
    { done: true },
    'good',
  );
  return frames;
}

const EXPAND_STEPS = [
  { id: 'center', label: 'Center' },
  { id: 'expand', label: 'Expand' },
  { id: 'best', label: 'Area' },
] as const;

function View({ frame }: PluginViewProps<ExpandState>) {
  const s = frame.state;
  const n = Math.max(s.heights.length, 1);
  const max = Math.max(1, ...s.heights);
  const step = s.done || s.area !== null ? 2 : s.left !== s.right || s.left !== s.center ? 1 : 0;
  const span: [number, number] | null = s.done
    ? s.bestSpan
    : s.left !== null && s.right !== null
      ? [s.left, s.right]
      : null;
  const rectH = s.done
    ? s.bestCenter !== null
      ? s.heights[s.bestCenter]!
      : 0
    : s.center !== null
      ? s.heights[s.center]!
      : 0;
  const story = s.done
    ? `area ${s.best}`
    : s.area !== null
      ? `${s.heights[s.center!]} × ${s.right! - s.left! + 1} = ${s.area}`
      : s.center !== null
        ? `h ${s.heights[s.center]} · span ${s.left}..${s.right}`
        : 'every bar';
  return (
    <ArrayCanvas
      steps={EXPAND_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'span', v: span ? `${span[0]}..${span[1]}` : '—' },
        { k: 'checks', v: String(s.checks) },
        { k: 'best', v: String(s.best), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={n}>
        <div className="ac-bars" style={{ ['--n' as string]: n, ['--max' as string]: max }}>
          {span && rectH > 0 ? (
            <div
              className="ac-band"
              style={{
                ['--l' as string]: span[0] - 0.5,
                ['--r' as string]: span[1] + 0.5,
                ['--h' as string]: rectH,
                ['--max' as string]: max,
                ['--n' as string]: n,
              }}
            />
          ) : null}
          {s.heights.map((height, index) => {
            const inSpan = span !== null && index >= span[0] && index <= span[1];
            const tone = s.done
              ? inSpan
                ? 'is-good'
                : 'is-dim'
              : index === s.center
                ? 'is-now'
                : inSpan
                  ? 'is-window'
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
        <Hopper at={s.done ? null : s.left} label="l" side="left" />
        <Hopper at={s.done ? null : s.right} label="r" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ExpandState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="center" v={s.center ?? '—'} />
      <VizStatRow k="heights[center]" v={s.center === null ? '—' : s.heights[s.center]!} />
      <VizStatRow k="left" v={s.left ?? '—'} />
      <VizStatRow k="right" v={s.right ?? '—'} />
      <VizStatRow k="area" v={s.area ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="comparisons" v={s.checks} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-rectangle-in-histogram';
export const approachId = 'expand-around-each-bar';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ExpandState | undefined;
    return { ok: true, label: `max area ${s?.best ?? 0}` };
  },
};
