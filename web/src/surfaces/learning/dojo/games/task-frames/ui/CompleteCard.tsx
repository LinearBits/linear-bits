import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { greedySchedule } from '../engine/frames';
import { useTaskFramesGame } from '../TaskFramesGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect frame!',
  2: 'Solid schedule',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTaskFramesGame();
  const { level, state, frame, len, actions, complete } = game;
  // One schedule that hits the answer, run interval by interval with no formula.
  const schedule = useMemo(() => greedySchedule(level.tasks, level.n), [level]);
  if (!complete) return null;

  const idle = schedule.filter((slot) => slot === null).length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: compare each count with maxF before you call it, and
          finish the scan before you weigh the frame against len.
        </>
      }
      finale={<>Dojo complete — the cooldown frame is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        frame = ({state.maxF} − 1)·({level.n} + 1) + {state.countMax} = {frame}, len = {len} —{' '}
        {state.verdict === 'frame'
          ? `the frame wins, with ${countLabel(idle, 'idle interval')}.`
          : 'len wins: the tasks fill every gap the frame leaves.'}{' '}
        One schedule that hits {state.answer}:{' '}
        <span className="font-mono text-ink">{schedule.map((slot) => slot ?? '–').join(' ')}</span>
        {idle > 0 ? ' (– is an idle interval).' : '.'}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Why the frame is a floor: the busiest letter runs maxF times and needs n intervals between
        runs, so each of its first maxF − 1 runs opens a block of n + 1 intervals. The last block
        only has to hold the countMax letters that also run maxF times.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Why len is the other floor: every task takes an interval of its own, so no schedule is
        shorter than len. When the other tasks overflow the frame the rows just stretch, nothing
        idles — and the answer is max(len, frame).
      </p>
    </DojoGameOutcome>
  );
}
