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
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface VP3Input {
  s: string;
  k: number;
}

interface VP3State {
  s: string;
  k: number;
  dp: number[][]; // -1 = not yet filled; dp[i][j] = LPS length in s[i..j]
  cur: [number, number] | null;
  done: boolean;
}

function record({ s, k }: VP3Input): Frame<VP3State>[] {
  const n = s.length;
  const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  const { emit, frames } = createRecorder<VP3State>(() => ({
    s: s,
    k: k,
    dp: dp.map((r) => r.slice()),
    cur: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}", k=${k}`,
    `Valid Palindrome III: can deleting at most k = ${k} characters make "${s}" a palindrome? The survivors form a palindromic subsequence, so the fewest deletions is n − LPS. dp[i][j] = LPS of s[i..j], kept as one rolling row dp of length ${n}.`,
    { cur: null },
  );

  // Base diagonal: single characters are palindromes of length 1 (the rolling row starts all 1s).
  for (let i = 0; i < n; i++) dp[i]![i] = 1;
  emit(
    'BASE',
    'dp[i][i]=1',
    `Base case: every single character is a palindrome of length 1, so the whole diagonal dp[i][i] is 1 (the code starts its rolling row as all 1s).`,
    { cur: null },
  );

  // Same order as the rolling row: i downward, j upward.
  for (let i = n - 2; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) {
      if (s[i] === s[j]) {
        const inner = j === i + 1 ? 0 : dp[i + 1]![j - 1]!;
        dp[i]![j] = inner + 2;
        emit(
          'MATCH',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          j === i + 1
            ? `s[${i}]="${s[i]}" matches s[${j}]="${s[j]}" with nothing between them, so dp[${i}][${j}] = 0 + 2 = 2.`
            : `s[${i}]="${s[i]}" matches s[${j}]="${s[j]}": wrap them around the inner span, whose best dp[${i + 1}][${j - 1}] = ${inner} was saved in prev, so dp[${i}][${j}] = ${inner} + 2 = ${dp[i]![j]}.`,
          { cur: [i, j] },
        );
      } else {
        const dropLeft = dp[i + 1]![j]!;
        const dropRight = dp[i]![j - 1]!;
        dp[i]![j] = Math.max(dropLeft, dropRight);
        emit(
          'SKIP',
          `dp[${i}][${j}]=${dp[i]![j]}`,
          `s[${i}]="${s[i]}" ≠ s[${j}]="${s[j]}": one end must go. Dropping the left leaves dp[${i + 1}][${j}] = ${dropLeft} (still in dp[j]); dropping the right leaves dp[${i}][${j - 1}] = ${dropRight} (dp[j−1]), so ${dropRight > dropLeft ? 'dp[j] takes dp[j−1]' : 'dp[j] keeps its value'}: dp[${i}][${j}] = ${dp[i]![j]}.`,
          { cur: [i, j] },
        );
      }
    }
  }

  const lps = n > 0 ? dp[0]![n - 1]! : 0;
  const removals = n - lps;
  const ok = removals <= k;
  emit(
    'DONE',
    ok ? `true (${removals} ≤ ${k})` : `false (${removals} > ${k})`,
    `LPS("${s}") = dp[0][${n - 1}] = ${lps}, so the fewest deletions that leave a palindrome is n − LPS = ${n} − ${lps} = ${removals}. Since ${removals} ${ok ? '≤' : '>'} k = ${k}, "${s}" is ${ok ? '' : 'not '}a ${k}-palindrome → ${ok ? 'true' : 'false'}.`,
    { cur: n > 0 ? [0, n - 1] : null, done: true },
    ok ? 'good' : 'bad',
  );
  return frames;
}

function sourcesFor(st: VP3State): DpCoord[] {
  if (!st.cur) return [];
  const [i, j] = st.cur;
  if (i === j) return [];
  if (st.s[i] === st.s[j]) return i + 1 <= j - 1 ? [[i + 1, j - 1]] : [];
  return [
    [i + 1, j],
    [i, j - 1],
  ];
}

function View({ frame, previousFrame }: PluginViewProps<VP3State>) {
  const st = frame.state;
  const n = st.s.length;
  const cells = shownGrid(st.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const lpsReady = n > 0 && st.dp[0]![n - 1]! >= 0;
  const lps = lpsReady ? st.dp[0]![n - 1] : null;
  const removals = lps === null ? null : n - lps!;
  const ok = removals !== null && removals <= st.k;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  const match = i >= 0 && j >= 0 && st.s[i] === st.s[j];
  const story = st.done
    ? `${ok ? 'true' : 'false'} (${removals} ${ok ? '≤' : '>'} ${st.k})`
    : i === j
      ? `dp[${i}][${j}] = 1`
      : i >= 0 && match
        ? `dp[${i}][${j}] = inner + 2`
        : i >= 0
          ? `dp[${i}][${j}] = max(drop L, drop R)`
          : `"${st.s}", k=${st.k}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, st.done)}
      story={story}
      meta={[
        { k: 'k', v: String(st.k) },
        { k: 'cuts', v: removals == null ? '…' : String(removals) },
        {
          k: 'ok',
          v: removals == null ? '…' : ok ? 'true' : 'false',
          ...(st.done ? { tone: ok ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={st.s.split('')}
        colHeads={st.s.split('')}
        active={st.cur}
        sources={sourcesFor(st)}
        prev={prev}
        done={st.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<VP3State>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const n = st.s.length;
  const lpsReady = n > 0 && st.dp[0]![n - 1]! >= 0;
  const lps = lpsReady ? st.dp[0]![n - 1] : null;
  const removals = lps === null ? null : n - lps!;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  const sub = i >= 0 && j >= 0 ? st.s.slice(i, j + 1) : '—';
  return (
    <VizInspector>
      <VizStatRow k="s" v={st.s} />
      <VizStatRow k="k" v={st.k} />
      <VizStatRow k="n" v={n} />
      <VizStatRow k="cell" v={st.cur ? `dp[${i}][${j}]` : '—'} />
      <VizStatRow k="substring" v={st.cur ? `"${sub}"` : '—'} />
      <VizStatRow k="LPS" v={lps === null ? '…filling' : lps} />
      <VizStatRow k="n − LPS" v={removals === null ? '—' : removals} />
      <VizStatRow
        k="answer"
        v={removals === null ? '…filling' : removals <= st.k ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-85-valid-palindrome-iii';
export const title = 'Valid Palindrome III';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'abcdeca-2', label: 's = "abcdeca", k = 2', value: { s: 'abcdeca', k: 2 } },
    { id: 'abbababa-1', label: 's = "abbababa", k = 1', value: { s: 'abbababa', k: 1 } },
    {
      id: 'abcdeca-1',
      label: 's = "abcdeca", k = 1 (budget too small)',
      value: { s: 'abcdeca', k: 1 },
      hint: 'Expected false: the longest palindromic subsequence is still 5 (acdca), so 7 − 5 = 2 deletions are needed and a budget of 1 cannot pay for them.',
    },
  ] satisfies SampleInput<VP3Input>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as VP3State | undefined;
    if (!st || st.s.length === 0) return { ok: true, label: 'true' };
    const n = st.s.length;
    const removals = n - st.dp[0]![n - 1]!;
    const ok = removals <= st.k;
    return { ok, label: ok ? `true (${removals} ≤ ${st.k})` : `false (${removals} > ${st.k})` };
  },
};
