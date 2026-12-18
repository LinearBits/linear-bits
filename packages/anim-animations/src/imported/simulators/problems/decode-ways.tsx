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

interface DecodeInput {
  s: string;
}

interface DecodeState {
  s: string;
  dp: number[]; // dp[i] = ways to decode the first i chars; -1 = not filled yet
  i: number | null; // current dp index being filled
  one: number | null; // dp index used by the single-digit transition (i-1)
  two: number | null; // dp index used by the two-digit transition (i-2)
  done: boolean;
}

const EMPTY = -1;

const waysLabel = (count: number) => `${count} ${count === 1 ? 'way' : 'ways'}`;

function record({ s }: DecodeInput): Frame<DecodeState>[] {
  const n = s.length;
  const dp = new Array<number>(n + 1).fill(EMPTY);
  const { emit, frames } = createRecorder<DecodeState>(() => ({
    s: s,
    dp: dp.slice(),
    i: null,
    one: null,
    two: null,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Decode "${s}": a digit 1–9 stands alone and a pair 10–26 stands together. The code keeps only the last two prefix counts, prev = dp[i−1] and cur = dp[i], both starting at 1.`,
    { i: null, one: null, two: null },
  );

  // Empty string decodes one way (the empty decoding).
  dp[0] = 1;
  emit(
    'BASE',
    'dp[0]=1',
    `Base case: the empty prefix decodes exactly one way (decode nothing), so prev = dp[0] = 1.`,
    { i: 0, one: null, two: null },
  );

  // A leading '0' kills everything: no letter maps to 0.
  if (n === 0 || s[0] === '0') {
    dp.fill(0, 1);
    emit(
      'DONE',
      '0 ways',
      `The string starts with '0', and no letter maps to "0", so "${s}" cannot be decoded at all. The answer is 0.`,
      { i: null, one: null, two: null, done: true },
      'bad',
    );
    return frames;
  }

  dp[1] = 1;
  emit(
    'BASE',
    'dp[1]=1',
    `The first character s[0]='${s[0]}' is not '0', so it decodes one way: cur = dp[1] = 1.`,
    { i: 1, one: null, two: null },
  );

  for (let i = 2; i <= n; i++) {
    const cur = s[i - 1];
    const prevCh = s[i - 2];
    let ways = 0;
    const parts: string[] = [];
    const blocked: string[] = [];

    // Single-digit transition: s[i-1] forms a valid 1..9 letter on its own.
    if (cur !== '0') {
      ways += dp[i - 1]!;
      parts.push(`take '${cur}' alone (dp[${i - 1}] = ${dp[i - 1]})`);
    } else {
      blocked.push(`'0' alone is no letter`);
    }

    // Two-digit transition: s[i-2..i-1] forms 10..26.
    const two = Number(prevCh) * 10 + Number(cur);
    if (two >= 10 && two <= 26) {
      ways += dp[i - 2]!;
      parts.push(`pair "${prevCh}${cur}" (dp[${i - 2}] = ${dp[i - 2]})`);
    } else {
      blocked.push(
        prevCh === '0'
          ? `"${prevCh}${cur}" is no code because a code never starts with 0`
          : `"${prevCh}${cur}" is no code because ${two} > 26`,
      );
    }

    dp[i] = ways;
    const reason =
      parts.length === 0
        ? `Neither option works: ${blocked.join(' and ')}, so next stays 0 and dp[${i}] = 0. No decoding of the first ${i} chars exists.`
        : `For the first ${i} chars we can ${parts.join(' and ')}${blocked.length ? `, but ${blocked.join(' and ')}` : ''}, so next = dp[${i}] = ${ways}; then prev, cur shift forward.`;
    emit(ways === 0 ? 'DEAD' : 'FILL', `dp[${i}]=${ways}`, reason, {
      i: i,
      one: cur !== '0' ? i - 1 : null,
      two: two >= 10 && two <= 26 ? i - 2 : null,
    });
  }

  const answer = dp[n]!;
  emit(
    'DONE',
    waysLabel(answer),
    answer === 0
      ? `Every digit is read. Return cur = dp[${n}] = 0: "${s}" cannot be decoded at all.`
      : `Every digit is read. Return cur = dp[${n}] = ${answer}: "${s}" decodes in ${waysLabel(answer)}.`,
    { i: n, one: null, two: null, done: true },
    answer === 0 ? 'bad' : 'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<DecodeState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const known = s.dp[s.s.length] !== EMPTY;
  const ans = known ? s.dp[s.s.length]! : null;
  const story = s.done
    ? waysLabel(ans ?? 0)
    : s.one !== null && s.two !== null
      ? `dp[${s.i}] = dp[${s.one}] + dp[${s.two}]`
      : s.one !== null
        ? `dp[${s.i}] = dp[${s.one}]`
        : s.two !== null
          ? `dp[${s.i}] = dp[${s.two}]`
          : s.i !== null
            ? `dp[${s.i}] = ${values[s.i]}`
            : `"${s.s}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 's', v: `"${s.s}"` },
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        {
          k: 'ways',
          v: known ? String(ans) : '…',
          ...(s.done ? { tone: (ans ?? 0) > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Track n={s.dp.length}>
        <Cells n={s.dp.length}>
          {values.map((value, index) => {
            const tone =
              s.done && index === s.s.length
                ? (ans ?? 0) > 0
                  ? 'is-good'
                  : 'is-bad'
                : s.i === index
                  ? 'is-now'
                  : s.one === index || s.two === index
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
        <Hopper at={s.one} label="i−1" tone="good" side="left" />
        <Hopper at={s.two} label="i−2" tone="bad" side="right" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DecodeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number | null) =>
    i !== null && i >= 0 && i < s.dp.length ? (s.dp[i] === EMPTY ? '·' : s.dp[i]) : '—';
  const known = s.dp[s.s.length] !== EMPTY;
  return (
    <VizInspector>
      <VizStatRow k="string" v={`"${s.s}"`} />
      <VizStatRow k="i (chars)" v={s.i ?? '—'} />
      <VizStatRow k="dp[i−1] (single)" v={cell(s.one)} />
      <VizStatRow k="dp[i−2] (pair)" v={cell(s.two)} />
      <VizStatRow k="dp[i]" v={cell(s.i)} />
      <VizStatRow k="answer" v={known ? waysLabel(s.dp[s.s.length]!) : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-78-decode-ways';
export const title = 'Decode Ways';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'd226', label: 's = "226"', value: { s: '226' } },
    { id: 'd12', label: 's = "12"', value: { s: '12' } },
    {
      id: 'd106',
      label: 's = "106" (zeros)',
      value: { s: '106' },
      hint: 'Expected 1: only 10 · 6 works. A lone 0 is no letter and "06" is no code, so a check of just two ≤ 26 wrongly returns 2.',
    },
    {
      id: 'd100',
      label: 's = "100" (no decoding)',
      value: { s: '100' },
      hint: 'Expected 0: the first 0 must pair as 10, which leaves the last 0 with no partner ("00" is no code), so no decoding exists.',
    },
  ] satisfies SampleInput<DecodeInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as DecodeState) ?? null;
    const v = s ? s.dp[s.s.length] : 0;
    return v! > 0 ? { ok: true, label: waysLabel(v!) } : { ok: false, label: '0 ways' };
  },
};
