import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useScheduleGame } from '../ScheduleGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Optimal scheduler!',
  2: 'Well booked',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useScheduleGame();
  if (!game.complete) return null;

  const { level, booked } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      summary={
        <>{booked.length} bookings — the true maximum for this day. You matched the optimum.</>
      }
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — among everything that still fits,
          always book the meeting that ends earliest; every mistake costs an action.
        </>
      }
      finale={<>Dojo complete — earliest-end-first greedy is in your calendar for good!</>}
    />
  );
}
