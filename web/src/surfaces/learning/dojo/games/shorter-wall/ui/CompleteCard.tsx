import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useWallsGame } from '../ShorterWallGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect pass!',
  2: 'Solid shorter-wall walk',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useWallsGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const n = level.heights.length;
  const pairs = (n * (n - 1)) / 2;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: move only the shorter wall,{' '}
          {level.mode === 'area'
            ? 'stamp only a pair that beats the best'
            : 'fill only a wall under its side max and raise only one at or above it'}
          .
        </>
      }
      finale={<>Dojo complete — the shorter wall is yours now!</>}
    >
      {level.mode === 'area' ? (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            The best container holds {state.best}
            {state.bestPair
              ? ` — walls ${state.bestPair.l + 1} and ${state.bestPair.r + 1}, ${state.bestPair.r - state.bestPair.l} apart`
              : ''}
            . {countLabel(n, 'wall')} have {countLabel(pairs, 'pair')}; you judged{' '}
            {countLabel(n - 1, 'pair')} and stamped {state.stamps} of them.
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            Every move retired the shorter wall, and every pair that wall could still have made was
            narrower with no taller floor — nothing skipped was ever worth checking.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            {countLabel(state.water, 'unit')} of water trapped, with maxL ending at {state.maxL} and
            maxR at {state.maxR}. {countLabel(n - 1, 'wall')} retired, one comparison to pick the
            side and one to judge the wall — no prefix or suffix table.
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            The shorter wall could always be settled against its own side max because the far side
            was already holding something at least as tall.
          </p>
        </>
      )}
    </DojoGameOutcome>
  );
}
