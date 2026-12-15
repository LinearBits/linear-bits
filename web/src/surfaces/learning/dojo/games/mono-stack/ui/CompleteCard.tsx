import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useSkylineGame } from '../SkylineGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect skyline!',
  2: 'Solid stacking',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSkylineGame();
  if (!game.complete) return null;

  const { level } = game;
  const n = level.heights.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — pop exactly the tops that are
          strictly shorter than the incoming bar, then push. Never guess.
        </>
      }
      finale={<>Dojo complete — the monotonic stack is in your hands now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every one of the {n} bars was pushed once and popped once — that&apos;s why the whole
        skyline costs one pass, O(n).
      </p>
    </DojoGameOutcome>
  );
}
