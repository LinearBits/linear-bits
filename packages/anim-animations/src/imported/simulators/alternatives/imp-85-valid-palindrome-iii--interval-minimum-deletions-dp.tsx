import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import {
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  shownGrid,
  useReplacedGrid,
} from '../problems/dp-canvas';

interface VP3Input {
  s: string;
  k: number;
}

interface DelState {
  s: string;
  k: number;
  /** deletions[left][right] = fewest deletions that make s[left..right] a palindrome; -1 = not filled (upper triangle). */
  dp: number[][];
  cur: DpCoord | null;
  sources: DpCoord[];
  length: number | null;
  done: boolean;
}

function record({ s, k }: VP3Input): Frame<DelState>[] {
  const n = s.length;
  const dp: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (j === i ? 0 : -1)),
  );
  const val = (i: number, j: number) => (j < i ? 0 : dp[i]![j]!);
  let cur: DpCoord | null = null;
  let sources: DpCoord[] = [];
  let length: number | null = null;
  let done = false;
  const { emit, frames } = createRecorder<DelState>(() => ({
    s,
    k,
    dp: dp.map((row) => row.slice()),
    cur,
    sources: sources.slice(),
    length,
    done,
  }));

  emit(
    'INIT',
    `s="${s}", k=${k}`,
    `Interval DP: deletions[left][right] = fewest deletions that turn s[left..right] into a palindrome. Allocate the ${n} × ${n} table of zeros; one character (the diagonal) already needs 0.`,
    {},
  );

  for (let len = 2; len <= n; len++) {
    length = len;
    for (let left = 0; left + len <= n; left++) {
      const right = left + len - 1;
      cur = [left, right];
      const span = `"${s.slice(left, right + 1)}"`;
      if (s[left] === s[right]) {
        const inner = val(left + 1, right - 1);
        dp[left]![right] = inner;
        sources = len > 2 ? [[left + 1, right - 1]] : [];
        emit(
          'MATCH',
          `del[${left}][${right}]=${inner}`,
          len === 2
            ? `${span}: s[${left}] = s[${right}] = '${s[left]}' with nothing between, so deletions[${left}][${right}] = 0.`
            : `${span}: both ends are '${s[left]}', so keep them and pay only for the inside: deletions[${left}][${right}] = deletions[${left + 1}][${right - 1}] = ${inner}.`,
          {},
        );
      } else {
        const removeLeft = val(left + 1, right);
        const removeRight = val(left, right - 1);
        const takeLeft = removeLeft < removeRight;
        dp[left]![right] = (takeLeft ? removeLeft : removeRight) + 1;
        sources = [
          [left + 1, right],
          [left, right - 1],
        ];
        emit(
          'MISS',
          `del[${left}][${right}]=${dp[left]![right]}`,
          `${span}: '${s[left]}' ≠ '${s[right]}', so one end goes. Delete left → ${removeLeft} more, delete right → ${removeRight} more. ${takeLeft ? 'Delete the left end' : removeLeft === removeRight ? 'A tie, so delete the right end' : 'Delete the right end'}: ${takeLeft ? removeLeft : removeRight} + 1 = ${dp[left]![right]}.`,
          {},
        );
      }
    }
  }

  const need = n === 0 ? 0 : dp[0]![n - 1]!;
  const ok = n === 0 || need <= k;
  cur = n > 0 ? [0, n - 1] : null;
  sources = [];
  length = null;
  done = true;
  emit(
    'DONE',
    ok ? `true (${need} ≤ ${k})` : `false (${need} > ${k})`,
    `deletions[0][${n - 1}] = ${need}: "${s}" needs ${need} ${need === 1 ? 'deletion' : 'deletions'} to become a palindrome. ${need} ${ok ? '≤' : '>'} k = ${k}, so the answer is ${ok ? 'true' : 'false'}.`,
    {},
    ok ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<DelState>) {
  const st = frame.state;
  const n = st.s.length;
  const cells = shownGrid(st.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const need = n > 0 && st.dp[0]![n - 1]! >= 0 ? st.dp[0]![n - 1]! : null;
  const ok = need !== null && need <= st.k;
  const filled = st.dp.reduce((acc, row) => acc + row.filter((v) => v >= 0).length, 0);
  const story = st.done
    ? `${ok ? 'true' : 'false'} (${need} ${ok ? '≤' : '>'} ${st.k})`
    : st.cur
      ? st.s[st.cur[0]] === st.s[st.cur[1]]
        ? `del[${st.cur[0]}][${st.cur[1]}] = inside`
        : `del[${st.cur[0]}][${st.cur[1]}] = 1 + min`
      : `"${st.s}", k=${st.k}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, st.done)}
      story={story}
      meta={[
        { k: 'k', v: String(st.k) },
        { k: 'length', v: st.length === null ? '—' : String(st.length) },
        { k: 'cells', v: `${filled}/${(n * (n + 1)) / 2}` },
        {
          k: 'ok',
          v: need === null ? '…' : ok ? 'true' : 'false',
          ...(st.done ? { tone: ok ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={st.s.split('')}
        colHeads={st.s.split('')}
        active={st.cur}
        sources={st.sources}
        prev={prev}
        done={st.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DelState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const n = st.s.length;
  const need = n > 0 && st.dp[0]![n - 1]! >= 0 ? st.dp[0]![n - 1]! : null;
  return (
    <VizInspector>
      <VizStatRow k="s" v={st.s} />
      <VizStatRow k="k" v={st.k} />
      <VizStatRow k="interval" v={st.cur ? `[${st.cur[0]}, ${st.cur[1]}]` : '—'} />
      <VizStatRow k="substring" v={st.cur ? `"${st.s.slice(st.cur[0], st.cur[1] + 1)}"` : '—'} />
      <VizStatRow k="deletions" v={st.cur ? st.dp[st.cur[0]]![st.cur[1]]! : '—'} />
      <VizStatRow k="answer" v={need === null ? '…filling' : need <= st.k ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-85-valid-palindrome-iii';
export const approachId = 'interval-minimum-deletions-dp';

export const simulator: AlternativeSimulator = {
  time: 'O(N²)',
  space: 'O(N²)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as DelState | undefined;
    if (!st || st.s.length === 0) return { ok: true, label: 'true' };
    const n = st.s.length;
    const need = st.dp[0]![n - 1]!;
    const ok = need <= st.k;
    return { ok, label: ok ? `true (${need} ≤ ${st.k})` : `false (${need} > ${st.k})` };
  },
};
