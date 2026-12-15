import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { answerValue } from '../engine/pivot';
import { usePivotGame } from '../PivotGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean selection!',
  2: 'Solid yard work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePivotGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  // The marker is never compared against itself, so a window of m wagons
  // costs m − 1 comparisons — and a run that settles on its first marker
  // never walks an end at all. Both halves are read off this run.

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        state.partitions === 1
          ? `Three stars means no wasted keys: one comparison for every wagon in the window except the marker itself, one park, then ↵ — this yard's first marker lands on rank ${level.k}, so neither end is ever walked.`
          : 'Three stars means no wasted keys: in each window, one comparison for every wagon except the marker itself, one park, then the end that can still hold the rank — and ↵ the moment the marker is standing on it.'
      }
      finale={<>Dojo complete — quickselect is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Rank {level.k} is wagon {answerValue(level)}, found after{' '}
        {countLabel(state.partitions, 'partition')}.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every parked marker is in the slot a fully sorted yard would give it —{' '}
        {countLabel(state.settled.length, 'slot')} ended up final, and no wagon outside a live
        window was ever compared.
      </p>
    </DojoGameOutcome>
  );
}
