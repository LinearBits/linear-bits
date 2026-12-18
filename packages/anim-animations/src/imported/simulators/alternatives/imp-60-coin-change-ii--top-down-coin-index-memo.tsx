import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Choice, DpCanvas, DpTable, type DpCoord, useReplacedGrid } from '../problems/dp-canvas';

interface CoinIIInput {
  coins: number[];
  amount: number;
}

interface MemoState {
  coins: number[];
  amount: number;
  /** (k+1) × (amount+1): cell [index][remaining] = ways using coins[index:]; -1 = not known. Row k = no coins left. */
  grid: number[][];
  /** Open calls as [index, remaining], outermost first. */
  stack: [number, number][];
  cur: DpCoord | null;
  kids: DpCoord[];
  skip: number | null;
  use: number | null;
  calls: number;
  entries: number;
  answer: number | null;
}

const waysLabel = (count: number) => `${count} ${count === 1 ? 'way' : 'ways'}`;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function record({ coins, amount }: CoinIIInput): Frame<MemoState>[] {
  const k = coins.length;
  const grid: number[][] = Array.from({ length: k + 1 }, () =>
    new Array<number>(amount + 1).fill(-1),
  );
  const memo = new Map<string, number>();
  const stack: [number, number][] = [];
  let cur: DpCoord | null = null;
  let kids: DpCoord[] = [];
  let skip: number | null = null;
  let use: number | null = null;
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    coins,
    amount,
    grid: grid.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    kids: kids.slice(),
    skip,
    use,
    calls,
    entries: memo.size,
    answer,
  }));

  if (amount === 0) {
    emit(
      'INIT',
      `${plural(k, 'coin', 'coins')}, amount 0`,
      'Guard first: amount n = 0, so the code returns before any recursion — choosing no coins is the one way to make 0.',
      {},
    );
    answer = 1;
    emit(
      'DONE',
      waysLabel(1),
      'Return 1: there is exactly 1 way to make amount 0, the empty selection.',
      {},
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${plural(k, 'coin', 'coins')}, amount ${amount}`,
    `count(index, remaining) = ways to make remaining with coins[index:]. memo starts empty; ask count(0, ${amount}). Each call either skips coins[index] or uses one more of it.`,
    {},
  );

  const count = (index: number, remaining: number): number => {
    stack.push([index, remaining]);
    calls += 1;
    kids = [];
    skip = null;
    use = null;
    const onBoard = remaining >= 0;
    cur = onBoard ? [index, remaining] : null;
    if (remaining === 0) {
      grid[index]![0] = 1;
      emit(
        'ONE',
        `count(${index},0)=1`,
        `count(${index}, 0): remaining is 0, so the coins picked so far make the amount exactly — that is 1 way. Return 1.`,
        {},
        'good',
      );
      stack.pop();
      return 1;
    }
    if (remaining < 0 || index === k) {
      if (onBoard) grid[index]![remaining] = 0;
      emit(
        'ZERO',
        `count(${index},${remaining})=0`,
        remaining < 0
          ? `count(${index}, ${remaining}): the last coin overshot the amount (remaining < 0), so this path makes nothing. Return 0.`
          : `count(${index}, ${remaining}): no coin types are left but ${remaining} is still unpaid, so this path makes nothing. Return 0.`,
        {},
        'bad',
      );
      stack.pop();
      return 0;
    }
    const key = `${index},${remaining}`;
    const cached = memo.get(key);
    if (cached !== undefined) {
      emit(
        'HIT',
        `memo[${index},${remaining}]`,
        `count(${index}, ${remaining}) is already in memo: ${waysLabel(cached)}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return cached;
    }
    const coin = coins[index]!;
    emit(
      'CALL',
      `count(${index},${remaining})`,
      `count(${index}, ${remaining}) is not in memo. Ask skip coin ${coin}: count(${index + 1}, ${remaining}), then use one more ${coin}: count(${index}, ${remaining - coin}).`,
      {},
    );
    const skipWays = count(index + 1, remaining);
    const useWays = count(index, remaining - coin);
    const total = skipWays + useWays;
    memo.set(key, total);
    grid[index]![remaining] = total;
    cur = [index, remaining];
    kids =
      remaining - coin >= 0
        ? [
            [index + 1, remaining],
            [index, remaining - coin],
          ]
        : [[index + 1, remaining]];
    skip = skipWays;
    use = useWays;
    emit(
      'STORE',
      `memo[${index},${remaining}]=${total}`,
      `Back in count(${index}, ${remaining}): skip ${coin} gives ${skipWays}, use ${coin} gives ${useWays}. Store memo[${index},${remaining}] = ${skipWays} + ${useWays} = ${total}.`,
      {},
    );
    stack.pop();
    return total;
  };

  answer = count(0, amount);
  cur = [0, amount];
  kids = [];
  skip = null;
  use = null;
  emit(
    'DONE',
    waysLabel(answer),
    `count(0, ${amount}) returns ${answer}: there ${answer === 1 ? 'is' : 'are'} ${waysLabel(answer)} to make amount ${amount}, after ${plural(calls, 'call', 'calls')} and ${plural(memo.size, 'memo entry', 'memo entries')}.`,
    {},
    'good',
  );
  return frames;
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(grid: readonly (readonly number[])[]) {
  return grid.map((row) => row.map((value) => (value < 0 ? '·' : value)));
}

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const cells = shown(s.grid);
  const prev = useReplacedGrid(cells, previousFrame ? shown(previousFrame.state.grid) : null);
  const top = s.stack[s.stack.length - 1];
  const at = top ? `count(${top[0]}, ${top[1]})` : `count(0, ${s.amount})`;
  const step = s.answer !== null ? 2 : type === 'CALL' || type === 'INIT' ? 0 : 1;
  const story =
    s.answer !== null
      ? waysLabel(s.answer)
      : type === 'STORE' && s.cur
        ? `memo[${s.cur[0]},${s.cur[1]}] = skip + use`
        : type === 'HIT'
          ? `${at} hit`
          : at;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'memo', v: String(s.entries) },
        { k: 'depth', v: String(s.stack.length) },
        {
          k: 'ways',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...s.coins.map((value) => `c${value}`), '∅']}
        colHeads={Array.from({ length: s.amount + 1 }, (_, remaining) => remaining)}
        corner="i\r"
        active={s.cur}
        sources={s.kids}
        prev={prev}
        done={s.answer !== null}
      />
      <Choice
        options={[
          {
            id: 'skip',
            label: 'skip',
            value: s.skip === null ? '—' : String(s.skip),
            picked: s.skip !== null,
          },
          {
            id: 'use',
            label: 'use',
            value: s.use === null ? '—' : String(s.use),
            picked: s.use !== null,
          },
        ]}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.slice(-6).map((call, index, open) => (
            <i key={index} className={index === open.length - 1 ? 'is-good' : undefined}>
              ({call[0]},{call[1]})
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
  const top = s.stack[s.stack.length - 1];
  return (
    <VizInspector>
      <VizStatRow k="coins" v={`{${s.coins.join(', ')}}`} />
      <VizStatRow k="current call" v={top ? `count(${top[0]}, ${top[1]})` : '—'} />
      <VizStatRow k="open calls" v={s.stack.length} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="memo entries" v={s.entries} />
      <VizStatRow k="answer" v={s.answer === null ? '…' : waysLabel(s.answer)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-60-coin-change-ii';
export const approachId = 'top-down-coin-index-memo';

export const simulator: AlternativeSimulator = {
  time: 'O(A·C)',
  space: 'O(A·C)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: waysLabel(v) };
  },
};
