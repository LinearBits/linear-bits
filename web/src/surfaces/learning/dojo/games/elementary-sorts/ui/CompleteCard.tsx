import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { MODE_NAME } from '../engine/ripple';
import { useRippleGame } from '../ElementarySortsGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect sort!',
  2: 'Solid sort',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useRippleGame();
  // A problem's arcade ladder is five rungs of ONE sort; only the authored
  // ladder spans all three, so the finale claims exactly what was played.
  const modesPlayed = useMemo(
    () => new Set(game.levels.map((entry) => entry.mode)).size,
    [game.levels],
  );
  if (!game.complete) return null;

  const { level, state, mode, inversions, actions } = game;
  const n = level.values.length;
  const fullScan = (n * (n - 1)) / 2;
  const undidOne =
    inversions === 1
      ? 'the one inversion the strip began with'
      : `one of the ${countLabel(inversions, 'inversion')} the strip began with`;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: read the pair under the cursor before you press, and
          seal or place only when the pass, key or scan is really over.
        </>
      }
      finale={
        modesPlayed === 3
          ? 'Dojo complete — the three elementary sorts are yours now!'
          : `Ladder complete — ${MODE_NAME[mode]} is yours now!`
      }
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {MODE_NAME[mode]} put {state.values.join(', ')} in order with{' '}
        {countLabel(state.comparisons, 'comparison')} and {countLabel(state.swaps, 'swap')}.
      </p>
      {mode === 'bubble' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.rounds, 'pass', 'passes')} sealed, and{' '}
          {inversions === 0
            ? 'the strip was already in order — nothing was left to undo.'
            : `every swap undid ${undidOne}.`}{' '}
          {state.rounds < n - 1
            ? 'A zero-swap pass ended the sort before all n−1 passes were needed.'
            : 'It took all n−1 passes to prove the strip sorted.'}
        </p>
      ) : mode === 'insertion' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.rounds, 'key')} placed, and{' '}
          {inversions === 0 ? 'no shift was needed at all' : `every shift undid ${undidOne}`} —
          insertion sort costs what the input's disorder costs.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.rounds, 'round')} of scanning made all {fullScan} comparisons the
          strip's size dictates, whatever its order — but only {countLabel(state.swaps, 'swap')},
          never more than one a round.
        </p>
      )}
    </DojoGameOutcome>
  );
}
