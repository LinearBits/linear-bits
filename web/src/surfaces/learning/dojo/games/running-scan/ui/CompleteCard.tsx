import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { referenceAnswer } from '../engine/carry';
import { useRunningScanGame } from '../RunningScanGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean single pass!',
  2: 'Solid running scan',
  1: 'Level complete',
};

/** Under three stars: the one habit that saves a refused key on this loop. */
const TIP = {
  stock:
    'Three stars means no refused keys: compare p with minP first, then p − minP with best — only one of them can move.',
  product:
    'Three stars means no refused keys: swap on every negative before anything else, then weigh hi × v against v alone.',
  reach:
    'Three stars means no refused keys — and no extra steps: answer y the moment reach covers the last index.',
} as const;

export function CompleteCard() {
  const game = useRunningScanGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const n = level.nums.length;
  const brute = referenceAnswer(level);
  const pairs = (n * (n - 1)) / 2;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={<>{TIP[level.mode]}</>}
      finale={<>Dojo complete — the one-pass carry is yours now!</>}
    >
      {level.mode === 'stock' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {state.trade
            ? `Buy on day ${state.trade.buy}, sell on day ${state.trade.sell}: profit ${state.best}.`
            : 'No day beat an earlier one, so the best trade is no trade: 0.'}{' '}
          Checking every one of the {countLabel(pairs, 'buy–sell pair')} also gives {String(brute)}—
          the walk read each price once and kept two numbers.
        </p>
      ) : level.mode === 'product' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The best run is nums[{state.bestSpan.lo}..{state.bestSpan.hi}] with product {state.best}.
          Multiplying out all {countLabel((n * (n + 1)) / 2, 'subarray')} gives {String(brute)} too
          — carrying lo beside hi is what lets one pass survive the negatives.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {state.verdict
            ? `reach = ${state.reach} covers index ${n - 1}, so the last index is reachable${state.i < n ? ` — and the last ${countLabel(n - state.i, 'cell')} never had to be read` : ''}.`
            : `i = ${state.i} walked past reach = ${state.reach}: nothing behind it jumps further, so index ${n - 1} is out of reach.`}{' '}
          A search over every jump agrees: {String(brute)}.
        </p>
      )}
    </DojoGameOutcome>
  );
}
