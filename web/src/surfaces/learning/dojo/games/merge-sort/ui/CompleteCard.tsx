import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { modeOf } from '../engine/merge';
import { useMergeGame } from '../MergeGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect merge!',
  2: 'Clean merge',
  1: 'Level complete',
};

const INTERSECT_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect walk!',
  2: 'Clean intersection',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useMergeGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const n = level.left.length + level.right.length;

  if (modeOf(level) === 'intersect') {
    const read = state.leftAt + state.rightAt;
    const unread = n - read;
    return (
      <DojoGameOutcome
        game={game}
        titles={INTERSECT_TITLES}
        tip={
          <>
            Three stars means no refused keys: pass over the smaller head, and take equal heads as
            one match.
          </>
        }
        finale={<>Dojo complete — the sorted intersection walk is yours now!</>}
      >
        <p className="mt-2.5 text-center text-sm text-ink2">
          {state.output.length > 0
            ? `Shared: ${state.output.map((cell) => cell.value).join(' → ')}`
            : 'The runs share no value — the answer is empty.'}
        </p>
        <p className="mt-2.5 text-center text-sm text-ink2">
          Each step retired at least one head, so the walk is O(n + m) with no hash set.
          {unread > 0
            ? ` ${unread} value${unread === 1 ? ' was' : 's were'} never read: once a run is empty nothing can match.`
            : ''}
        </p>
      </DojoGameOutcome>
    );
  }

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means one take per value — compare the two heads and take the smaller, left on
          a tie.
        </>
      }
      finale={<>Dojo complete — the merge step is muscle memory now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {state.output.map((cell) => cell.value).join(' → ')}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {n} values, {n} takes: a merge never revisits a value, which is the n in merge sort&apos;s
        O(n log n).
      </p>
    </DojoGameOutcome>
  );
}
