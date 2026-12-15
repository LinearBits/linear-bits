import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useReversalGame } from '../ReversalGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect mirror!',
  2: 'Solid in-place reversal',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useReversalGame();
  if (!game.complete) return null;

  const { level, state, segments, swaps, actions } = game;
  const n = level.tiles.length;
  const row = state.row
    .map((tile) => (tile === ' ' ? '␣' : tile))
    .join(level.mode === 'words' ? '' : ' ');
  // A palindrome — or a ladder whose mirrors cancel — ends where it started.
  const moved = state.row.join('\0') !== level.tiles.join('\0');

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: swap once per pair, close in once per swap, and seal
          only once i and j have met or crossed.
        </>
      }
      finale={<>Dojo complete — in-place reversal is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The row now reads <span className="font-mono text-ink">{row}</span> —{' '}
        {moved
          ? `the same ${countLabel(n, 'tile')}, rearranged with ${countLabel(swaps, 'swap')} and no second array.`
          : `exactly the ${countLabel(n, 'tile')} it started with: the mirrors on this ladder cancelled out, and ${countLabel(swaps, 'swap')} put every tile back where it began.`}
      </p>
      {level.mode === 'reverse' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {n % 2 === 1
            ? `An odd length leaves one tile in the middle untouched: it is its own mirror, and the i < j guard is what skips it.`
            : `An even length pairs every tile off: the markers cross with nothing left between them, and that is the loop's exit.`}
        </p>
      ) : level.mode === 'rotate' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Three reversals — {segments.map((segment) => segment.label).join(', ')} — rotated the row
          without allocating a second array.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          One mirror over the whole string put the words in order; one mirror per word span spelled
          each of the {countLabel(segments.length - 1, 'word')} forwards again.
        </p>
      )}
    </DojoGameOutcome>
  );
}
