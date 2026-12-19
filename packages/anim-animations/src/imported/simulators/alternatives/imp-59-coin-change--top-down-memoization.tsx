import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Cell, Cells, DpCanvas, Hopper, Track, useReplacedValues } from '../problems/dp-canvas';

interface CoinInput {
  coins: number[];
  amount: number;
}

interface MemoState {
  coins: number[];
  amount: number;
  /** memo[a] for a = 0..amount; EMPTY = not computed, INF = unreachable. memo[0] is the base case. */
  memo: number[];
  /** Open calls (amounts), outermost first. */
  stack: number[];
  k: number | null;
  child: number | null;
  coin: number | null;
  best: number | null;
  calls: number;
  /** Final return value (-1 when unreachable). */
  answer: number | null;
}

const EMPTY = -1;
const INF = 1 << 30;
const coinsLabel = (count: number) => `${count} ${count === 1 ? 'coin' : 'coins'}`;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const show = (value: number | null) => (value === null ? '—' : value >= INF ? '∞' : String(value));

function record({ coins, amount }: CoinInput): Frame<MemoState>[] {
  const memo = new Array<number>(amount + 1).fill(EMPTY);
  const known = new Map<number, number>();
  const stack: number[] = [];
  let k: number | null = null;
  let child: number | null = null;
  let coin: number | null = null;
  let best: number | null = null;
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    coins,
    amount,
    memo: memo.slice(),
    stack: stack.slice(),
    k,
    child,
    coin,
    best,
    calls,
    answer,
  }));

  emit(
    'INIT',
    `amount=${amount}`,
    `Top-down: f(a) = fewest coins that make a. memo starts empty; ask for f(${amount}) and let it ask f(a − c) for each coin c. inf marks an amount no coin mix can make.`,
    {},
  );

  const f = (a: number): number => {
    stack.push(a);
    calls += 1;
    k = a;
    child = null;
    coin = null;
    best = null;
    if (a === 0) {
      memo[0] = 0;
      emit('BASE', 'f(0)=0', `f(0): amount 0 needs no coins — return 0.`, {});
      stack.pop();
      return 0;
    }
    const hit = known.get(a);
    if (hit !== undefined) {
      emit(
        'HIT',
        `memo[${a}]`,
        `f(${a}) is already in memo: ${show(hit)}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return hit;
    }
    let localBest = INF;
    best = localBest;
    emit(
      'ENTER',
      `f(${a})`,
      `f(${a}) is not in memo yet. Start best = inf and try each coin in {${coins.join(', ')}} as the last coin.`,
      {},
    );
    for (const c of coins) {
      k = a;
      coin = c;
      best = localBest;
      if (c > a) {
        child = null;
        emit(
          'SKIP',
          `${c} > ${a}`,
          `Coin ${c} is bigger than ${a} (${a} − ${c} < 0), so it cannot be the last coin — it gives inf and is skipped.`,
          {},
        );
        continue;
      }
      child = a - c;
      emit('TRY', `f(${a - c})`, `Try coin ${c} last: ask f(${a} − ${c}) = f(${a - c}).`, {});
      const sub = f(a - c);
      k = a;
      coin = c;
      child = a - c;
      if (sub !== INF && sub + 1 < localBest) {
        localBest = sub + 1;
        best = localBest;
        emit(
          'BETTER',
          `best=${localBest}`,
          `Back in f(${a}): f(${a - c}) = ${sub}, so coin ${c} gives ${sub} + 1 = ${localBest} — better than before, so best = ${localBest}.`,
          {},
        );
      } else {
        best = localBest;
        emit(
          'NOGAIN',
          `best=${show(localBest)}`,
          sub === INF
            ? `Back in f(${a}): f(${a - c}) is inf — ${a - c} cannot be made — so coin ${c} gives nothing. best stays ${show(localBest)}.`
            : `Back in f(${a}): coin ${c} gives ${sub} + 1 = ${sub + 1}, not better than best = ${localBest}. Keep best.`,
          {},
        );
      }
    }
    known.set(a, localBest);
    memo[a] = localBest;
    k = a;
    child = null;
    coin = null;
    best = localBest;
    emit(
      'STORE',
      `memo[${a}]=${show(localBest)}`,
      localBest === INF
        ? `Every coin failed for ${a}: store memo[${a}] = inf and return it, so later calls skip this dead end.`
        : `All coins tried for ${a}: store memo[${a}] = ${localBest} and return it.`,
      {},
    );
    stack.pop();
    return localBest;
  };

  const result = f(amount);
  answer = result === INF ? -1 : result;
  k = amount;
  child = null;
  coin = null;
  best = null;
  emit(
    'DONE',
    answer < 0 ? 'no solution' : coinsLabel(answer),
    answer < 0
      ? `f(${amount}) is inf: amount ${amount} can't be formed from {${coins.join(', ')}}, so return -1 (after ${plural(calls, 'call', 'calls')}).`
      : `f(${amount}) = ${answer}, not inf, so return it: the fewest coins that make ${amount} is ${answer} (after ${plural(calls, 'call', 'calls')}).`,
    {},
    answer < 0 ? 'bad' : 'good',
  );
  return frames;
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(memo: readonly number[]) {
  return memo.map((value) => (value === EMPTY ? '·' : value >= INF ? '∞' : value));
}

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.memo);
  const replaced = useReplacedValues(
    values,
    previousFrame ? shown(previousFrame.state.memo) : null,
  );
  const step =
    s.answer !== null
      ? 2
      : type === 'STORE' ||
          type === 'HIT' ||
          type === 'BASE' ||
          type === 'BETTER' ||
          type === 'NOGAIN'
        ? 1
        : 0;
  const story =
    s.answer !== null
      ? s.answer < 0
        ? 'no solution'
        : coinsLabel(s.answer)
      : s.k === null
        ? `f(${s.amount})`
        : type === 'STORE'
          ? `memo[${s.k}] = ${values[s.k]}`
          : type === 'HIT'
            ? `memo[${s.k}] hit`
            : s.child !== null
              ? `f(${s.k}) asks f(${s.child})`
              : `f(${s.k})`;
  const reachable = s.answer !== null && s.answer >= 0;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'depth', v: String(s.stack.length) },
        { k: 'coin', v: s.coin === null ? '—' : String(s.coin) },
        { k: 'best', v: show(s.best) },
        {
          k: 'fewest',
          v: s.answer === null ? '…' : s.answer < 0 ? '−1' : String(s.answer),
          ...(s.answer !== null ? { tone: reachable ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Track n={values.length}>
        <Cells n={values.length}>
          {values.map((value, index) => {
            const tone =
              s.answer !== null && index === s.amount
                ? reachable
                  ? 'is-good'
                  : 'is-bad'
                : index === s.k
                  ? type === 'HIT' || type === 'STORE' || type === 'BASE'
                    ? 'is-good'
                    : 'is-now'
                  : index === s.child
                    ? 'is-pick'
                    : s.stack.includes(index)
                      ? 'is-pick'
                      : value === '·'
                        ? 'is-dim'
                        : value === '∞'
                          ? 'is-bad'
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
        <Hopper at={s.k} label="a" />
        <Hopper
          at={s.child}
          label={s.coin === null ? 'a−c' : `a−${s.coin}`}
          tone="good"
          side="left"
        />
      </Track>
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.map((call, index) => (
            <i key={index} className={index === s.stack.length - 1 ? 'is-good' : undefined}>
              f({call})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="coins" v={`{${s.coins.join(', ')}}`} />
      <VizStatRow k="current call" v={s.k === null ? '—' : `f(${s.k})`} />
      <VizStatRow k="coin" v={s.coin ?? '—'} />
      <VizStatRow k="best so far" v={show(s.best)} />
      <VizStatRow k="open calls" v={s.stack.map((call) => `f(${call})`).join(' → ') || '—'} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow
        k="answer"
        v={s.answer === null ? '…' : s.answer < 0 ? '−1' : coinsLabel(s.answer)}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-59-coin-change';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(A·C)',
  space: 'O(A)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? -1;
    return v < 0 ? { ok: false, label: 'no solution' } : { ok: true, label: coinsLabel(v) };
  },
};
