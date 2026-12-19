import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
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

interface CoinInput {
  coins: number[];
  amount: number;
}

interface CoinState {
  coins: number[];
  amount: number;
  dp: number[]; // Infinity = unreachable
  a: number | null;
  from: number | null;
  coin: number | null;
  done: boolean;
}

const INF = Infinity;

const coinsLabel = (count: number) => `${count} ${count === 1 ? 'coin' : 'coins'}`;

function record({ coins, amount }: CoinInput): Frame<CoinState>[] {
  const dp = new Array<number>(amount + 1).fill(0);

  const { emit, frames } = createRecorder<CoinState>(() => ({
    coins,
    amount,
    dp: dp.slice(),
    a: null,
    from: null,
    coin: null,
    done: false,
  }));

  const snap = (
    type: string,
    note: string,
    caption: string,
    a: number | null,
    from: number | null,
    coin: number | null,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { a, from, coin, done: type === 'DONE' }, tone);

  snap(
    'INIT',
    `amount=${amount}`,
    `dp[a] will hold the fewest coins that make amount a. dp starts as ${amount + 1} ${amount === 0 ? 'zero' : 'zeros'}, and dp[0] = 0 is already right: 0 coins make amount 0.`,
    0,
    null,
    null,
  );

  if (amount >= 1) {
    for (let i = 1; i <= amount; i++) dp[i] = INF;
    snap(
      'BASE',
      `dp[1..${amount}]=∞`,
      `Mark every amount from 1 to ${amount} as ∞ (the code's inf): none of them is reachable until a coin lands on it.`,
      null,
      null,
      null,
    );
  }

  for (let a = 1; a <= amount; a++) {
    let best = INF;
    let bestFrom: number | null = null;
    let bestCoin: number | null = null;
    const tries: string[] = [];
    for (const c of coins) {
      if (c > a) {
        tries.push(`${c} > ${a}`);
        continue;
      }
      tries.push(dp[a - c] === INF ? `dp[${a - c}] = ∞` : `dp[${a - c}]+1 = ${dp[a - c]! + 1}`);
      if (dp[a - c]! + 1 < best) {
        best = dp[a - c]! + 1;
        bestFrom = a - c;
        bestCoin = c;
      }
    }
    dp[a] = best;
    const reach = best === INF;
    snap(
      reach ? 'UNREACHABLE' : 'FILL',
      reach ? `dp[${a}]=∞` : `dp[${a}]=${best}`,
      reach
        ? `Amount ${a}: every coin fails (${tries.join(', ')}), so dp[${a}] stays ∞ — amount ${a} cannot be made yet.`
        : `Amount ${a}: try each coin (${tries.join(', ')}). The smallest comes from the ${bestCoin}-coin, so dp[${a}] = dp[${bestFrom}] + 1 = ${best}.`,
      a,
      bestFrom,
      bestCoin,
    );
  }

  const answer = dp[amount] === INF ? -1 : dp[amount];
  snap(
    'DONE',
    answer! < 0 ? 'no solution' : coinsLabel(answer!),
    answer! < 0
      ? `dp[${amount}] is still ∞: amount ${amount} can't be formed from {${coins.join(', ')}}, so return -1.`
      : `dp[${amount}] = ${answer} is not ∞, so return it: the fewest coins that make ${amount} is ${answer}.`,
    amount,
    null,
    null,
    answer! < 0 ? 'bad' : 'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === INF ? '∞' : value));
}

function View({ frame, previousFrame }: PluginViewProps<CoinState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const reachable = s.dp[s.amount] !== INF;
  const story = s.done
    ? reachable
      ? `${coinsLabel(s.dp[s.amount]!)}`
      : 'no solution'
    : s.a !== null && s.from !== null
      ? `dp[${s.a}] = dp[${s.from}] + 1`
      : s.a !== null
        ? `dp[${s.a}] = ${values[s.a]}`
        : `{${s.coins.join(', ')}} → ${s.amount}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'a', v: s.a == null ? '—' : String(s.a) },
        { k: 'coin', v: s.coin == null ? '—' : String(s.coin) },
        {
          k: 'fewest',
          v: reachable ? String(s.dp[s.amount]) : s.done ? '−1' : '…',
          ...(s.done ? { tone: reachable ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Track n={s.dp.length}>
        <Cells n={s.dp.length}>
          {values.map((value, index) => {
            const tone =
              s.done && index === s.amount
                ? reachable
                  ? 'is-good'
                  : 'is-bad'
                : s.a === index
                  ? 'is-now'
                  : s.from === index
                    ? 'is-pick'
                    : value === '∞'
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
        <Hopper at={s.a} label="a" />
        <Hopper
          at={s.from}
          label={s.coin == null ? 'from' : `a−${s.coin}`}
          tone="good"
          side="left"
        />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<CoinState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number) => (i >= 0 && i < s.dp.length ? (s.dp[i] === INF ? '∞' : s.dp[i]) : '—');
  const known = s.dp[s.amount] !== INF || s.done;
  return (
    <VizInspector>
      <VizStatRow k="coins" v={`{${s.coins.join(', ')}}`} />
      <VizStatRow k="amount a" v={s.a ?? '—'} />
      <VizStatRow k="winning coin" v={s.coin ?? '—'} />
      <VizStatRow k="dp[a−coin]" v={s.from !== null ? cell(s.from) : '—'} />
      <VizStatRow k="dp[a]" v={s.a !== null ? cell(s.a) : '—'} />
      <VizStatRow
        k="answer"
        v={known ? (s.dp[s.amount] === INF ? '−1' : coinsLabel(s.dp[s.amount]!)) : '…filling'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-59-coin-change';
export const title = 'Coin Change';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'c134', label: 'coins {1,3,4}, amount 6', value: { coins: [1, 3, 4], amount: 6 } },
    { id: 'c25', label: 'coins {2}, amount 3 (no solution)', value: { coins: [2], amount: 3 } },
    {
      id: 'c0',
      label: 'coins {1,2,5}, amount 0',
      value: { coins: [1, 2, 5], amount: 0 },
      hint: 'Expected 0: amount 0 is the seed cell dp[0] = 0, so no coin is needed; it is not the −1 of an impossible amount.',
    },
  ] satisfies SampleInput<CoinInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as CoinState) ?? null;
    const v = s ? s.dp[s.amount] : INF;
    return v === INF ? { ok: false, label: 'no solution' } : { ok: true, label: coinsLabel(v!) };
  },
};
