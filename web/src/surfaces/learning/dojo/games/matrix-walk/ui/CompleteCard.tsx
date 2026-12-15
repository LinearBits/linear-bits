import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { usePatrolGame } from '../PatrolGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect patrol!',
  2: 'Solid night watch',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePatrolGame();
  if (!game.complete) return null;

  const { level, actions } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wrong steps: read the law at every tile — straight until blocked,
          then the one legal turn.
        </>
      }
      finale={<>Dojo complete — traversal order is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The whole floor is stamped — {countLabel(level.rows * level.cols, 'tile')} in the one order
        the {level.law} allows.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        A traversal problem is never about visiting cells — it is about proving which cell is next.
        The turn condition, bounds or visited, is the entire algorithm.
      </p>
    </DojoGameOutcome>
  );
}
