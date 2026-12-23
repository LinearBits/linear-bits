import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { Cell, Cells, DP_STEPS, DpCanvas, Hopper, Track, dpPhase } from './dp-canvas';

interface LVPInput {
  s: string;
}

interface LVPState {
  s: string;
  i: number | null; // index being scanned
  // Bottom → top: the boundary (last index no valid run can cross, −1 at the
  // start), then the indices of the "(" still waiting for a partner.
  stack: number[];
  run: [number, number] | null; // the valid run just measured, inclusive
  best: number; // longest run measured so far
  bestRun: [number, number] | null;
  done: boolean;
}

const fmtStack = (stack: readonly number[]) =>
  `[${stack.map((v) => (v < 0 ? `−${-v}` : String(v))).join(', ')}]`;

function record({ s }: LVPInput): Frame<LVPState>[] {
  const n = s.length;
  const stack: number[] = [-1];
  let best = 0;
  let bestRun: [number, number] | null = null;

  const { emit, frames } = createRecorder<LVPState>(() => ({
    s: s,
    i: null,
    stack: stack.slice(),
    run: null,
    best: best,
    bestRun: bestRun,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Keep a stack of indices: at the bottom the boundary (the last index no valid run can cross), above it each "(" still waiting for a partner. Seed it with −1 so a run starting at index 0 has a boundary.`,
    { i: null, run: null },
  );

  for (let i = 0; i < n; i++) {
    if (s[i] === '(') {
      stack.push(i);
      emit(
        'PUSH',
        `push ${i}`,
        `s[${i}] is "(": push index ${i}; it waits for a partner. Stack ${fmtStack(stack)}.`,
        { i, run: null },
      );
      continue;
    }
    const popped = stack.pop() as number;
    if (stack.length === 0) {
      stack.push(i);
      emit(
        'BOUNDARY',
        `boundary ${i}`,
        `s[${i}] is ")": popping takes the boundary ${popped < 0 ? '−1' : popped} and leaves the stack empty, so this ")" has no partner. Push ${i} as the new boundary; no run can cross it.`,
        { i, run: null },
      );
      continue;
    }
    const top = stack[stack.length - 1]!;
    const len = i - top;
    const improved = len > best;
    if (improved) {
      best = len;
      bestRun = [top + 1, i];
    }
    const topText =
      stack.length === 1
        ? `the boundary ${top < 0 ? '−1' : top},`
        : `index ${top}, a "(" still waiting,`;
    emit(
      'MEASURE',
      `${i} − ${top < 0 ? '(−1)' : top} = ${len}`,
      `s[${i}] is ")": pop ${popped}, its matching "(". The new top is ${topText} so the valid run ending here is ${top + 1}..${i}, of length ${i} − ${top < 0 ? '(−1)' : top} = ${len}${improved ? ', the best so far' : `; best stays ${best}`}.`,
      { i, run: [top + 1, i] },
    );
  }

  emit(
    'DONE',
    `${best}`,
    n === 0
      ? `The string is empty, so the longest valid parentheses substring has length 0.`
      : best === 0
        ? `The scan is over and no ")" ever found a partner, so the longest valid parentheses substring of "${s}" has length 0.`
        : `The scan is over. The longest run measured is indices ${bestRun![0]}..${bestRun![1]}, so the longest valid parentheses substring of "${s}" has length ${best}.`,
    { i: null, run: bestRun, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LVPState>) {
  const st = frame.state;
  const boundary = st.stack.length > 0 ? st.stack[0]! : -1;
  const waiting = new Set(st.stack.slice(1));
  const letters = st.s.split('');
  const story = st.done
    ? `length ${st.best}`
    : st.run
      ? `${st.run[0]}..${st.run[1]} = ${st.run[1] - st.run[0] + 1}`
      : st.i !== null
        ? `s[${st.i}]='${st.s[st.i]}'`
        : `"${st.s}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, st.done)}
      story={story}
      meta={[
        { k: 'i', v: st.i == null ? '—' : String(st.i) },
        { k: 'stack', v: fmtStack(st.stack) },
        {
          k: 'best',
          v: String(st.best),
          ...(st.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={letters.length}>
        <Cells n={letters.length}>
          {letters.map((letter, index) => {
            const inRun = st.run && index >= st.run[0] && index <= st.run[1];
            const tone =
              st.i === index
                ? 'is-now'
                : inRun
                  ? 'is-good'
                  : index === boundary
                    ? 'is-bad'
                    : waiting.has(index)
                      ? 'is-pick'
                      : '';
            return <Cell key={index} i={index} value={letter} tone={tone} indexOutside />;
          })}
        </Cells>
        <Hopper at={st.i} label="i" side="right" />
        <Hopper at={boundary >= 0 ? boundary : null} label="bound" tone="bad" side="left" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LVPState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const boundary = st.stack.length > 0 ? st.stack[0]! : -1;
  return (
    <VizInspector>
      <VizStatRow k="s" v={`"${st.s}"`} />
      <VizStatRow k="i" v={st.i !== null ? `${st.i} ('${st.s[st.i]}')` : '—'} />
      <VizStatRow k="stack" v={fmtStack(st.stack)} />
      <VizStatRow k="boundary" v={boundary < 0 ? '−1' : boundary} />
      <VizStatRow k="run" v={st.run ? `${st.run[0]}..${st.run[1]}` : '—'} />
      <VizStatRow k="best so far" v={st.best} />
      <VizStatRow k="answer" v={st.done ? st.best : '…scanning'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-69-longest-valid-parentheses';
export const title = 'Longest Valid Parentheses';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'oop', label: 's = "(()"', value: { s: '(()' } },
    { id: 'closes', label: 's = ")()())"', value: { s: ')()())' } },
    {
      id: 'pairs-apart',
      label: 's = "()()(()"',
      value: { s: '()()(()' },
      hint: 'Answer 4 (indices 0–3). Three pairs match in all, but the unmatched "(" at index 4 cuts the last pair off, so counting pairs gives 6; without the −1 seed the first ")" becomes the boundary and the answer drops to 2.',
    },
  ] satisfies SampleInput<LVPInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = (frames[frames.length - 1]?.state as LVPState) ?? null;
    const v = st ? st.best : 0;
    return { ok: true, label: `length ${v}` };
  },
};
