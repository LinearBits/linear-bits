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

interface MDInput {
  s: string;
}

interface MDState {
  s: string;
  dp: number[]; // -1 = not yet filled; dp[i] = min deletions over the first i+1 chars
  i: number | null;
  bCount: number; // running count of 'b's seen so far (including current)
  done: boolean;
}

function record({ s }: MDInput): Frame<MDState>[] {
  const n = s.length;
  const dp = new Array<number>(n).fill(-1);
  let bCount = 0;
  let cur = 0;

  const { emit, frames } = createRecorder<MDState>(() => ({
    s: s,
    dp: dp.slice(),
    bCount: bCount,
    i: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Minimum Deletions to Make String Balanced: delete the fewest characters from "${s}" so no 'b' ever comes before an 'a'. Scan left to right tracking bCount (how many 'b' seen) and dp (min deletions for the prefix so far).`,
    { i: null },
  );

  for (let i = 0; i < n; i++) {
    if (s[i] === 'b') {
      bCount++;
      dp[i] = cur;
      emit(
        'SEE_B',
        `dp[${i}]=${cur}`,
        `s[${i}]='b': a 'b' never violates balance on its own, so deletions stay at ${cur}. We just remember it by bumping bCount to ${bCount}.`,
        { i: i },
      );
    } else {
      // s[i] === 'a': either delete this 'a' (cur+1) or delete all prior 'b's (bCount)
      const prev = cur;
      const deleteA = prev + 1 < bCount;
      cur = deleteA ? prev + 1 : bCount;
      dp[i] = cur;
      const seen = bCount === 1 ? `one 'b'` : `${bCount} 'b's`;
      const allB =
        bCount === 1 ? `that 'b'` : bCount === 2 ? 'both of them' : `all ${bCount} of them`;
      emit(
        'SEE_A',
        `dp[${i}]=${cur}`,
        bCount === 0
          ? `s[${i}]='a' has no 'b' before it, so it is already in place: dp[${i}] = ${cur}.`
          : deleteA
            ? `s[${i}]='a' sits after ${seen}. Deleting this 'a' costs ${prev} + 1 = ${cur}, cheaper than deleting ${allB}, so dp[${i}] = ${cur}.`
            : `s[${i}]='a' sits after ${seen}. Deleting ${allB} costs ${bCount}, no more than deleting this 'a' (${prev} + 1 = ${prev + 1}), so dp[${i}] = ${bCount}.`,
        { i: i },
      );
    }
  }

  emit(
    'DONE',
    `${cur} deletions`,
    n === 0
      ? `The string is empty — it is already balanced, so 0 deletions are needed.`
      : `Scan complete. The minimum deletions to balance "${s}" is dp[${n - 1}] = ${cur}.`,
    { i: n > 0 ? n - 1 : null, done: true },
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value < 0 ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<MDState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  let ans: string | number = '…';
  for (let i = s.dp.length - 1; i >= 0; i--) {
    if (s.dp[i]! >= 0) {
      ans = s.dp[i]!;
      break;
    }
  }
  const letters = s.s.split('');
  const story = s.done
    ? `${ans} deletions`
    : s.i !== null
      ? `s[${s.i}]='${s.s[s.i]}' → dp[${s.i}]=${values[s.i]}`
      : `"${s.s}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : `${s.i} '${s.s[s.i]}'` },
        { k: 'b', v: String(s.bCount) },
        {
          k: 'cuts',
          v: s.done ? String(ans) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="s">
        <Track n={letters.length}>
          <Cells n={letters.length}>
            {letters.map((letter, index) => {
              const tone = s.i === index ? 'is-now' : s.dp[index]! >= 0 ? 'is-good' : 'is-dim';
              return <Cell key={index} i={index} value={letter} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.i} label={s.i !== null ? `'${s.s[s.i]}'` : 'i'} />
        </Track>
      </Lane>
      <Lane label="dp">
        <Track n={s.dp.length}>
          <Cells n={s.dp.length}>
            {values.map((value, index) => {
              const tone =
                s.done && index === s.dp.length - 1
                  ? 'is-good'
                  : s.i === index
                    ? 'is-now'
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

function Inspector({ frame }: InspectorProps<MDState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number) => (i >= 0 && i < s.dp.length && s.dp[i]! >= 0 ? s.dp[i] : '—');
  let answer: string | number = '…filling';
  if (s.done) {
    for (let i = s.dp.length - 1; i >= 0; i--) {
      if (s.dp[i]! >= 0) {
        answer = `${s.dp[i]} deletions`;
        break;
      }
    }
    if (s.dp.length === 0) answer = '0 deletions';
  }
  return (
    <VizInspector>
      <VizStatRow k="s" v={`"${s.s}"`} />
      <VizStatRow k="i" v={s.i !== null ? `${s.i} ('${s.s[s.i]}')` : '—'} />
      <VizStatRow k="dp[i]" v={s.i !== null ? cell(s.i) : '—'} />
      <VizStatRow k="bCount" v={s.bCount} />
      <VizStatRow k="answer" v={answer} />
    </VizInspector>
  );
}

export const manifestId = 'imp-75-minimum-deletions-to-make-string-balanced';
export const title = 'Minimum Deletions to Make String Balanced';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'aababbab', label: 's = "aababbab"', value: { s: 'aababbab' } },
    { id: 'bbaaaaabb', label: 's = "bbaaaaabb"', value: { s: 'bbaaaaabb' } },
    {
      id: 'bbaaabba',
      label: 's = "bbaaabba"',
      value: { s: 'bbaaabba' },
      hint: 'Answer 3: delete the two leading b’s and the final a, leaving "aaabb". Deleting every a that follows a b costs 4, and so does deleting every b before the last a, so the best cut mixes both sides.',
    },
  ] satisfies SampleInput<MDInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as MDState) ?? null;
    let v = 0;
    if (s) {
      for (let i = s.dp.length - 1; i >= 0; i--) {
        if (s.dp[i]! >= 0) {
          v = s.dp[i]!;
          break;
        }
      }
    }
    return { ok: true, label: `${v} deletions` };
  },
};
