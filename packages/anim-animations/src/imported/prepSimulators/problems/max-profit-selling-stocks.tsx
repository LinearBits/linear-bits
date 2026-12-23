import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface StocksInput {
  prices: number[];
}

interface StocksState {
  prices: number[];
  i: number | null; // current day being inspected (the candidate sell day)
  minIdx: number | null; // day that currently holds the cheapest buy price
  minP: number | null; // cheapest price seen so far (Infinity rendered as null)
  profit: number | null; // p - minP for the current day, when computed
  best: number; // best profit found so far
  bestBuyIdx: number | null; // buy day behind the best profit
  bestSellIdx: number | null; // sell day behind the best profit
  done: boolean;
}

function record({ prices }: StocksInput): Frame<StocksState>[] {
  let minP = Number.POSITIVE_INFINITY;
  let minIdx: number | null = null;
  let best = 0;
  let bestBuyIdx: number | null = null;
  let bestSellIdx: number | null = null;

  const { emit, frames } = createPrepRecorder<StocksState>(() => ({
    prices,
    i: null,
    minIdx,
    minP: Number.isFinite(minP) ? minP : null,
    profit: null,
    best,
    bestBuyIdx,
    bestSellIdx,
    done: false,
  }));

  emit(
    'INIT',
    'minP=∞ best=0',
    `Max profit: buy once and sell later for the largest gain. Walk the days left to right, always remembering the cheapest buy price behind us (minP) and the best profit so far (best). Time O(n), Space O(1).`,
    {},
  );

  for (let i = 0; i < prices.length; i++) {
    const p = prices[i]!;

    if (p! < minP) {
      minP! = p;
      minIdx = i;
      emit(
        'NEW_MIN',
        `minP=${p}`,
        i === 0
          ? `Day 0 price ${p} is the first price, so it is the cheapest buy so far: minP = ${p}.`
          : `Day ${i} price ${p} is cheaper than every earlier day, so it becomes the new cheapest buy: minP = ${p}. Later sales are measured against it.`,
        { i, minIdx: i, minP: p },
      );
    } else {
      emit(
        'KEEP_MIN',
        `minP stays ${minP}`,
        `Day ${i} price ${p} is not cheaper than minP = ${minP}, so the cheapest buy is still day ${minIdx}. Consider selling here.`,
        { i },
      );
    }

    const profit = p! - minP;
    if (profit > best) {
      best = profit;
      bestBuyIdx = minIdx;
      bestSellIdx = i;
      emit(
        'NEW_BEST',
        `best=${best}`,
        `Selling on day ${i} for ${p} after buying at minP = ${minP} yields ${p} − ${minP} = ${profit}, beating the old best. best = ${best}.`,
        { i, profit, best, bestBuyIdx: minIdx, bestSellIdx: i },
        'good',
      );
    } else {
      emit(
        'NO_GAIN',
        `profit=${profit}`,
        `Selling on day ${i} gives ${p} − ${minP} = ${profit}, which does not beat best = ${best}. Keep the best as-is.`,
        { i, profit },
      );
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    best > 0
      ? `Every day is checked. The largest gain is buying day ${bestBuyIdx} and selling day ${bestSellIdx} for a profit of ${best}.`
      : `Every day is checked. Prices never rose after a low, so no profitable trade exists — best stays 0.`,
    { done: true },
    best > 0 ? 'good' : 'bad',
  );

  return frames;
}

const STOCK_STEPS = [
  { id: 'buy', label: 'Buy' },
  { id: 'sell', label: 'Sell' },
  { id: 'best', label: 'Profit' },
] as const;

function View({ frame }: PluginViewProps<StocksState>) {
  const s = frame.state;
  const max = Math.max(1, ...s.prices);
  const step = s.done ? 2 : s.profit !== null && s.profit > 0 ? 1 : 0;
  const story = s.done
    ? s.best > 0
      ? `profit ${s.best}`
      : 'no gain'
    : s.i === null
      ? 'cheapest so far'
      : s.profit !== null
        ? `${s.prices[s.i]} − ${s.minP} = ${s.profit}`
        : `day ${s.i} · ${s.prices[s.i]}`;
  return (
    <ArrayCanvas
      steps={STOCK_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'min', v: s.minP == null ? '∞' : String(s.minP) },
        { k: 'here', v: s.profit == null ? '—' : String(s.profit) },
        {
          k: 'best',
          v: String(s.best),
          ...(s.done ? { tone: s.best > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Track n={s.prices.length}>
        <div
          className="ac-bars"
          style={{ ['--n' as string]: s.prices.length, ['--max' as string]: max }}
        >
          {s.prices.map((price, index) => {
            const buy = index === s.bestBuyIdx || index === s.minIdx;
            const sell = index === s.bestSellIdx;
            // At the end only the winning trade stays lit; a later, unused low is not the answer.
            const tone = s.done
              ? sell || index === s.bestBuyIdx
                ? 'is-good'
                : ''
              : sell
                ? 'is-good'
                : index === s.i
                  ? 'is-now'
                  : buy
                    ? 'is-window'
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
        <Hopper at={s.done ? s.bestSellIdx : s.i} label={s.done ? 'sell' : 'day'} side="right" />
        <Hopper at={s.done ? s.bestBuyIdx : s.minIdx} label="buy" tone="good" side="left" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<StocksState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="day i" v={s.i ?? '—'} />
      <VizStatRow k="price[i]" v={s.i !== null ? s.prices[s.i]! : '—'} />
      <VizStatRow k="minP" v={s.minP === null ? '∞' : s.minP} />
      <VizStatRow k="buy day" v={s.minIdx ?? '—'} />
      <VizStatRow k="profit here" v={s.profit ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best trade"
        v={
          s.bestBuyIdx !== null && s.bestSellIdx !== null
            ? `buy ${s.bestBuyIdx} → sell ${s.bestSellIdx}`
            : '—'
        }
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-profit-selling-stocks';
export const title = 'Max profit selling stocks';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-arrays-max-profit-selling-stocks',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mp1', label: '[7,1,5,3,6,4]', value: { prices: [7, 1, 5, 3, 6, 4] } },
    { id: 'mp2', label: '[7,6,4,3,1]', value: { prices: [7, 6, 4, 3, 1] } },
    {
      id: 'mp3',
      label: '[3,8,1,2]',
      value: { prices: [3, 8, 1, 2] },
      hint: 'Answer 5 (buy at 3, sell at 8): the later low of 1 can only sell for 2, so buying at the overall minimum would give just 1.',
    },
  ] satisfies SampleInput<StocksInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StocksState | undefined;
    const best = s?.best ?? 0;
    return { ok: best > 0, label: `max profit ${best}` };
  },
};
