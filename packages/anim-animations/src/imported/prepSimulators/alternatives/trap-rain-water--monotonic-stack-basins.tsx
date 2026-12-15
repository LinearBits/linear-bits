import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface TrapInput {
  height: number[];
}

interface BasinState {
  height: number[];
  index: number | null;
  stack: number[];
  basin: number | null; // index just popped (the basin floor)
  leftWall: number | null;
  width: number | null;
  bounded: number | null;
  added: number | null; // water poured by this basin
  fresh: number[]; // cells that received water this step
  water: number[]; // water settled over each cell so far
  total: number;
  peak: number; // deepest the stack has been
  done: boolean;
}

function record({ height }: TrapInput): Frame<BasinState>[] {
  const stack: number[] = [];
  const water = height.map(() => 0);
  let total = 0;
  let peak = 0;
  const { emit, frames } = createPrepRecorder<BasinState>(() => ({
    height,
    index: null,
    stack: stack.slice(),
    basin: null,
    leftWall: null,
    width: null,
    bounded: null,
    added: null,
    fresh: [],
    water: water.slice(),
    total,
    peak,
    done: false,
  }));

  emit(
    'INIT',
    'stack=[]',
    'Monotonic stack: water = 0 and an empty stack of indices whose heights never increase. A taller bar closes a basin: the popped bar is its floor, the new top its left wall.',
    {},
  );

  for (let index = 0; index < height.length; index++) {
    const currentHeight = height[index]!;
    const top = stack.length > 0 ? stack[stack.length - 1]! : null;
    emit(
      'VISIT',
      `h=${currentHeight}`,
      top === null
        ? `Bar ${index} has height ${currentHeight}. The stack is empty, so there is no basin to close.`
        : currentHeight > height[top]!
          ? `Bar ${index} (height ${currentHeight}) is taller than the stack top, bar ${top} (height ${height[top]}), so it can close a basin. Pop.`
          : `Bar ${index} (height ${currentHeight}) is not taller than the stack top, bar ${top} (height ${height[top]}), so no basin closes yet.`,
      { index },
    );

    let pops = 0;
    while (stack.length > 0 && currentHeight > height[stack[stack.length - 1]!]!) {
      const basin = stack[stack.length - 1]!;
      stack.pop();
      pops++;
      emit(
        'POP',
        `basin ${basin}`,
        `${pops > 1 ? `${currentHeight} is still taller than bar ${basin}, so pop` : 'Pop'} bar ${basin} (height ${height[basin]}). It is the floor of the basin that bar ${index} closes on the right.`,
        { index, basin },
      );
      if (stack.length === 0) {
        emit(
          'NOWALL',
          'no left wall',
          `The stack is now empty: no bar is left to act as a left wall for bar ${basin}, so water would spill off the left. Nothing is added; stop popping.`,
          { index, basin },
          'bad',
        );
        break;
      }
      const leftWall = stack[stack.length - 1]!;
      const width = index - leftWall - 1;
      const bounded = Math.min(height[leftWall]!, currentHeight);
      const added = (bounded - height[basin]!) * width;
      total += added;
      const fresh: number[] = [];
      for (let cell = leftWall + 1; cell < index; cell++) {
        water[cell] = water[cell]! + (bounded - height[basin]!);
        fresh.push(cell);
      }
      emit(
        'FILL',
        `+${added} (=${total})`,
        `Left wall is bar ${leftWall} (height ${height[leftWall]}), width = ${index} − ${leftWall} − 1 = ${width}, water level min(${height[leftWall]}, ${currentHeight}) = ${bounded}. Add (${bounded} − ${height[basin]}) × ${width} = ${added}. Total = ${total}.`,
        { index, basin, leftWall, width, bounded, added, fresh },
        added > 0 ? 'good' : undefined,
      );
    }

    const nextTop = stack.length > 0 ? stack[stack.length - 1]! : null;
    stack.push(index);
    peak = Math.max(peak, stack.length);
    emit(
      'PUSH',
      `push ${index}`,
      pops === 0 || nextTop === null
        ? `Push bar ${index} onto the stack; it may become the left wall of a later basin.`
        : `${currentHeight} is not taller than the new top, bar ${nextTop} (height ${height[nextTop]}), so the loop stops. Push bar ${index}.`,
      { index },
    );
  }

  emit(
    'DONE',
    `${total}`,
    `Every bar has been pushed once and popped at most once. Total trapped water = ${total}; the stack held up to ${peak} indices.`,
    { done: true },
    'good',
  );
  return frames;
}

const BASIN_STEPS = [
  { id: 'push', label: 'Stack' },
  { id: 'pop', label: 'Basin' },
  { id: 'total', label: 'Water' },
] as const;

function View({ frame }: PluginViewProps<BasinState>) {
  const s = frame.state;
  const n = Math.max(s.height.length, 1);
  const max = Math.max(1, ...s.height);
  const step = s.done ? 2 : s.basin !== null ? 1 : 0;
  const story = s.done
    ? `${s.total} trapped`
    : s.added !== null
      ? `(${s.bounded} − ${s.height[s.basin!]}) × ${s.width} = ${s.added}`
      : s.basin !== null
        ? `floor ${s.height[s.basin]}`
        : s.index === null
          ? 'empty stack'
          : `bar ${s.index} · h ${s.height[s.index]}`;
  return (
    <ArrayCanvas
      steps={BASIN_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'depth', v: `${s.stack.length} (max ${s.peak})` },
        { k: 'fill', v: s.added == null ? '—' : `+${s.added}` },
        { k: 'water', v: String(s.total), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={n}>
        <div className="ac-bars" style={{ ['--n' as string]: n }}>
          {s.height.map((height, index) => {
            const water = s.water[index] ?? 0;
            const tone = s.done
              ? water > 0
                ? 'is-window'
                : ''
              : index === s.index
                ? 'is-now'
                : index === s.basin
                  ? 'is-bad'
                  : index === s.leftWall
                    ? 'is-good'
                    : s.fresh.includes(index)
                      ? 'is-window'
                      : s.stack.includes(index)
                        ? ''
                        : 'is-dim';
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
        <Hopper at={s.done ? null : s.leftWall} label="wall" tone="good" side="left" />
      </Track>
      <div className="ac-chips" aria-label="stack">
        <em>stack</em>
        {s.stack.length === 0 ? (
          <i>empty</i>
        ) : (
          s.stack.map((index) => (
            <i key={index} className={index === s.leftWall ? 'is-good' : undefined}>
              <b>{index}</b>
              {s.height[index]}
            </i>
          ))
        )}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BasinState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="currentHeight" v={s.index === null ? '—' : s.height[s.index]!} />
      <VizStatRow k="stack" v={`[${s.stack.join(', ')}]`} />
      <VizStatRow k="basin" v={s.basin ?? '—'} />
      <VizStatRow k="leftWall" v={s.leftWall ?? '—'} />
      <VizStatRow k="width" v={s.width ?? '—'} />
      <VizStatRow k="boundedHeight" v={s.bounded ?? '—'} />
      <VizStatRow k="water (total)" v={s.total} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-trap-rain-water';
export const approachId = 'monotonic-stack-basins';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BasinState | undefined;
    return { ok: true, label: `${s?.total ?? 0} units` };
  },
};
