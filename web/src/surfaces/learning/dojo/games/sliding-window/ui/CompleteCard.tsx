import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useWindowGame } from '../WindowGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless glide!',
  2: 'Smooth slide',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useWindowGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const found = state.best;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — read the meter, let it dictate
          grow or shrink, and never fight it.
        </>
      }
      finale={<>Dojo complete — the grow-shrink discipline is in your hands now!</>}
    >
      {found ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Best window found: chips {found.l}–{found.r}, length {found.len}
          {level.mode === 'fixed-max-sum'
            ? ` — maximum sum ${found.sum} across exactly ${level.target} chips.`
            : level.mode === 'min-sum'
              ? ` — the shortest stretch summing to ${level.target} or more.`
              : ` — the longest stretch within ${level.target} kinds.`}
        </p>
      ) : null}
    </DojoGameOutcome>
  );
}
