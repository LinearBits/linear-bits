import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface StocksInput {
  prices: number[];
}

interface PairsState {
  prices: number[];
  buy: number | null;
  sell: number | null;
  /** prices[sell] - prices[buy] for the pair on this frame. */
  diff: number | null;
  best: number;
  bestBuy: number | null;
  bestSell: number | null;
  /** Buy/sell pairs compared so far — the work a single pass avoids. */
  checks: number;
  done: boolean;
}

function record({ prices }: StocksInput): Frame<PairsState>[] {
  const n = prices.length;
  let best = 0;
  let bestBuy: number | null = null;
  let bestSell: number | null = null;
  let checks = 0;
  const { emit, frames } = createPrepRecorder<PairsState>(() => ({
    prices,
    buy: null,
    sell: null,
    diff: null,
    best,
    bestBuy,
    bestSell,
    checks,
    done: false,
  }));

  emit(
    'INIT',
    'best=0',
    `Brute force: try every buy day with every later sell day and keep the largest gain. Start best at 0 (no trade). ${n} days means n·(n−1)/2 = ${(n * (n - 1)) / 2} pairs to compare.`,
    {},
  );

  for (let buy = 0; buy < n; buy++) {
    emit(
      'BUY',
      `buy=${buy}`,
      buy + 1 < n
        ? `Buy on day ${buy} at ${prices[buy]}. Now try selling on every later day, starting at day ${buy + 1}.`
        : `Day ${buy} is the last day — there is no later day to sell on, so this buy has no pairs.`,
      { buy },
    );
    for (let sell = buy + 1; sell < n; sell++) {
      const diff = prices[sell]! - prices[buy]!;
      checks += 1;
      if (diff > best) {
        const prev = best;
        best = diff;
        bestBuy = buy;
        bestSell = sell;
        emit(
          'BEST',
          `best=${best}`,
          `Sell day ${sell}: ${prices[sell]} − ${prices[buy]} = ${diff}, more than best = ${prev}. Set best = ${best} (buy day ${buy}, sell day ${sell}).`,
          { buy, sell, diff },
          'good',
        );
      } else {
        emit(
          'CHECK',
          `${diff}≤${best}`,
          `Sell day ${sell}: ${prices[sell]} − ${prices[buy]} = ${diff}, not more than best = ${best}. Keep best${sell + 1 < n ? ` and try sell day ${sell + 1}` : '; that was the last sell day for this buy'}.`,
          { buy, sell, diff },
        );
      }
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    best > 0
      ? `All ${checks} pairs are compared. The largest gain is buying day ${bestBuy} at ${prices[bestBuy!]} and selling day ${bestSell} at ${prices[bestSell!]}: return ${best}.`
      : `All ${checks} pairs are compared and no later price beats an earlier one, so best stays 0. Return 0.`,
    { done: true },
    best > 0 ? 'good' : 'bad',
  );

  return frames;
}

const STEPS = [
  { id: 'buy', label: 'Buy' },
  { id: 'sell', label: 'Sell' },
  { id: 'best', label: 'Profit' },
] as const;

function View({ frame }: PluginViewProps<PairsState>) {
  const s = frame.state;
  const max = Math.max(1, ...s.prices);
  const step = s.done ? 2 : s.sell !== null ? 1 : 0;
  const story = s.done
    ? s.best > 0
      ? `profit ${s.best}`
      : 'no gain'
    : s.buy === null
      ? 'every pair'
      : s.sell !== null
        ? `${s.prices[s.sell]} − ${s.prices[s.buy]} = ${s.diff}`
        : `buy day ${s.buy} · ${s.prices[s.buy]}`;
  return (
    <ArrayCanvas
      steps={STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'buy', v: s.buy == null ? '—' : String(s.prices[s.buy]) },
        { k: 'here', v: s.diff == null ? '—' : String(s.diff) },
        {
          k: 'best',
          v: String(s.best),
          ...(s.done ? { tone: s.best > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
        { k: 'pairs', v: String(s.checks) },
      ]}
    >
      <Track n={s.prices.length}>
        <div
          className="ac-bars"
          style={{ ['--n' as string]: s.prices.length, ['--max' as string]: max }}
        >
          {s.prices.map((price, index) => {
            const answer = s.done && (index === s.bestBuy || index === s.bestSell);
            // Buy days left of the current one have been paired with every later day.
            const spent = !s.done && s.buy !== null && index < s.buy;
            const tone = answer
              ? 'is-good'
              : s.done
                ? 'is-dim'
                : index === s.sell
                  ? 'is-now'
                  : index === s.buy
                    ? 'is-window'
                    : spent
                      ? 'is-dim'
                      : '';
            return (
              <div key={index} className={`ac-col ${tone}`}>
                <div className="shaft">
                  <b style={{ height: `${(price / max) * 100}%` }} />
                </div>
                <small>{price}</small>
              </div>
            );
          })}
        </div>
        <Hopper at={s.done ? s.bestSell : s.sell} label="sell" />
        <Hopper at={s.done ? s.bestBuy : s.buy} label="buy" tone="good" side="left" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PairsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="buy day" v={s.buy ?? '—'} />
      <VizStatRow k="sell day" v={s.sell ?? '—'} />
      <VizStatRow k="sell − buy" v={s.diff ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best trade"
        v={
          s.bestBuy !== null && s.bestSell !== null ? `buy ${s.bestBuy} → sell ${s.bestSell}` : '—'
        }
      />
      <VizStatRow k="pairs checked" v={s.checks} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-profit-selling-stocks';
export const approachId = 'brute-force-pairs';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PairsState | undefined;
    const best = s?.best ?? 0;
    return { ok: best > 0, label: `max profit ${best}` };
  },
};
