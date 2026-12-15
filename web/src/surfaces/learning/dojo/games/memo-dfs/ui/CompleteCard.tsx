import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { answerOf, openFrameReads } from '../engine/vault';
import { useVaultGame } from '../MemoDfsGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect walk!',
  2: 'Solid memoized DFS',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useVaultGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const reads = Object.values(state.consumed).filter((how) => how === 'memo').length;
  const entered = state.colour.filter((colour) => colour !== 0).length;
  const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
  const unsearched = edgeCount - Object.keys(state.consumed).length;
  // Clone mode reads a gray target — a frame still open — as often as a black
  // one, and the card may only claim the loop-back when this run had one.
  const openReads = level.mode === 'clone' ? openFrameReads(level) : 0;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: read the colour of the next target before you press —{' '}
          {level.mode === 'cycle'
            ? 'white descends (d), black skips (m), gray closes the loop (c), and a frame returns (r) only when nothing is left to ask.'
            : level.mode === 'clone'
              ? 'stamp the copy with e on entry, then d into white and m into anything already stamped, gray included, and r when nothing is left to ask.'
              : 'white descends (d), stamped reads (m), and a frame returns (r) only when nothing is left to ask.'}
        </>
      }
      finale={<>Dojo complete — memoized DFS is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">Settled: {answerOf(level, state)}.</p>
      {level.mode === 'cycle' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {state.cycle
            ? `One edge into a gray node was enough — the frame it pointed at was still open, so the path from it back to here is the loop, and the detector returned the moment it saw it.`
            : `Every root returned black without ever meeting a gray target, and black is proof: every path out of a black node was exhausted loop-free.`}
        </p>
      ) : level.mode === 'clone' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.copies, 'copy')} allocated, each on entry, and{' '}
          {countLabel(reads, 'edge')} linked to a copy that already existed
          {openReads > 0
            ? `, ${openReads === reads ? 'every one of them' : `${openReads} of them`} pointing back at a frame still open. That is why the copy goes into the map before the recursion, not after`
            : ' — none of them looped back this time, but the copy still goes into the map before the recursion, because the run that does loop back cannot be told apart until it is too late'}
          .
        </p>
      ) : level.mode === 'match' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(entered, 'state')} cost one frame each and {countLabel(reads, 'edge')} were
          answered from the vault instead of searched again
          {unsearched > 0
            ? `, while ${countLabel(unsearched, 'branch')} never had to be asked at all — a frame returns the moment one branch says yes`
            : ' — and no state was ever searched twice'}
          .
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(entered, 'node')} entered once each and {countLabel(reads, 'edge')} answered
          from the vault instead of by a second walk — every state costs one frame, every edge one
          key, and nothing is recomputed.
        </p>
      )}
    </DojoGameOutcome>
  );
}
