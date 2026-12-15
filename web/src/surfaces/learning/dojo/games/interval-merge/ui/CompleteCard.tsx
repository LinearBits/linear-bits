import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { FuseMode } from '../engine/fuse';
import { fmt, useFuseGame } from '../IntervalMergeGameProvider';

/** What a refusal-free run means under each law — the key rule, stated as the law is. */
const THREE_STAR_ADVICE: Record<FuseMode, string> = {
  merge:
    'place only the earliest start, extend only where the next bar begins at or inside the open end, stamp only at a gap',
  coverage:
    'place only the earliest start, extend wherever the next range begins at most one past the open end, stamp only at a real hole, and count every group the moment it closes',
  insert:
    'copy (c) only bars the new interval never touches, absorb (e) every overlapper, and stamp (m) once nothing overlaps it',
};

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean sweep!',
  2: 'Solid interval sweep',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useFuseGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const bars = level.intervals.length;
  const fresh = level.fresh;
  // Insert: the three segments this board actually had, so the card reports the
  // run the player just made instead of a shape it may not have.
  const before = fresh ? level.intervals.filter((iv) => iv.end < fresh.start).length : 0;
  const after = fresh ? level.intervals.filter((iv) => iv.start > fresh.end).length : 0;
  const absorbed = bars - before - after;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={<>Three stars means no refused keys: {THREE_STAR_ADVICE[level.mode]}.</>}
      finale={<>Dojo complete — the interval sweep is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">Tray: {state.tray.map(fmt).join('  ')}</p>
      {level.mode === 'coverage' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(bars, 'range')} fused into {countLabel(state.tray.length, 'group')} covering{' '}
          {countLabel(state.total, 'integer')} — each group counted the moment it closed, so one
          pass was enough.
        </p>
      ) : level.mode === 'insert' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          One pass, in order: {countLabel(before, 'bar')} copied before the new interval,{' '}
          {countLabel(absorbed, 'overlapper')} swallowed into it, {countLabel(after, 'bar')} copied
          after — no sort needed, because the row arrived sorted and disjoint.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(bars, 'bar')} fused into {countLabel(state.tray.length, 'group')} with one
          question per bar: does it begin at or inside the open end? The sort is what made that
          question sufficient.
        </p>
      )}
    </DojoGameOutcome>
  );
}
