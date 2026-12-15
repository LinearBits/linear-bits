import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Lane, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface TrapInput {
  height: number[];
}

type Phase = 'init' | 'left' | 'right' | 'sum' | 'done';

interface MaximaState {
  height: number[];
  phase: Phase;
  index: number | null;
  leftMax: (number | null)[];
  rightMax: (number | null)[];
  /** The bar itself became the new running max at `index`. */
  raised: boolean;
  boundary: number | null;
  added: number | null;
  water: number[];
  total: number;
  done: boolean;
}

function record({ height }: TrapInput): Frame<MaximaState>[] {
  const n = height.length;
  const leftMax: (number | null)[] = height.map(() => null);
  const rightMax: (number | null)[] = height.map(() => null);
  const water = height.map(() => 0);
  let total = 0;
  const { emit, frames } = createPrepRecorder<MaximaState>(() => ({
    height,
    phase: 'init',
    index: null,
    leftMax: leftMax.slice(),
    rightMax: rightMax.slice(),
    raised: false,
    boundary: null,
    added: null,
    water: water.slice(),
    total,
    done: false,
  }));

  if (n === 0) {
    emit(
      'DONE',
      '0',
      'The elevation map is empty, so no water can be trapped. Return 0.',
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `2×${n} cells`,
    `Prefix/suffix maxima: allocate two arrays of ${n}. leftMax[i] will hold the tallest bar at or left of i, rightMax[i] the tallest at or right of i. That is ${2 * n} extra cells.`,
    {},
  );

  leftMax[0] = height[0]!;
  emit(
    'SEED-L',
    `leftMax[0]=${leftMax[0]}`,
    `Nothing lies left of index 0, so its tallest-left wall is the bar itself: leftMax[0] = height[0] = ${height[0]}.`,
    { phase: 'left', index: 0 },
  );

  for (let index = 1; index < n; index++) {
    const prev = leftMax[index - 1]!;
    const raised = height[index]! > prev;
    leftMax[index] = raised ? height[index]! : prev;
    emit(
      'LEFT',
      `leftMax[${index}]=${leftMax[index]}`,
      raised
        ? `height[${index}] = ${height[index]} is taller than leftMax[${index - 1}] = ${prev}, so leftMax[${index}] = ${height[index]}.`
        : `height[${index}] = ${height[index]} is not taller than leftMax[${index - 1}] = ${prev}, so carry it: leftMax[${index}] = ${prev}.`,
      { phase: 'left', index, raised },
    );
  }

  rightMax[n - 1] = height[n - 1]!;
  emit(
    'SEED-R',
    `rightMax[${n - 1}]=${rightMax[n - 1]}`,
    `Nothing lies right of index ${n - 1}, so rightMax[${n - 1}] = height[${n - 1}] = ${height[n - 1]}. Now sweep right to left.`,
    { phase: 'right', index: n - 1 },
  );

  for (let index = n - 2; index >= 0; index--) {
    const prev = rightMax[index + 1]!;
    const raised = height[index]! > prev;
    rightMax[index] = raised ? height[index]! : prev;
    emit(
      'RIGHT',
      `rightMax[${index}]=${rightMax[index]}`,
      raised
        ? `height[${index}] = ${height[index]} is taller than rightMax[${index + 1}] = ${prev}, so rightMax[${index}] = ${height[index]}.`
        : `height[${index}] = ${height[index]} is not taller than rightMax[${index + 1}] = ${prev}, so carry it: rightMax[${index}] = ${prev}.`,
      { phase: 'right', index, raised },
    );
  }

  for (let index = 0; index < n; index++) {
    const value = height[index]!;
    const boundary = Math.min(leftMax[index]!, rightMax[index]!);
    const added = boundary - value;
    total += added;
    water[index] = added;
    emit(
      'SUM',
      `+${added} (=${total})`,
      `Index ${index}: the lower wall is min(leftMax ${leftMax[index]}, rightMax ${rightMax[index]}) = ${boundary}, so water += ${boundary} − ${value} = ${added}. Total = ${total}.`,
      { phase: 'sum', index, boundary, added },
      added > 0 ? 'good' : undefined,
    );
  }

  emit(
    'DONE',
    `${total}`,
    `Every index has been filled up to its lower wall. Total trapped water = ${total}, using three passes and ${2 * n} extra cells.`,
    { phase: 'done', done: true },
    'good',
  );
  return frames;
}

const MAXIMA_STEPS = [
  { id: 'left', label: 'Left max' },
  { id: 'right', label: 'Right max' },
  { id: 'sum', label: 'Water' },
] as const;

function View({ frame }: PluginViewProps<MaximaState>) {
  const s = frame.state;
  const n = Math.max(s.height.length, 1);
  const max = Math.max(1, ...s.height);
  const step = s.phase === 'done' || s.phase === 'sum' ? 2 : s.phase === 'right' ? 1 : 0;
  const story = s.done
    ? `${s.total} trapped`
    : s.phase === 'sum'
      ? `min ${s.boundary} − ${s.height[s.index!]} = ${s.added}`
      : s.phase === 'left'
        ? `leftMax[${s.index}] = ${s.leftMax[s.index!]}`
        : s.phase === 'right'
          ? `rightMax[${s.index}] = ${s.rightMax[s.index!]}`
          : 'two max arrays';
  const filled = (arr: (number | null)[]) => arr.filter((v) => v !== null).length;
  const maxTone = (arr: (number | null)[], index: number, phase: Phase) => {
    if (arr[index] === null) return 'is-dim';
    if (s.phase === 'sum' && index === s.index) {
      const other = phase === 'left' ? s.rightMax[index]! : s.leftMax[index]!;
      return arr[index]! <= other ? 'is-good' : 'is-window';
    }
    if (s.phase === phase && index === s.index) return 'is-now';
    return 'is-window';
  };
  return (
    <ArrayCanvas
      steps={MAXIMA_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pass', v: s.phase === 'init' ? '—' : s.phase },
        { k: 'extra', v: `${filled(s.leftMax) + filled(s.rightMax)}/${2 * s.height.length}` },
        { k: 'water', v: String(s.total), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Lane label="height">
        <Track n={n}>
          <div className="ac-bars" style={{ ['--n' as string]: n }}>
            {s.height.map((height, index) => {
              const water = s.water[index] ?? 0;
              const tone = !s.done && index === s.index ? 'is-now' : water > 0 ? 'is-window' : '';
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
          <Hopper at={s.done ? null : s.index} label="i" />
        </Track>
      </Lane>
      <Lane label="leftMax">
        <Track n={n}>
          <Cells n={n}>
            {s.leftMax.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value ?? '·'}
                indexOutside
                tone={maxTone(s.leftMax, index, 'left')}
              />
            ))}
          </Cells>
        </Track>
      </Lane>
      <Lane label="rightMax">
        <Track n={n}>
          <Cells n={n}>
            {s.rightMax.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value ?? '·'}
                indexOutside
                tone={maxTone(s.rightMax, index, 'right')}
              />
            ))}
          </Cells>
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MaximaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (arr: (number | null)[]) => (s.index === null ? '—' : (arr[s.index] ?? '·'));
  return (
    <VizInspector>
      <VizStatRow k="pass" v={s.phase} />
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="height[index]" v={s.index === null ? '—' : s.height[s.index]!} />
      <VizStatRow k="leftMax[index]" v={at(s.leftMax)} />
      <VizStatRow k="rightMax[index]" v={at(s.rightMax)} />
      <VizStatRow k="boundary" v={s.boundary ?? '—'} />
      <VizStatRow k="water (total)" v={s.total} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-trap-rain-water';
export const approachId = 'prefix-suffix-maxima';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaximaState | undefined;
    return { ok: true, label: `${s?.total ?? 0} units` };
  },
};
