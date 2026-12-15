/**
 * ta-section-progress — a segmented progress rail, one segment per semantic
 * section, each filling as the learner types through it (active segment
 * highlighted, completed ones settle green). Replaces the flat progress bar
 * when the solution has more than one section, so progress reads as
 * "section 2 of 5, this one 60%". Section titles are on hover; the Explain node
 * already names the active one.
 */
import { countMeaningful } from '@linearbits/typealong/typeAlongEngine';
import { runProgressTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import { cn } from '@/lib/utils/cn';
import {
  useTypeAlongPrefs,
  useTypeAlongSession,
  type TaSession,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { useTypeAlongDerived } from './typeAlongView';
import { completionPercent } from '@/lib/utils/completionPercent';

export function TypeAlongSectionProgress({ sessionId }: { sessionId: string }) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  if (!session) return null;
  return <Inner session={session} prefs={prefs} />;
}

function Inner({ session, prefs }: { session: TaSession; prefs: TypeAlongPrefs }) {
  const { sections, lines, activeSectionIndex } = useTypeAlongDerived(session, prefs);
  if (sections.length <= 1) return null;

  const { cursor, source, done, commentMask } = session.state;
  // Whole-run progress (completed units + current cursor) — matches header stats.
  const { done: doneMeaningful, total: totalMeaningful } = runProgressTotals(session);
  const overall = done
    ? 100
    : totalMeaningful === 0
      ? 100
      : completionPercent(doneMeaningful, totalMeaningful);

  return (
    <div
      className="tal-secprog"
      role="progressbar"
      aria-label={`Section ${Math.min(activeSectionIndex + 1, sections.length)} of ${sections.length}`}
      aria-valuenow={overall}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {sections.map((sec, i) => {
        const startChar = lines[sec.startLine]?.start ?? 0;
        const endChar = lines[sec.endLine]?.end ?? startChar;
        const total = Math.max(1, countMeaningful(source, endChar, commentMask, startChar));
        const clamped = Math.min(Math.max(cursor, startChar), endChar);
        const typed = countMeaningful(source, clamped, commentMask, startChar);
        const complete = done || cursor > endChar;
        const fill = complete ? 100 : Math.round((typed / total) * 100);
        const active = i === activeSectionIndex && !done;
        return (
          <div
            key={i}
            data-kind={sec.kind}
            title={`${sec.title} — ${fill}%`}
            className={cn(
              'tal-secprog__seg',
              active && 'tal-secprog__seg--active',
              complete && 'tal-secprog__seg--done',
            )}
          >
            <div className="tal-secprog__fill" style={{ width: `${fill}%` }} />
          </div>
        );
      })}
    </div>
  );
}
