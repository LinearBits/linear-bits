import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { itemLabel, useSackGame } from '../KnapsackGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect sweep!',
  2: 'Solid knapsack',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSackGame();
  if (!game.complete) return null;

  const { level, state, packed, actions } = game;
  const final = state.dp[level.capacity]!;
  const once = level.mode === 'once';
  const gridCells = (level.items.length + 1) * (level.capacity + 1);
  // The order example has to name coins this board actually stocks.
  const pair = level.items
    .map((item) => item.weight)
    .sort((a, b) => a - b)
    .slice(0, 2);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: point each sweep the way its mode demands, write only
          where the recurrence changes the cell, and skip where it cannot.
        </>
      }
      finale={<>Dojo complete — the one-row knapsack sweep is yours now!</>}
    >
      {once ? (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            dp[{level.capacity}] = {final}: the sack holds{' '}
            {packed.length === 0
              ? 'nothing'
              : packed.map((index) => itemLabel(level, level.items[index]!)).join(' + ')}
            , each item at most once.
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            One row of {countLabel(level.capacity + 1, 'cell')} is all the best value needed: every
            item only ever read the row as it stood before it, which the right-to-left sweep
            guarantees. Naming which items are in the sack is what the {gridCells}-cell dp[i][w]
            table — the per-item rows this board kept — is for; the single row alone cannot tell
            you.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            dp[{level.capacity}] = {countLabel(final, 'way')} to make {level.capacity} from {'{'}
            {level.items.map((item) => item.weight).join(', ')}
            {'}'}, coins reused freely.
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            Coin-outer is what made those combinations rather than orderings: every way was built in
            one coin order, so {pair[0]} + {pair[1]} and {pair[1]} + {pair[0]} are one way.
            Left-to-right is what let each coin be reused: every dp[w − c] was free to already count
            the coin being added.
          </p>
        </>
      )}
    </DojoGameOutcome>
  );
}
