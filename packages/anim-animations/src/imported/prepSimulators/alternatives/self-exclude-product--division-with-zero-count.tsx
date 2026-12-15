import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Lane,
  Track,
  useReplacedValues,
} from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface SelfExcludeInput {
  nums: number[];
}

interface DivisionState {
  nums: number[];
  /** null until `result` is allocated. */
  result: number[] | null;
  phase: 'count' | 'fill' | 'done';
  i: number | null;
  zeroCount: number;
  product: number;
  /** Divisions performed so far — the operation the problem forbids. */
  divisions: number;
  /** Index written this frame, if any. */
  wrote: number | null;
  done: boolean;
}

function record({ nums }: SelfExcludeInput): Frame<DivisionState>[] {
  let zeroCount = 0;
  let product = 1;
  let result: number[] | null = null;
  let divisions = 0;
  const { emit, frames } = createPrepRecorder<DivisionState>(() => ({
    nums,
    result: result ? result.slice() : null,
    phase: 'count',
    i: null,
    zeroCount,
    product,
    divisions,
    wrote: null,
    done: false,
  }));

  emit(
    'INIT',
    'zeroCount=0, product=1',
    `The problem forbids division; this method uses it, for comparison. Start zeroCount = 0, product = 1: multiply the nonzero values, count zeros (x / 0 has no answer), then divide.`,
    {},
  );

  nums.forEach((value, i) => {
    if (value === 0) {
      zeroCount++;
      emit(
        'ZERO',
        `zeroCount=${zeroCount}`,
        `nums[${i}] = 0: count it (zeroCount = ${zeroCount}) and continue without multiplying — a 0 would wipe out the product we will divide later.`,
        { i, zeroCount, product },
        'bad',
      );
      return;
    }
    const before = product;
    product *= value;
    emit(
      'MULTIPLY',
      `product=${product}`,
      `nums[${i}] = ${value} is nonzero: product = ${before} × ${value} = ${product}.`,
      { i, zeroCount, product },
    );
  });

  result = new Array<number>(nums.length).fill(0);
  emit(
    'ALLOC',
    `result=[${result.join(',')}]`,
    `Allocate result with ${nums.length} slots, all 0. Product of the nonzero values = ${product}, zeros seen = ${zeroCount}.`,
    { phase: 'fill', zeroCount, product },
  );

  if (zeroCount > 1) {
    emit(
      'ALL_ZERO',
      `[${result.join(',')}]`,
      `zeroCount = ${zeroCount} > 1: every slot's product still contains another zero, even at the zero positions. Return the all-zero result: [${result.join(', ')}].`,
      { phase: 'done', zeroCount, product, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'CHECK',
    `zeroCount=${zeroCount}`,
    zeroCount === 1
      ? `zeroCount = 1, not > 1. Only the zero's own slot can be nonzero: it gets the product of the others, ${product}. No division needed.`
      : `zeroCount = 0, not > 1. No zeros, so every slot is product / nums[i] = ${product} / nums[i].`,
    { phase: 'fill', zeroCount, product },
  );

  nums.forEach((value, i) => {
    if (zeroCount === 1) {
      if (value === 0) {
        result![i] = product;
        emit(
          'ZERO_SLOT',
          `result[${i}]=${product}`,
          `nums[${i}] is the zero, so its slot is the product of every other value: result[${i}] = ${product}.`,
          { phase: 'fill', i, zeroCount, product, wrote: i },
          'good',
        );
        return;
      }
      emit(
        'SKIP',
        `result[${i}]=0`,
        `nums[${i}] = ${value} is not the zero, so its product includes that 0. Leave result[${i}] = 0 and continue.`,
        { phase: 'fill', i, zeroCount, product },
      );
      return;
    }
    result![i] = Math.trunc(product / value);
    divisions++;
    emit(
      'DIVIDE',
      `result[${i}]=${result![i]}`,
      `result[${i}] = product / nums[${i}] = ${product} / ${value} = ${result![i]} — the one division per slot the problem rules out.`,
      { phase: 'fill', i, zeroCount, product, divisions, wrote: i },
      'good',
    );
  });

  emit(
    'DONE',
    `[${result.join(',')}]`,
    `Return result = [${result.join(', ')}]: two passes, O(n) time${divisions ? `, ${divisions} division${divisions === 1 ? '' : 's'}` : ', no division needed'}.`,
    { phase: 'done', zeroCount, product, divisions, done: true },
    'good',
  );
  return frames;
}

const DIVISION_STEPS = [
  { id: 'multiply', label: 'Multiply' },
  { id: 'zeros', label: 'Zeros' },
  { id: 'divide', label: 'Divide' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<DivisionState>) {
  const s = frame.state;
  const empty = s.nums.map(() => null);
  const shown = s.result ?? empty;
  const replaced = useReplacedValues(shown, previousFrame?.state.result ?? empty);
  const step = s.done ? 2 : s.phase === 'fill' ? (s.i === null ? 1 : 2) : 0;
  const story = s.done
    ? `[${shown.map((v) => v ?? '·').join(', ')}]`
    : s.phase === 'count'
      ? s.i === null
        ? 'multiply, then divide'
        : s.nums[s.i] === 0
          ? `zero #${s.zeroCount}`
          : `product ${s.product}`
      : s.wrote !== null
        ? `result[${s.wrote}] = ${shown[s.wrote]}`
        : s.i !== null
          ? `skip ${s.i}`
          : `${s.zeroCount} zero${s.zeroCount === 1 ? '' : 's'}`;
  return (
    <ArrayCanvas
      steps={DIVISION_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'product', v: String(s.product) },
        { k: 'zeros', v: String(s.zeroCount), ...(s.zeroCount > 0 ? { tone: 'no' as const } : {}) },
        { k: 'divisions', v: String(s.divisions) },
        {
          k: 'result',
          v: s.done ? `[${shown.join(',')}]` : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="nums">
        <Track n={s.nums.length}>
          <Cells n={s.nums.length}>
            {s.nums.map((value, index) => {
              const counted = s.phase === 'count' ? s.i !== null && index <= s.i : true;
              const tone =
                !s.done && index === s.i
                  ? 'is-now'
                  : value === 0 && counted
                    ? 'is-bad'
                    : s.phase === 'count' && counted
                      ? 'is-dim'
                      : '';
              return <Cell key={index} i={index} value={value} tone={tone} />;
            })}
          </Cells>
          <Hopper at={s.done ? null : s.i} label="i" />
        </Track>
      </Lane>
      <Lane label="result">
        <Track n={s.nums.length}>
          <Cells n={s.nums.length}>
            {shown.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value ?? '·'}
                prev={replaced[index]}
                indexOutside
                tone={
                  s.done
                    ? 'is-good'
                    : index === s.wrote
                      ? 'is-good'
                      : index === s.i && s.phase === 'fill'
                        ? 'is-now'
                        : value === null
                          ? 'is-dim'
                          : ''
                }
              />
            ))}
          </Cells>
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DivisionState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="index" v={s.i ?? '—'} />
      <VizStatRow k="zeroCount" v={s.zeroCount} />
      <VizStatRow k="product" v={s.product} />
      <VizStatRow k="divisions" v={s.divisions} />
      <VizStatRow k="result" v={s.result ? `[${s.result.join(', ')}]` : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-self-exclude-product';
export const approachId = 'division-with-zero-count';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DivisionState | undefined;
    return s?.result
      ? { ok: true, label: `[${s.result.join(',')}]` }
      : { ok: false, label: 'no frames' };
  },
};
