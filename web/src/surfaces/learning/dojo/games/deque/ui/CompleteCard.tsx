import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useGlideGame } from '../GlideGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect sweep!',
  2: 'Solid glide work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useGlideGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: pop only while the back is at or below the newcomer,
          admit once, expire only a front the window has passed.
        </>
      }
      finale={<>Dojo complete — monotonic deques are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The window read {state.answers.join(', ')} —{' '}
        {countLabel(state.answers.length, 'maximum', 'maxima')} off the front of the deque, never a
        scan.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every one of the {countLabel(level.values.length, 'index', 'indices')} entered the deque
        once and left at most once, so the sweep costs a constant amount of work per value.
      </p>
    </DojoGameOutcome>
  );
}
