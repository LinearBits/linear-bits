import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useTopoGame } from '../TopoGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect run!',
  2: 'Nicely done',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTopoGame();
  if (!game.complete) return null;

  const { level, calledCycle } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={<>Finish in {level.par} actions or fewer for three stars.</>}
      finale={<>Dojo complete — you run Kahn's algorithm by hand!</>}
    >
      {calledCycle ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Queue empty with notes remaining — no valid order exists. That is exactly how Kahn's
          algorithm detects a cycle.
        </p>
      ) : null}
    </DojoGameOutcome>
  );
}
