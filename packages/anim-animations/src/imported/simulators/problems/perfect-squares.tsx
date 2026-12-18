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
import {
  Cell,
  Cells,
  DP_STEPS,
  DpCanvas,
  Hopper,
  Track,
  dpPhase,
  useReplacedValues,
} from './dp-canvas';

interface SquaresInput {
  n: number;
}

interface SquaresState {
  n: number;
  dp: number[]; // dp[i] = fewest perfect squares summing to i; -1 = not filled yet
  i: number | null; // current dp index being filled
  from: number | null; // dp index reached after peeling the winning square (i - j*j)
  sq: number | null; // the winning square j*j
  done: boolean;
}

const EMPTY = -1;

function record({ n }: SquaresInput): Frame<SquaresState>[] {
  const dp = new Array<number>(n + 1).fill(EMPTY);
  const { emit, frames } = createRecorder<SquaresState>(() => ({
    n: n,
    dp: dp.slice(),
    i: null,
    from: null,
    sq: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Perfect Squares: the fewest perfect-square numbers (1, 4, 9, 16, …) that sum to ${n}. dp[i] = the minimum count of squares summing to i, built up from i = 0.`,
    { i: null, from: null, sq: null },
  );

  dp[0] = 0;
  emit('BASE', 'dp[0]=0', `Base case: 0 needs no squares at all. dp[0] = 0.`, {
    i: 0,
    from: null,
    sq: null,
  });

  for (let i = 1; i <= n; i++) {
    // Worst case: i copies of the square 1, i.e. dp[i] starts at i.
    let best = i;
    let bestFrom = i - 1;
    let bestSq = 1;
    for (let j = 1; j * j <= i; j++) {
      const cand = dp[i - j * j]! + 1;
      if (cand < best) {
        best = cand;
        bestFrom = i - j * j;
        bestSq = j * j;
      }
    }
    dp[i] = best;
    emit(
      'FILL',
      `dp[${i}]=${best}`,
      best === i
        ? `dp[${i}] starts at ${i} (all 1s) and no square beats it: peeling 1 leaves ${bestFrom}, and dp[${bestFrom}] (=${dp[bestFrom]}) + 1 = ${best} is not smaller, so dp[${i}] stays ${best}.`
        : `Best for ${i}: peel off the square ${bestSq} (=${Math.round(Math.sqrt(bestSq))}²) as the last term, leaving ${bestFrom}, so dp[${i}] = dp[${bestFrom}] (=${dp[bestFrom]}) + 1 = ${best}.`,
      { i: i, from: bestFrom, sq: bestSq },
    );
  }

  const answer = dp[n];
  emit(
    'DONE',
    `${answer} squares`,
    `The table is full. dp[${n}] = ${answer}, so the fewest perfect squares summing to ${n} is ${answer}.`,
    { i: n, from: null, sq: null, done: true },
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<SquaresState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const known = s.dp[s.n] !== EMPTY;
  const story = s.done
    ? `${s.dp[s.n]} squares`
    : s.i !== null && s.from !== null
      ? `dp[${s.i}] = dp[${s.from}] + 1`
      : s.i !== null
        ? `dp[${s.i}] = ${values[s.i]}`
        : `n = ${s.n}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        { k: 'sq', v: s.sq == null ? '—' : String(s.sq) },
        {
          k: 'squares',
          v: known ? String(s.dp[s.n]) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={s.dp.length}>
        <Cells n={s.dp.length}>
          {values.map((value, index) => {
            const tone =
              s.done && index === s.n
                ? 'is-good'
                : s.i === index
                  ? 'is-now'
                  : s.from === index
                    ? 'is-pick'
                    : value === '·'
                      ? 'is-dim'
                      : '';
            return (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={tone}
                prev={replaced[index]}
                indexOutside
              />
            );
          })}
        </Cells>
        <Hopper at={s.i} label="i" />
        <Hopper at={s.from} label={s.sq == null ? 'from' : `i−${s.sq}`} tone="good" side="left" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SquaresState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number | null) =>
    i !== null && i >= 0 && i < s.dp.length ? (s.dp[i] === EMPTY ? '·' : s.dp[i]) : '—';
  const known = s.dp[s.n] !== EMPTY;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="i (target)" v={s.i ?? '—'} />
      <VizStatRow k="last square" v={s.sq ?? '—'} />
      <VizStatRow k="dp[i−square]" v={cell(s.from)} />
      <VizStatRow k="dp[i]" v={cell(s.i)} />
      <VizStatRow k="answer" v={known ? `${s.dp[s.n]} squares` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-64-perfect-squares';
export const title = 'Perfect Squares';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'ps12', label: 'n = 12', value: { n: 12 } },
    { id: 'ps7', label: 'n = 7', value: { n: 7 } },
  ] satisfies SampleInput<SquaresInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as SquaresState) ?? null;
    const v = s ? s.dp[s.n] : 0;
    return { ok: true, label: `${v} squares` };
  },
};
