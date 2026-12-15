import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
  VizStage,
  RailGroup,
  RailStat,
  RailStack,
  RailResult,
} from '@linear-anim/runtime';

interface SqInput {
  values: number[];
}

interface SqState {
  values: number[]; // the sorted (possibly negative) input
  left: number;
  right: number;
  chosen: number | null; // input index whose square was just written
  writeAt: number | null; // result slot just filled (from the back)
  result: (number | null)[]; // output being built back-to-front
  dead: boolean[]; // input cells already consumed
  done: boolean;
}

function record({ values }: SqInput): Frame<SqState>[] {
  const n = values.length;
  const result = new Array<number | null>(n).fill(null);
  const dead = new Array<boolean>(n).fill(false);
  let left = 0;
  let right = n - 1;

  const { emit, frames } = createRecorder<SqState>(() => ({
    values,
    left,
    right,
    chosen: null,
    writeAt: null,
    result: result.slice(),
    dead: dead.slice(),
    done: false,
  }));

  // Negatives print with a real minus sign and are parenthesised before squaring: (−4)², not -4².
  const num = (v: number) => (v < 0 ? `−${-v}` : `${v}`);
  const squared = (v: number) => (v < 0 ? `(${num(v)})²` : `${v}²`);

  emit(
    'INIT',
    `left=0 right=${right}`,
    `The input is sorted by value, not by size, so the largest square sits at one of the two ends. Put left at 0 and right at ${right}; compare the two ends' absolute values and fill the result from the back forward.`,
    { chosen: null, writeAt: null },
  );

  for (let k = n - 1; k >= 0; k--) {
    const lv = values[left]!;
    const rv = values[right]!;
    const lSq = lv * lv;
    const rSq = rv * rv;
    if (Math.abs(lv) > Math.abs(rv)) {
      result[k] = lSq;
      dead[left] = true;
      emit(
        'TAKE-L',
        `res[${k}]=${lSq}`,
        `|${num(lv)}| = ${Math.abs(lv)} > |${num(rv)}| = ${Math.abs(rv)}, so the left end has the bigger square, ${squared(lv)} = ${lSq}. Write ${lSq} into result[${k}] and advance left to ${left + 1}.`,
        { chosen: left, writeAt: k },
      );
      left++;
    } else {
      result[k] = rSq;
      dead[right] = true;
      emit(
        'TAKE-R',
        `res[${k}]=${rSq}`,
        left === right
          ? `left and right meet at index ${right}: its square ${squared(rv)} = ${rSq} is the smallest one left. Write ${rSq} into result[${k}].`
          : `|${num(rv)}| = ${Math.abs(rv)} ≥ |${num(lv)}| = ${Math.abs(lv)}, so the right end's square is at least as big, ${squared(rv)} = ${rSq}. Write ${rSq} into result[${k}] and move right to ${right - 1}.`,
        { chosen: right, writeAt: k },
      );
      right--;
    }
  }

  emit(
    'DONE',
    'sorted squares',
    `Every input cell has been consumed. Filling from the back guaranteed the squares come out ascending: [${result.join(', ')}].`,
    { chosen: null, writeAt: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SqState>) {
  const s = frame.state;
  const live = s.left <= s.right;
  const lSq = live ? s.values[s.left]! * s.values[s.left]! : null;
  const rSq = live ? s.values[s.right]! * s.values[s.right]! : null;
  const filled = s.result.filter((v) => v !== null).length;
  const pointers: ArrayPointer[] = [];
  if (live) {
    pointers.push({ i: s.left, label: 'left', tone: 'accent', place: 'below' });
    pointers.push({ i: s.right, label: 'right', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.chosen === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  const resultItems = s.result.map((v, i) =>
    v === null
      ? { label: '·' }
      : { label: String(v), tone: (s.writeAt === i ? 'accent' : 'good') as 'accent' | 'good' },
  );
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="left²" v={lSq ?? '—'} tone="accent" />
        <RailStat k="right²" v={rSq ?? '—'} />
        <RailStat k="filled" v={`${filled}/${s.values.length}`} />
      </RailGroup>
      <RailStack label="result" items={resultItems} highlightEnd="bottom" topLabel="back" />
      {s.done && <RailResult label="answer" value={`[${s.result.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        two pointers from the ends · square &amp; merge backward
      </div>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SqState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const lSq = s.left <= s.right ? s.values[s.left]! * s.values[s.left]! : null;
  const rSq = s.left <= s.right ? s.values[s.right]! * s.values[s.right]! : null;
  const filled = s.result.filter((v) => v !== null).length;
  return (
    <VizInspector>
      <VizStatRow k="left" v={s.left <= s.right ? `${s.left} (${s.values[s.left]})` : '—'} />
      <VizStatRow k="right" v={s.left <= s.right ? `${s.right} (${s.values[s.right]})` : '—'} />
      <VizStatRow k="left²" v={lSq ?? '—'} />
      <VizStatRow k="right²" v={rSq ?? '—'} />
      <VizStatRow k="filled" v={`${filled} / ${s.values.length}`} />
      <VizStatRow k="result" v={s.done ? `[${s.result.join(', ')}]` : '…merging'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-56-squares-of-a-sorted-array';
export const title = 'Squares of a Sorted Array';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 's1', label: '[-4,-1,0,3,10]', value: { values: [-4, -1, 0, 3, 10] } },
    { id: 's2', label: '[-7,-3,2,3,11]', value: { values: [-7, -3, 2, 3, 11] } },
    {
      id: 's3',
      label: '[-7,-3,-1]',
      value: { values: [-7, -3, -1] },
      hint: '[1, 9, 49]: every value is negative, so the left end wins each comparison until the ends meet, and the squares come out in reverse input order.',
    },
  ] satisfies SampleInput<SqInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SqState | undefined;
    return s && s.done
      ? { ok: true, label: `[${s.result.join(', ')}]` }
      : { ok: false, label: '—' };
  },
};
