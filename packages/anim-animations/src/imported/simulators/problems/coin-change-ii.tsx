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
  Choice,
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  shownGrid,
  useReplacedGrid,
} from './dp-canvas';

interface CoinIIInput {
  coins: number[];
  amount: number;
}

interface CoinIIState {
  coins: number[];
  amount: number;
  dp: number[][]; // (n+1) × (amount+1); -1 = not yet filled
  cur: [number, number] | null; // [i, a] in dp coords
  coinRow: number | null; // row whose coin loop just started (the array carried down)
  answer: number | null; // set by the return (also covers the n == 0 guard)
  done: boolean;
}

const waysLabel = (count: number) => `${count} ${count === 1 ? 'way' : 'ways'}`;

function record({ coins, amount }: CoinIIInput): Frame<CoinIIState>[] {
  const n = coins.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(amount + 1).fill(-1),
  );
  const { emit, frames } = createRecorder<CoinIIState>(() => ({
    coins: coins,
    amount: amount,
    dp: dp.map((r) => r.slice()),
    cur: null,
    coinRow: null,
    answer: null,
    done: false,
  }));

  if (amount === 0) {
    emit(
      'INIT',
      `${n} ${n === 1 ? 'coin' : 'coins'}, amount 0`,
      'Guard first: amount n = 0, so the code returns before building any table — choosing no coins is the one way to make 0.',
      { cur: null },
    );
    emit(
      'DONE',
      waysLabel(1),
      'Return 1: there is exactly 1 way to make amount 0, the empty selection.',
      { cur: null, answer: 1, done: true },
      'good',
    );
    return frames;
  }

  // Row r of the board = the 1-D dp array after the first r coins.
  for (let a = 0; a <= amount; a++) dp[0]![a] = 0;
  emit(
    'INIT',
    `${n} ${n === 1 ? 'coin' : 'coins'}, amount ${amount}`,
    `dp[a] counts the ways to make amount a. dp starts as ${amount + 1} zeros. Each row of the board is that one array after one more coin is processed.`,
    { cur: null },
  );

  dp[0]![0] = 1;
  emit(
    'BASE',
    'dp[0]=1',
    'dp[0] = 1: there is exactly 1 way to make amount 0 — pick no coins. Every other amount has 0 ways before any coin is used.',
    { cur: [0, 0] },
  );

  for (let i = 1; i <= n; i++) {
    const coin = coins[i - 1]!;
    dp[i] = dp[i - 1]!.slice();
    emit(
      'COIN',
      `coin ${coin}`,
      coin <= amount
        ? `Next coin ${coin}. The array carries over: each dp[a] still counts the ways without coin ${coin}. The inner loop starts at amount ${coin}; smaller amounts stay as they are.`
        : `Next coin ${coin}. It is bigger than amount ${amount}, so the inner loop (from ${coin} to ${amount}) never runs and the array stays the same.`,
      { cur: null, coinRow: i },
    );
    for (let a = coin; a <= amount; a++) {
      const skip = dp[i]![a]!;
      const use = dp[i]![a - coin]!;
      dp[i]![a] = skip + use;
      emit(
        'FILL',
        `dp[${a}]=${dp[i]![a]}`,
        `dp[${a}] += dp[${a - coin}]: ${waysLabel(skip)} without coin ${coin}, plus ${waysLabel(use)} to make ${a - coin} and add one more ${coin}. dp[${a}] = ${skip} + ${use} = ${dp[i]![a]}.`,
        { cur: [i, a] },
      );
    }
  }

  const ans = dp[n]![amount]!;
  emit(
    'DONE',
    waysLabel(ans),
    `Every coin is processed. Return dp[${amount}] = ${ans}: there ${ans === 1 ? 'is' : 'are'} ${waysLabel(ans)} to make amount ${amount}.`,
    { cur: [n, amount], answer: ans, done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<CoinIIState>) {
  const s = frame.state;
  const cells = shownGrid(s.dp);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.dp) : null);
  const i = s.cur ? s.cur[0] : -1;
  const a = s.cur ? s.cur[1] : -1;
  const coin = i >= 1 ? s.coins[i - 1] : null;
  const skip =
    i >= 1 && a >= 0 && s.dp[i - 1]?.[a] !== undefined && s.dp[i - 1]![a]! >= 0
      ? s.dp[i - 1]![a]
      : null;
  const use =
    i >= 1 &&
    coin !== null &&
    coin <= a &&
    s.dp[i]?.[a - coin] !== undefined &&
    s.dp[i]![a - coin]! >= 0
      ? s.dp[i]![a - coin]
      : null;
  const filling = frame.move.type === 'FILL';
  const sources: DpCoord[] = [];
  if (filling && i >= 1) sources.push([i - 1, a]);
  if (filling && i >= 1 && coin !== null && coin <= a) sources.push([i, a - coin]);
  const ans = s.answer;
  const rowCoin = s.coinRow !== null ? s.coins[s.coinRow - 1] : null;
  const story = s.done
    ? waysLabel(ans ?? 0)
    : filling && coin !== null
      ? `dp[${a}] += dp[${a - coin}]`
      : rowCoin != null
        ? `coin ${rowCoin}: carry the array`
        : i >= 0
          ? `dp[${a}] = ${cells[i]![a]}`
          : `{${s.coins.join(', ')}} → ${s.amount}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'coin', v: (coin ?? rowCoin) == null ? '—' : String(coin ?? rowCoin) },
        { k: 'a', v: a >= 0 ? String(a) : '—' },
        {
          k: 'ways',
          v: ans == null ? '…' : String(ans),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['∅', ...s.coins.map((value) => `c${value}`)]}
        colHeads={Array.from({ length: s.amount + 1 }, (_, amount) => amount)}
        corner="c\\a"
        active={s.cur}
        sources={sources}
        prev={prev}
        done={s.done}
      />
      <Choice
        options={[
          {
            id: 'skip',
            label: 'without',
            value: filling && skip != null ? String(skip) : '—',
            picked: filling,
          },
          {
            id: 'use',
            label: '+ dp[a−c]',
            value: filling && use != null ? String(use) : '—',
            picked: filling,
          },
        ]}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<CoinIIState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number, a: number) => {
    const v = s.dp[i]?.[a];
    return i >= 0 && a >= 0 && v !== undefined && v >= 0 ? v : '—';
  };
  const i = s.cur ? s.cur[0] : -1;
  const a = s.cur ? s.cur[1] : -1;
  const coin = i >= 1 ? s.coins[i - 1] : null;
  return (
    <VizInspector>
      <VizStatRow k="amount a" v={s.cur ? a : '—'} />
      <VizStatRow k="coin" v={coin ?? '—'} />
      <VizStatRow k="dp[a] before (without coin)" v={i >= 1 ? cell(i - 1, a) : '—'} />
      <VizStatRow
        k="dp[a−coin]"
        v={i >= 1 && coin !== null && coin! <= a ? cell(i, a - coin!) : '—'}
      />
      <VizStatRow k="answer" v={s.answer !== null ? waysLabel(s.answer) : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-60-coin-change-ii';
export const title = 'Coin Change II';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'c125', label: 'coins {1,2,5}, amount 5', value: { coins: [1, 2, 5], amount: 5 } },
    { id: 'c2', label: 'coins {2}, amount 3 (0 ways)', value: { coins: [2], amount: 3 } },
    {
      id: 'c0',
      label: 'coins {1,2,5}, amount 0 (1 way)',
      value: { coins: [1, 2, 5], amount: 0 },
      hint: 'Expected 1, not 0: choosing no coins is the one way to make amount 0, and that seed dp[0] = 1 is what every other count grows from.',
    },
  ] satisfies SampleInput<CoinIIInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CoinIIState | undefined;
    return { ok: true, label: waysLabel(s?.answer ?? 0) };
  },
};
