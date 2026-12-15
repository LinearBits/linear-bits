import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useThresholdGame } from '../ThresholdGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean halving!',
  2: 'Solid dial work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useThresholdGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const width = level.hi - level.lo + 1;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means two actions per probe and nothing else: dial the midpoint, then commit
          to the only half that can still hold the answer.
        </>
      }
      finale={<>Dojo complete — searching the answer is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The dial started {countLabel(width, 'value')} wide and closed on {state.answer} in{' '}
        {countLabel(state.history.length, 'probe')} — each one threw away a whole half of the window
        it faced.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'capacity'
          ? `${state.answer} is the smallest capacity that clears the run inside the ${level.budget}-day budget: every smaller truck needs at least one day more.`
          : `${state.answer} is the longest cut that still yields ${countLabel(level.budget, 'piece')}: every longer cut yields fewer.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Not one probe read that number off the list. The search ran over the range of possible
        answers, and a monotone yes/no check decided which half of the range survived.
      </p>
    </DojoGameOutcome>
  );
}
