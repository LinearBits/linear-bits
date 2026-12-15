import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { finalCell, segmentText } from '../engine/seam';
import { SEGMENT_NAME, formatValue, useCutDpGame } from '../CutDpGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect cut table!',
  2: 'Solid segmentation',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useCutDpGame();
  const { level, state, trace, actions } = game;
  // `complete` is the shell's flag and outlives a level switch by one commit;
  // the sealed table is this level's own, so read the card off that.
  if (!game.complete || !state.done) return null;

  const final = finalCell(level);
  const answer = formatValue(level, state.dp[final] ?? null);
  const cells = level.items.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        level.mode === 'or'
          ? 'Three stars means no refused keys and no wasted grow: seal the FIRST witness you price — the OR short-circuits there, so par never pays for the cuts past it.'
          : 'Three stars means no refused keys: grow only while the next segment fits, seal only once every fitting cut is priced, and seal with the cut that wins.'
      }
      finale={<>Dojo complete — the cut table is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        dp[{final}] = {answer}. {countLabel(cells, 'cell')} sealed, none through a cut that
        overflowed the limit — the O(n²) sweep the recipe promises, and no wider.
      </p>
      {trace ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The cuts read back as {countLabel(trace.length, SEGMENT_NAME[level.mode])}:{' '}
          {trace
            .map((segment) =>
              level.mode === 'or'
                ? `“${segmentText(level, segment.lo, segment.hi)}”`
                : level.mode === 'min-slack'
                  ? `“${segmentText(level, segment.lo, segment.hi)}” (${segment.cost})`
                  : `${segment.hi - segment.lo === 1 ? `book ${segment.lo + 1}` : `books ${segment.lo + 1}–${segment.hi}`} (${segment.cost})`,
            )
            .join(' · ')}
          .
        </p>
      ) : level.mode === 'or' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          No chain of dictionary words tiles the string: every cell past the last witness stayed ✗,
          and the table proves it rather than guessing.
        </p>
      ) : null}
    </DojoGameOutcome>
  );
}
