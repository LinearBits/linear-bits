import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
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
} from '../problems/dp-canvas';

interface ChainInput {
  words: string[];
}

interface PairState {
  ordered: string[];
  /** dp[k] = longest chain ending at ordered[k]; 0 = not started yet. */
  dp: number[];
  current: number | null;
  previous: number | null;
  best: number;
  pairs: number;
  verdict: 'link' | 'reject' | 'length' | null;
  done: boolean;
}

/** chainPredecessor from the Go code: can `longer` be made by inserting one letter into `shorter`? */
function chainPredecessor(shorter: string, longer: string): { ok: boolean; at: number } {
  let left = 0;
  let right = 0;
  let skipped = false;
  let at = -1;
  while (left < shorter.length && right < longer.length) {
    if (shorter[left] === longer[right]) {
      left++;
      right++;
      continue;
    }
    if (skipped) return { ok: false, at };
    skipped = true;
    at = right;
    right++;
  }
  return { ok: true, at: at < 0 ? longer.length - 1 : at };
}

function record({ words }: ChainInput): Frame<PairState>[] {
  const ordered = words.slice().sort((left, right) => left.length - right.length);
  const n = ordered.length;
  const dp = new Array<number>(n).fill(0);
  let current: number | null = null;
  let previous: number | null = null;
  let best = 1;
  let pairs = 0;
  let verdict: PairState['verdict'] = null;
  let done = false;
  const { emit, frames } = createRecorder<PairState>(() => ({
    ordered,
    dp: dp.slice(),
    current,
    previous,
    best,
    pairs,
    verdict,
    done,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Copy the words and sort them by length → [${ordered.join(', ')}], so every possible predecessor comes earlier. dp[k] = the longest chain ending at word k; best starts at 1.`,
    {},
  );

  for (let cur = 0; cur < n; cur++) {
    current = cur;
    previous = null;
    verdict = null;
    dp[cur] = 1;
    emit(
      'START',
      `dp[${cur}]=1`,
      cur === 0
        ? `"${ordered[cur]}" alone is a chain of length 1: dp[0] = 1. It is the first word, so there is nothing earlier to compare.`
        : `"${ordered[cur]}" alone is a chain of length 1: dp[${cur}] = 1. Now compare it with each of the ${cur} earlier ${cur === 1 ? 'word' : 'words'}.`,
      {},
    );
    for (let prev = 0; prev < cur; prev++) {
      previous = prev;
      const shorter = ordered[prev]!;
      const longer = ordered[cur]!;
      pairs += 1;
      if (shorter.length + 1 !== longer.length) {
        verdict = 'length';
        emit(
          'LENGTH',
          `len ${shorter.length} vs ${longer.length}`,
          `"${shorter}" has length ${shorter.length}, not ${longer.length} − 1, so it cannot be one letter short of "${longer}". Skip it.`,
          {},
        );
        continue;
      }
      const check = chainPredecessor(shorter, longer);
      if (!check.ok) {
        verdict = 'reject';
        emit(
          'REJECT',
          `"${shorter}" ✗ "${longer}"`,
          `chainPredecessor("${shorter}", "${longer}") walks both words and hits a second mismatch, so it returns false: one inserted letter cannot turn "${shorter}" into "${longer}".`,
          {},
        );
        continue;
      }
      verdict = 'link';
      const added = longer[check.at] ?? '';
      if (dp[prev]! + 1 > dp[cur]!) {
        dp[cur] = dp[prev]! + 1;
        emit(
          'EXTEND',
          `dp[${cur}]=${dp[cur]}`,
          `chainPredecessor("${shorter}", "${longer}") is true (insert "${added}"), and dp[${prev}] + 1 = ${dp[cur]} beats the old value, so dp[${cur}] = ${dp[cur]}.`,
          {},
        );
      } else {
        emit(
          'NOGAIN',
          `dp[${prev}]+1 ≤ dp[${cur}]`,
          `chainPredecessor("${shorter}", "${longer}") is true (insert "${added}"), but dp[${prev}] + 1 = ${dp[prev]! + 1} is not more than dp[${cur}] = ${dp[cur]}, so dp[${cur}] stays.`,
          {},
        );
      }
    }
    previous = null;
    verdict = null;
    if (dp[cur]! > best) {
      best = dp[cur]!;
      emit(
        'BEST',
        `best=${best}`,
        `"${ordered[cur]}" ends a chain of ${dp[cur]}, a new best: best = ${best}.`,
        {},
      );
    } else {
      emit(
        'BEST',
        `best=${best}`,
        `"${ordered[cur]}" ends a chain of ${dp[cur]}, which does not beat best = ${best}.`,
        {},
      );
    }
  }

  current = null;
  done = true;
  emit(
    'DONE',
    `chain = ${best}`,
    `Return best = ${best}, the longest string chain, after ${pairs} word ${pairs === 1 ? 'pair' : 'pairs'} compared — every earlier word is checked, not just one-letter deletions.`,
    {},
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === 0 ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<PairState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const prevTone =
    s.verdict === 'link'
      ? 'is-good'
      : s.verdict === 'reject' || s.verdict === 'length'
        ? 'is-bad'
        : 'is-pick';
  const story = s.done
    ? `chain ${s.best}`
    : s.current !== null && s.previous !== null
      ? `"${s.ordered[s.previous]}" → "${s.ordered[s.current]}"`
      : s.current !== null
        ? `dp[${s.current}] = ${s.dp[s.current]}`
        : `${s.ordered.length} words`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={type === 'START' ? 1 : dpPhase(type, s.done)}
      story={story}
      meta={[
        { k: 'w', v: s.current == null ? '—' : `"${s.ordered[s.current]}"` },
        { k: 'prev', v: s.previous == null ? '—' : `"${s.ordered[s.previous]}"` },
        { k: 'pairs', v: String(s.pairs) },
        {
          k: 'best',
          v: s.dp.some((value) => value > 0) ? String(s.best) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="word">
        <Track n={s.ordered.length}>
          <Cells n={s.ordered.length}>
            {s.ordered.map((word, index) => {
              const tone = s.current === index ? 'is-now' : s.previous === index ? prevTone : '';
              return <Cell key={index} i={index} value={word} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.current} label="w" />
          <Hopper
            at={s.previous}
            label="prev"
            tone={s.verdict === 'link' ? 'good' : 'bad'}
            side="left"
          />
        </Track>
      </Lane>
      <Lane label="dp">
        <Track n={s.dp.length}>
          <Cells n={s.dp.length}>
            {values.map((value, index) => {
              const tone =
                s.done && s.dp[index] === s.best
                  ? 'is-good'
                  : s.current === index
                    ? 'is-now'
                    : s.previous === index
                      ? prevTone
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

function Inspector({ frame }: InspectorProps<PairState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.current !== null ? `"${s.ordered[s.current]}"` : '—'} />
      <VizStatRow k="previous" v={s.previous !== null ? `"${s.ordered[s.previous]}"` : '—'} />
      <VizStatRow k="dp[current]" v={s.current !== null ? s.dp[s.current] : '—'} />
      <VizStatRow k="pairs compared" v={s.pairs} />
      <VizStatRow k="best" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'imp-68-longest-string-chain';
export const approachId = 'pairwise-predecessor-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(N²·L + N log N)',
  space: 'O(N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as PairState | undefined)?.best ?? 0;
    return { ok: true, label: `chain = ${v}` };
  },
};
