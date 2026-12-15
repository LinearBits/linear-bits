/**
 * ta-pacer — the Ghost Pacer as a slim "you vs. the ghost" bar under the code
 * meter. The ghost advances at a steady pace — your personal best for this
 * problem (total chars / best seconds) or a chosen target WPM — and a marker
 * shows where it is while your fill shows where you are, tinted green when you're
 * ahead. A calm, non-fragile take on racing a ghost: no per-line measurement, no
 * rAF, and it degrades to nothing when 'pb' has no best yet.
 */
import { useMemo } from 'react';
import {
  runMeaningfulTotals,
  runProgressTotals,
} from '@linearbits/typealong/typeAlongUnitProgress';
import { loadBest } from '@/store/typealong/typeAlongStats';
import { now, useTypeAlongPrefs, useTypeAlongSession } from '@/store/typealong/typeAlongSession';
import { useSharedTick } from '@/surfaces/career/interview/useSharedTick';
import { typeAlongStatsKey } from '@/store/typealong/typeAlongSession';

export function TypeAlongPacer({ sessionId }: { sessionId: string }) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();

  const best = useMemo(
    () =>
      session && session.inputs.savePersonalization !== false
        ? loadBest(session.inputs.itemId, typeAlongStatsKey(session.inputs))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      session?.inputs.itemId,
      session?.inputs.langIdx,
      session?.inputs.variantKey,
      session?.inputs.savePersonalization,
      session?.summary,
      session?.statsVersion,
    ],
  );

  const running = !!session && session.runAcc.startedAt !== null && !session.summary;
  const enabled =
    prefs.ghostPacer !== 'off' && (prefs.ghostPacer === 'target' || (best?.seconds ?? 0) > 0);
  useSharedTick(1000, running && enabled);

  if (!session || prefs.ghostPacer === 'off') return null;

  const { done, total } = runProgressTotals(session);
  if (total === 0) return null;

  // Ghost pace in chars/sec: your best run's rate, or the target WPM.
  const paceCps =
    prefs.ghostPacer === 'target'
      ? (prefs.paceTargetWpm * 5) / 60
      : best && best.seconds > 0
        ? // A best covers the whole solution, so pace it in whole-solution glyphs.
          runMeaningfulTotals(session.units, session.unitIndex, session.inputs.lang).total /
          best.seconds
        : null;
  if (paceCps == null) return null; // 'pb' with no recorded best → nothing to race

  // Freeze the ghost at its final race position once the run is scored — a
  // completed run has running=false, so falling back to 0 would snap the ghost to
  // the far left and wrongly report "ahead".
  const elapsed = session.summary
    ? session.summary.seconds
    : session.runAcc.startedAt != null && running
      ? (now() - session.runAcc.startedAt) / 1000
      : 0;
  const ghostChars = Math.min(total, paceCps * elapsed);

  const yourPct = Math.min(100, (done / total) * 100);
  const ghostPct = Math.min(100, (ghostChars / total) * 100);
  const ahead = done >= ghostChars;
  const label = prefs.ghostPacer === 'target' ? `${prefs.paceTargetWpm} WPM` : 'your best';

  return (
    <div
      className="tal-pacer"
      role="img"
      aria-label={`Pace: ${ahead ? 'ahead of' : 'behind'} ${label}`}
      title={`You vs ${label} — ${ahead ? 'ahead' : 'behind'}`}
    >
      <div className="tal-pacer__track">
        <div
          className="tal-pacer__you"
          data-ahead={ahead}
          style={{ transform: `scaleX(${yourPct / 100})` }}
        />
        <span className="tal-pacer__ghost" style={{ left: `${ghostPct}%` }} />
      </div>
    </div>
  );
}
