import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { answer } from '../engine/span';
import { useSpanGame } from '../SpanGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Every arch first try!',
  2: 'Solid hall',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSpanGame();
  if (!game.complete) return null;

  const { level, state, cells, actions } = game;
  const solved = answer(level, state) ?? 0;
  const width = level.text.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means one key per cell: read the two ends off the axes, and where they differ
          compare the two outlined spans before naming one with h or j.
        </>
      }
      finale={<>Dojo complete — interval DP is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'lps'
          ? `The longest palindromic subsequence of “${level.text}” is ${countLabel(solved, 'character')} long.`
          : `“${level.text}” needs ${countLabel(solved, 'insertion')} to become a palindrome.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(cells, 'arch', 'arches')} above the diagonal, raised shortest span first — every
        one of them read only spans strictly shorter than itself.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Row-major order would have asked for dp[0][{width - 1}] long before the spans holding it up
        existed. Looping over span first is the algorithm, not a detail of the loop.
      </p>
    </DojoGameOutcome>
  );
}
