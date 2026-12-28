/**
 * Practice chrome shared by every type-along surface:
 *
 * - {@link TypeAlongPracticeChip} — the header button: a ring for the share of
 *   lines typed at least once and how many whole passes, opening the panel.
 * - {@link TypeAlongPracticePanel} — the record (passes, drills, coverage, time,
 *   last practiced), a per-line strip coloured by how often each line was typed
 *   (click a line to start there), and where to start: the top, where you
 *   stopped, the next line you have never typed, the current section, or the
 *   line picker.
 * - {@link TypeAlongRunScope} — the bar over the code while picking lines or
 *   drilling part of the solution.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpToLineIcon,
  CheckIcon,
  ListStartIcon,
  RepeatIcon,
  RotateCcwIcon,
  SparkleIcon,
  StepForwardIcon,
  TextCursorInputIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { cn } from '@/lib/utils/cn';
import { countLabel, plural } from '@/lib/utils/plural';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { completionPercent } from '@/lib/utils/completionPercent';
import { shortcutHint } from '@/lib/utils/keyboard';
import { lineIndexAt, progress as progressOf } from '@linearbits/typealong/typeAlongEngine';
import { nextNewLine, practiceCoverage } from '@/store/typealong/typeAlongPractice';
import {
  beginPick,
  cancelPick,
  commitPick,
  linesTracked,
  resetPracticeForSession,
  restartSession,
  setPracticeOpen,
  startSessionAt,
  startSessionAtLine,
  useTypeAlongSession,
  useTypeAlongSessionSelector,
  type TaRange,
  type TaSession,
} from '@/store/typealong/typeAlongSession';

/** "45s", "12m", "1h 05m" — time spent typing. */
function typingTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** "line 12" or "lines 12–30", 1-based for people. */
export function linesLabel(range: TaRange): string {
  return range.from === range.to
    ? `line ${range.from + 1}`
    : `lines ${range.from + 1}–${range.to + 1}`;
}

/**
 * Two-step confirm for a destructive reset: the first click arms it, a second
 * within a few seconds runs it; blurring or waiting disarms.
 */
export function useArmedConfirm(run: () => void): {
  armed: boolean;
  onClick: () => void;
  onBlur: () => void;
} {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return {
    armed,
    onClick: () => {
      if (!armed) return setArmed(true);
      setArmed(false);
      run();
    },
    onBlur: () => setArmed(false),
  };
}

function coverageOf(s: TaSession | null): number | null {
  return s?.practice ? practiceCoverage(s.practice, s.lineTypeable).pct : null;
}

function CoverageRing({ pct }: { pct: number }) {
  const r = 5.25;
  const c = 2 * Math.PI * r;
  return (
    <svg className="tal-practice-ring" viewBox="0 0 14 14" aria-hidden>
      <circle className="tal-practice-ring__track" cx="7" cy="7" r={r} />
      <circle
        className="tal-practice-ring__fill"
        cx="7"
        cy="7"
        r={r}
        strokeDasharray={`${(c * Math.min(100, Math.max(0, pct))) / 100} ${c}`}
      />
    </svg>
  );
}

/** Header button: coverage ring + whole passes; toggles the practice panel. */
export function TypeAlongPracticeChip({
  sessionId,
  className,
}: {
  sessionId: string;
  className?: string;
}) {
  const open = useTypeAlongSessionSelector(sessionId, (s) => s?.practiceOpen ?? false);
  const runs = useTypeAlongSessionSelector(sessionId, (s) => s?.practice?.runs ?? null);
  const pct = useTypeAlongSessionSelector(sessionId, coverageOf);
  const exists = useTypeAlongSessionSelector(sessionId, (s) => s !== null);
  if (!exists) return null;
  const record = runs != null && pct != null;
  const tip = record
    ? `Typed ${countLabel(runs, 'time')} · ${pct}% of lines — practice and where to start`
    : 'Where to start typing';
  return (
    <Tooltip label={tip}>
      <button
        tabIndex={0}
        type="button"
        className={cn('tal-practice-chip', open && 'tal-practice-chip--on', className)}
        aria-expanded={open}
        aria-label={
          record
            ? `Practice: typed ${countLabel(runs, 'time')}, ${pct}% of lines`
            : 'Where to start'
        }
        onClick={() => setPracticeOpen(sessionId, !open)}
      >
        {record ? <CoverageRing pct={pct} /> : <ListStartIcon className="h-3 w-3" aria-hidden />}
        <span className="tal-practice-chip__label">{record ? `${runs}×` : 'Start at'}</span>
      </button>
    </Tooltip>
  );
}

function StartButton({
  icon: Icon,
  label,
  hint,
  onClick,
  primary = false,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn('tal-practice__start', primary && 'tal-practice__start--primary')}
      onClick={onClick}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
      {hint ? <kbd className="tal-practice__kbd">{hint}</kbd> : null}
    </button>
  );
}

/** The section to offer as a drill, in 0-based reference lines. */
export interface PracticeSection {
  startLine: number;
  endLine: number;
}

/**
 * The practice panel. `section` is the caret's section in reference lines
 * (omit it when the visible lines are a stepped section's); `onStarted` hands
 * focus back to the typing surface after a start.
 */
export function TypeAlongPracticePanel({
  sessionId,
  section,
  onStarted,
}: {
  sessionId: string;
  section?: PracticeSection | null | undefined;
  onStarted: () => void;
}) {
  const session = useTypeAlongSession(sessionId);
  const keepRecord = usePersonalizationAccess({
    source: 'typealong-practice',
    title: 'Keep a record of your typing with Pro',
    lede: 'Pro counts every run, marks the lines you have typed, and picks up where you stopped.',
  });
  const practice = session?.practice ?? null;
  const lineTypeable = session?.lineTypeable;
  const tracked = session ? linesTracked(session) : false;
  const caret = session && tracked ? lineIndexAt(session.state.source, session.state.cursor) : -1;
  const coverage = useMemo(
    () => (practice && lineTypeable ? practiceCoverage(practice, lineTypeable) : null),
    [practice, lineTypeable],
  );
  const reset = useArmedConfirm(() => resetPracticeForSession(sessionId));
  if (!session || !lineTypeable) return null;

  const range = session.range;
  const resume = practice?.resumeLine ?? null;
  const fresh = session.runAcc.startedAt == null && !session.summary;
  // "Resume" only means something before you have started typing again.
  const showResume = resume != null && fresh && resume !== range?.from && resume > 0;
  const newLine =
    practice && coverage && coverage.pct < 100 ? nextNewLine(practice, lineTypeable, 0) : null;
  const last = lineTypeable.length - 1;

  const start = (next: TaRange | null) => {
    startSessionAt(sessionId, next);
    setPracticeOpen(sessionId, false);
    onStarted();
  };
  const startLine = (line: number) => {
    startSessionAtLine(sessionId, line);
    setPracticeOpen(sessionId, false);
    onStarted();
  };

  return (
    <section className="tal-practice nodrag nowheel" aria-label="Practice">
      <header className="tal-practice__head">
        <span className="tal-practice__title">Practice</span>
        {practice ? (
          <dl className="tal-practice__stats">
            <div>
              <dt>{plural(practice.runs, 'full run', 'full runs')}</dt>
              <dd>{practice.runs}</dd>
            </div>
            <div>
              <dt>{plural(practice.drills, 'drill')}</dt>
              <dd>{practice.drills}</dd>
            </div>
            {coverage ? (
              <div
                title={`${coverage.covered} of ${countLabel(coverage.total, 'line')} typed at least once`}
              >
                <dt>lines typed</dt>
                <dd>{coverage.pct}%</dd>
              </div>
            ) : null}
            {practice.seconds > 0 ? (
              <div>
                <dt>typing</dt>
                <dd>{typingTime(practice.seconds)}</dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <button
            tabIndex={0}
            type="button"
            className="tal-practice__note"
            onClick={() => keepRecord.requireAccount()}
          >
            Keep a record of your runs, lines typed and where you stopped
          </button>
        )}
        {practice?.lastAt ? (
          <span className="tal-practice__last">
            {relativeTime(new Date(practice.lastAt).toISOString())}
          </span>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="tal-practice__close"
          aria-label="Close practice"
          onClick={() => setPracticeOpen(sessionId, false)}
        >
          <XIcon className="h-3 w-3" aria-hidden />
        </button>
      </header>

      <div
        className="tal-practice__strip"
        role="group"
        aria-label={
          practice
            ? 'Each line, shaded by how often you have typed it — choose one to start there'
            : 'Each line — choose one to start there'
        }
      >
        {lineTypeable.map((typeable, i) => {
          if (!typeable) return <span key={i} className="tal-practice__gap" aria-hidden />;
          const reps = practice?.lineReps[i] ?? 0;
          const inRange = range ? i >= range.from && i <= range.to : false;
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              className={cn(
                'tal-practice__cell',
                inRange && 'tal-practice__cell--range',
                i === caret && 'tal-practice__cell--caret',
              )}
              data-reps={practice ? Math.min(reps, 3) : undefined}
              title={
                practice
                  ? `Line ${i + 1} · typed ${reps}× — start here`
                  : `Line ${i + 1} — start here`
              }
              aria-label={`Start from line ${i + 1}${practice ? `, typed ${reps} times` : ''}`}
              onClick={() => startLine(i)}
            />
          );
        })}
      </div>

      <div className="tal-practice__starts" role="group" aria-label="Start from">
        <StartButton
          icon={ArrowUpToLineIcon}
          label="From the top"
          primary={!showResume && newLine == null}
          onClick={() => start(null)}
        />
        {showResume ? (
          <StartButton
            icon={StepForwardIcon}
            label={`Resume at line ${resume + 1}`}
            primary
            onClick={() => startLine(resume)}
          />
        ) : null}
        {newLine != null && newLine > 0 ? (
          <StartButton
            icon={SparkleIcon}
            label={`First new line · ${newLine + 1}`}
            primary={!showResume}
            onClick={() => startLine(newLine)}
          />
        ) : null}
        {section && tracked && section.endLine > section.startLine ? (
          <StartButton
            icon={RepeatIcon}
            label={`Drill this section · ${linesLabel({
              from: section.startLine,
              to: Math.min(section.endLine, last),
            })}`}
            onClick={() => start({ from: section.startLine, to: Math.min(section.endLine, last) })}
          />
        ) : null}
        {tracked ? (
          <StartButton
            icon={TextCursorInputIcon}
            label="Pick lines…"
            hint={shortcutHint('G')}
            onClick={() => {
              setPracticeOpen(sessionId, false);
              beginPick(sessionId);
              onStarted();
            }}
          />
        ) : null}
        {practice && (practice.runs > 0 || practice.drills > 0 || (coverage?.covered ?? 0) > 0) ? (
          <button
            tabIndex={0}
            type="button"
            className="tal-practice__reset"
            onClick={reset.onClick}
            onBlur={reset.onBlur}
          >
            {reset.armed ? 'Click again to reset' : 'Reset record'}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** The bar over the code while picking lines or drilling part of the solution. */
export function TypeAlongRunScope({
  sessionId,
  onStarted,
}: {
  sessionId: string;
  onStarted: () => void;
}) {
  const session = useTypeAlongSession(sessionId);
  if (!session) return null;
  const { pick, range } = session;

  if (pick) {
    const lo = Math.min(pick.anchor, pick.head);
    const hi = Math.max(pick.anchor, pick.head);
    const span = lo === hi ? `line ${lo + 1} to the end` : `lines ${lo + 1}–${hi + 1}`;
    return (
      <div className="tal-scope tal-scope--pick" role="status" aria-live="polite">
        <TextCursorInputIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="tal-scope__text">
          Start from <strong>{span}</strong>
          <span className="tal-scope__hint">
            {' '}
            — click a line, or drag across lines to drill them · ↑↓ move · ⇧ extends · Enter starts
            · Esc cancels
          </span>
        </span>
        <button
          tabIndex={0}
          type="button"
          className="tal-scope__btn tal-scope__btn--primary"
          onClick={() => {
            commitPick(sessionId);
            onStarted();
          }}
        >
          Start
        </button>
        <button
          tabIndex={0}
          type="button"
          className="tal-scope__btn"
          onClick={() => {
            cancelPick(sessionId);
            onStarted();
          }}
        >
          Cancel
        </button>
      </div>
    );
  }

  if (!range) return null;
  const toEnd = range.to === session.lineTypeable.lastIndexOf(true);
  const finished = session.state.done;
  const pct = completionPercent(progressOf(session.state), 1);
  const again = () => {
    restartSession(sessionId);
    onStarted();
  };
  return (
    <div className={cn('tal-scope', finished && 'tal-scope--done')} role="status">
      {finished ? (
        <CheckIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      ) : toEnd ? (
        <StepForwardIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      ) : (
        <RepeatIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      )}
      <span className="tal-scope__text">
        {finished ? (
          <>
            Typed <strong>{toEnd ? `line ${range.from + 1} to the end` : linesLabel(range)}</strong>
          </>
        ) : toEnd ? (
          <>
            Typing from <strong>line {range.from + 1}</strong>
          </>
        ) : (
          <>
            Drilling <strong>{linesLabel(range)}</strong>
          </>
        )}
        {/* Out of the live region: it moves on most keystrokes. */}
        {!finished ? (
          <span className="tal-scope__pct" aria-hidden="true">
            {' '}
            · {pct}%
          </span>
        ) : null}
      </span>
      {finished ? (
        <button
          tabIndex={0}
          type="button"
          className="tal-scope__btn tal-scope__btn--primary"
          onClick={again}
        >
          <RotateCcwIcon className="h-3 w-3" aria-hidden /> Again
        </button>
      ) : !toEnd ? (
        <Tooltip label="Type these lines again">
          <button
            tabIndex={0}
            type="button"
            className="tal-scope__btn"
            aria-label="Restart drill"
            onClick={again}
          >
            <RotateCcwIcon className="h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="tal-scope__btn"
        onClick={() => {
          startSessionAt(sessionId, null);
          onStarted();
        }}
      >
        Whole solution
      </button>
    </div>
  );
}
