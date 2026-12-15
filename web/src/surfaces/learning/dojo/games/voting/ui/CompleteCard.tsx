import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { useBallotGame } from '../BallotGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect count!',
  2: 'Solid tally work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBallotGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const survivor = state.candidate;
  const won = level.stream.filter((glyph) => glyph === survivor).length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys: adopt on an empty dial, support a match, cancel a
          difference — one decision per ballot, exactly par.
        </>
      }
      finale={<>Dojo complete — the majority vote is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        “{survivor}” won with {countLabel(won, 'ballot')} of {level.stream.length} — more than every
        rival combined, so no run of cancels could ever erase it.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        One pass, one candidate card, one counter — the majority vote needs no tally table, and the
        survivor is guaranteed only because a strict majority exists.
      </p>
    </DojoGameOutcome>
  );
}
