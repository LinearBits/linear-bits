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
  Lane,
  Track,
  dpPhase,
  useReplacedValues,
} from './dp-canvas';

interface ChainInput {
  words: string[];
}

interface ChainState {
  sorted: string[]; // words sorted by length (the index order of dp)
  dp: number[]; // 0 = not yet filled, aligned to `sorted`
  i: number | null; // index in `sorted` currently being decided
  from: number | null; // index in `sorted` of the winning predecessor, or null
  pred: string | null; // the predecessor word that won, or null
  best: number; // running answer = max(dp)
  done: boolean;
}

function record({ words }: ChainInput): Frame<ChainState>[] {
  const sorted = words.slice().sort((a, b) => a.length - b.length);
  const n = sorted.length;
  const indexOf = new Map<string, number>();
  sorted.forEach((w, k) => indexOf.set(w, k));

  const dp = new Array<number>(n).fill(0);
  const { emit, frames } = createRecorder<ChainState>(() => ({
    sorted: sorted,
    dp: dp.slice(),
    i: null,
    from: null,
    pred: null,
    best: 0,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Longest String Chain. Sort the words by length → [${sorted.join(', ')}]. dp[w] = the longest chain ending at word w, built by deleting one character to find a shorter predecessor already seen.`,
    { i: null, from: null, pred: null, best: 0 },
  );

  let best = 0;
  for (let i = 0; i < n; i++) {
    const w = sorted[i];
    let cur = 1; // a word alone is a chain of length 1
    let from: number | null = null;
    let pred: string | null = null;
    for (let c = 0; c < w!.length; c++) {
      const p = w!.slice(0, c) + w!.slice(c + 1);
      const pi = indexOf.get(p);
      if (pi !== undefined && pi < i && dp[pi]! + 1 > cur) {
        cur = dp[pi]! + 1;
        from = pi;
        pred = p;
      }
    }
    dp[i] = cur;
    if (cur > best) best = cur;

    const caption =
      pred === null
        ? `"${w}": deleting one character never yields an earlier word, so it starts a new chain — dp["${w}"] = 1.`
        : `"${w}": delete one character to reach "${pred}" (dp = ${dp[from as number]}), the best predecessor, so dp["${w}"] = ${dp[from as number]} + 1 = ${cur}.`;
    emit('FILL', `dp["${w}"]=${cur}`, caption, { i: i, from: from, pred: pred, best: best });
  }

  emit(
    'DONE',
    `chain = ${best}`,
    `Every word is processed. The answer is max(dp) = ${best}, the length of the longest string chain.`,
    { i: null, from: null, pred: null, best: best, done: true },
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === 0 ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<ChainState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const story = s.done
    ? `chain ${s.best}`
    : s.i !== null && s.pred
      ? `"${s.sorted[s.i]}" ← "${s.pred}"`
      : s.i !== null
        ? `"${s.sorted[s.i]}" starts`
        : `${s.sorted.length} words`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'w', v: s.i == null ? '—' : `"${s.sorted[s.i]}"` },
        { k: 'pred', v: s.pred ? `"${s.pred}"` : '—' },
        {
          k: 'best',
          v: s.best ? String(s.best) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="word">
        <Track n={s.sorted.length}>
          <Cells n={s.sorted.length}>
            {s.sorted.map((word, index) => {
              const tone = s.i === index ? 'is-now' : s.from === index ? 'is-pick' : '';
              return <Cell key={word} i={index} value={word} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.i} label="w" />
          <Hopper at={s.from} label="pred" tone="good" side="left" />
        </Track>
      </Lane>
      <Lane label="dp">
        <Track n={s.dp.length}>
          <Cells n={s.dp.length}>
            {values.map((value, index) => {
              const tone =
                s.done && s.dp[index] === s.best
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
        </Track>
      </Lane>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ChainState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number | null) => (i !== null && s.dp[i] !== 0 ? s.dp[i] : '—');
  return (
    <VizInspector>
      <VizStatRow k="word w" v={s.i !== null ? `"${s.sorted[s.i]}"` : '—'} />
      <VizStatRow k="predecessor" v={s.pred !== null ? `"${s.pred}"` : '—'} />
      <VizStatRow k="dp[predecessor]" v={cell(s.from)} />
      <VizStatRow k="dp[w]" v={cell(s.i)} />
      <VizStatRow k="best so far" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'imp-68-longest-string-chain';
export const title = 'Longest String Chain';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'lsc6',
      label: '["a","b","ba","bca","bda","bdca"]',
      value: { words: ['a', 'b', 'ba', 'bca', 'bda', 'bdca'] },
    },
    {
      id: 'lsc5',
      label: '["xbc","pcxbcf","xb","cxbc","pcxbc"]',
      value: { words: ['xbc', 'pcxbcf', 'xb', 'cxbc', 'pcxbc'] },
    },
    {
      id: 'lsc-best-not-last',
      label: '["acdbe","bda","a","bdca","ba"]',
      value: { words: ['acdbe', 'bda', 'a', 'bdca', 'ba'] },
      hint: 'Answer 4 (a → ba → bda → bdca). The longest word acdbe holds the letters of bdca plus e, but no single deletion gives bdca, so it scores only 1: the answer is the best score, not the last one.',
    },
  ] satisfies SampleInput<ChainInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as ChainState) ?? null;
    const v = s ? s.best : 0;
    return { ok: true, label: `chain = ${v}` };
  },
};
