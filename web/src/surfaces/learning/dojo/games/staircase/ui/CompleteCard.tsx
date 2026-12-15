import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useStairGame } from '../StaircaseGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect descent!',
  2: 'Solid staircase',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useStairGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const whole = level.rows * level.cols;
  const compares = state.retired.length;
  const outcome = state.outcome;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: bigger than the key steps left, smaller steps down, and
          a claim or a declaration only when the grid has earned it.
        </>
      }
      finale={<>Dojo complete — the staircase search is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {outcome?.kind === 'found'
          ? `${level.key} sits at row ${outcome.row}, column ${outcome.col}.`
          : outcome?.kind === 'column'
            ? `Column ${outcome.col} is the leftmost with a 1.`
            : level.mode === 'ones'
              ? 'No row holds a 1, so the answer is none.'
              : `${level.key} is nowhere on the grid.`}{' '}
        {countLabel(compares, 'compare')} settled a {level.rows}-by-{level.cols} grid of{' '}
        {countLabel(whole, 'cell')}: each one retired a whole row or column, which is why the walk
        can never cost more than {level.rows + level.cols} moves.
      </p>
    </DojoGameOutcome>
  );
}
