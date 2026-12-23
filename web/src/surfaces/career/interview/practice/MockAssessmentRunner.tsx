import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClockIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleDashedIcon,
} from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { cn } from '@/lib/utils/cn';
import { Meter, Tooltip } from '@linearbits/design/components';
import { chromeText } from '@/shell/chromeUi';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  patternRefsForItem,
  ProblemLearningMeta,
} from '@/surfaces/learning/panels/problem/ProblemLearningMeta';
import { useWorkspaceNavigation } from '@/store/workspace';
import { formatClock } from '../clockFormat';
import { useSharedTick } from '../useSharedTick';
import {
  mockRemainingMs,
  type MockAssessmentSession,
  type MockVerdict,
} from '@/store/interview/mockAssessment';
import {
  expireMockAssessment,
  expireMockAssessmentVerifications,
  mockAssessmentHasPendingVerification,
  mockAssessmentAudienceForAuth,
  useMockAssessment,
} from '@/store/interview/mockAssessmentStore';

/** Clock resolution. Anything finer just burns renders for a mm:ss readout. */
const TICK_MS = 1_000;

/** Remaining-time thresholds worth interrupting a screen reader for. */
const WARN_AT_MS = [10 * 60_000, 60_000];

const LOW_ON_TIME_MS = 5 * 60_000;

const VERDICT_LABEL: Record<MockVerdict, string> = {
  passed: 'Solved',
  attempted: 'Attempted',
  untouched: 'Not started',
};

/**
 * The next instant the store has anything to do: the buzzer while live, and the
 * earliest verification expiry. Ticks before it are pure clock-face updates.
 */
function nextMockDeadline(session: MockAssessmentSession, live: boolean): number {
  let next = live ? session.startedAt + session.durationMs : Number.POSITIVE_INFINITY;
  for (const entries of Object.values(session.pendingVerificationByItem)) {
    for (const entry of entries) {
      next = Math.min(next, Number.isFinite(entry.expiresAt) ? entry.expiresAt : -Infinity);
    }
  }
  return next;
}

/** The mm:ss readout and its announcements — the only part of the bar that changes each second. */
function MockAssessmentClock({ session }: { session: MockAssessmentSession }) {
  useSharedTick(TICK_MS);
  const [warning, setWarning] = useState<string | null>(null);
  const remaining = mockRemainingMs(session, Date.now());
  const lowOnTime = remaining <= LOW_ON_TIME_MS;

  // "Crossed since the last render" rather than "landed inside a 1 s window":
  // a throttled background tab can skip whole seconds and would otherwise
  // never announce the 10-minute / 1-minute marks.
  const previousRemaining = useRef(remaining);
  useEffect(() => {
    const before = previousRemaining.current;
    previousRemaining.current = remaining;
    const crossed = WARN_AT_MS.find((ms) => before > ms && remaining <= ms);
    if (crossed === undefined) return;
    setWarning(`${formatClock(crossed)} remaining in the assessment.`);
  }, [remaining]);

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span
        className={cn(
          'grid h-7 w-7 shrink-0 place-items-center rounded-xl shadow-theme-sm',
          lowOnTime
            ? 'bg-bad text-[var(--accent-contrast)]'
            : 'bg-accent text-[var(--accent-contrast)]',
        )}
      >
        <AlarmClockIcon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span
        role="timer"
        aria-label={`Time remaining: ${formatClock(remaining)}`}
        className={cn('font-semibold tabular-nums text-ink', chromeText.sm)}
      >
        {formatClock(remaining)}
      </span>
      {/* Time warnings are announced, not shown: the countdown is already on
          screen, but a learner using a screen reader gets no ambient sense of it. */}
      <span role="status" aria-live="polite" className="sr-only">
        {warning}
      </span>
    </div>
  );
}

function MockAssessmentMeter({ session }: { session: MockAssessmentSession }) {
  useSharedTick(TICK_MS);
  const remaining = mockRemainingMs(session, Date.now());
  return (
    <Meter
      value={session.durationMs - remaining}
      max={session.durationMs}
      tone={remaining <= LOW_ON_TIME_MS ? 'bad' : 'accent'}
      height={4}
      label="Assessment time used"
    />
  );
}

function formatSpent(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  return `${minutes} min`;
}

/**
 * The timed multi-problem assessment the flagship plan advertises: N problems,
 * one clock, free movement between them, auto-submit on expiry, and a graded
 * summary at the end.
 *
 * While live, this bar also hosts Diff / Pattern / Big-O for the current
 * problem so the Run stage can drop its duplicate identity row.
 *
 * Renders nothing when no assessment is running, so a host can mount it
 * unconditionally alongside the plan runner bar.
 */
export function MockAssessmentRunner() {
  const { canMark: canSavePersonalization } = usePersonalizationAccess();
  const audience = mockAssessmentAudienceForAuth(useAuthOptional(), canSavePersonalization);
  const { session, problems, report, next, prev, submit, dismiss, abandon } =
    useMockAssessment(audience);
  const { openProblem, activeItemId } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  // Advanced only when a store deadline passes; the clock faces tick on their own.
  const [now, setNow] = useState(() => Date.now());
  const reportRef = useRef<HTMLElement | null>(null);
  // Submit and Abandon are one click away from the end of a 70-minute sitting;
  // both ask once, inline, before acting.
  const [confirming, setConfirming] = useState<'submit' | 'abandon' | null>(null);

  const live = session && session.submittedAt === null;
  const verificationPending = session ? mockAssessmentHasPendingVerification(session, now) : false;
  const currentId = session ? (session.itemIds[session.index] ?? null) : null;
  const currentItem = currentId ? catalog.getItem(currentId) : undefined;
  const pluginMeta = currentItem?.pluginId ? getPluginMeta(currentItem.pluginId) : undefined;
  const learningPatterns = useMemo(
    () => (currentItem ? patternRefsForItem(currentItem, pluginMeta?.pattern) : []),
    [currentItem, pluginMeta?.pattern],
  );
  const hasLearningMeta =
    !!currentItem &&
    (!!currentItem.difficulty ||
      !!pluginMeta?.difficulty ||
      !!pluginMeta?.timeComplexity ||
      !!pluginMeta?.spaceComplexity ||
      learningPatterns.length > 0);

  // Whenever the assessment moves, put the learner on that problem. The Run
  // Studio owns the draft per problem, so this is also what makes back/forward
  // lossless — nothing is unmounted-and-forgotten here.
  //
  // The first sync can be a remount over an item the learner just opened from
  // the map/browse, which must not be stolen. Skipping only that open keeps the
  // clock running so Next/Prev still move the workspace.
  const syncedItemId = useRef<string | null>(null);
  useEffect(() => {
    if (!live || !currentId) {
      syncedItemId.current = null;
      return;
    }
    const firstSync = syncedItemId.current === null;
    if (syncedItemId.current === currentId) return;
    syncedItemId.current = currentId;
    // Only an item that belongs to this assessment counts as "already there":
    // starting from the plans page (activeItemId = the catalog's first item)
    // must still open problem 1 instead of running the clock on the wrong page.
    if (
      firstSync &&
      activeItemId &&
      activeItemId !== currentId &&
      session?.itemIds.includes(activeItemId)
    ) {
      return;
    }
    openProblem(currentId);
  }, [live, currentId, activeItemId, openProblem, session]);

  const deadline =
    session && (live || verificationPending) ? nextMockDeadline(session, !!live) : null;
  useEffect(() => {
    if (deadline === null || deadline === Number.POSITIVE_INFINITY) return;
    const tick = () => {
      // Background tabs throttle timers hard, so the deadline is enforced from
      // wall time rather than from how many ticks actually fired.
      const tickedAt = Date.now();
      if (tickedAt < deadline) return;
      setNow(tickedAt);
      expireMockAssessmentVerifications(audience, tickedAt);
      expireMockAssessment(audience, tickedAt);
    };
    // A remount past the deadline (tab reopened, route change) submits now
    // rather than showing a live bar at 00:00 for a whole tick.
    tick();
    const timer = window.setInterval(tick, TICK_MS);
    // A tab woken after the deadline must submit on the way back in, not on the
    // next tick it happens to get.
    const onVisibility = () => tick();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [audience, deadline]);

  // Submitting (or the buzzer) swaps the bar for the report, which would drop
  // focus to the body and announce nothing. Moving focus into the labelled
  // region is what tells a screen-reader user the assessment is over and how it
  // went — an auto-submit has no click to hang an announcement off at all.
  const graded = !!session && session.submittedAt !== null;
  useEffect(() => {
    if (graded) reportRef.current?.focus();
  }, [graded]);

  if (!session) return null;

  if (report) {
    return (
      <section
        ref={reportRef}
        tabIndex={-1}
        className="mock-assessment-report flex flex-col gap-3 border-b border-edge bg-panel/80 px-4 py-3 outline-none"
        aria-labelledby="mock-assessment-report-title"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="mock-assessment-report-title"
            className={cn('font-semibold text-ink', chromeText.base)}
          >
            {report.title} — {report.solved} of {report.total} solved
          </h2>
          <p className={cn('text-ink3', chromeText.sm)}>
            {verificationPending ? 'Verifying latest run' : report.passed ? 'Passed' : 'Not passed'}{' '}
            · {report.scorePct}% · {formatSpent(report.elapsedMs)} used
            {report.autoSubmitted ? ' · submitted automatically when time ran out' : ''}
          </p>
        </div>

        <ul className="flex flex-col gap-1">
          {report.results.map((result) => (
            <li
              key={result.itemId}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel2/60 px-2.5 py-1.5"
            >
              {result.verdict === 'passed' ? (
                <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden />
              ) : (
                <CircleDashedIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              )}
              <span className={cn('min-w-0 flex-1 truncate text-ink', chromeText.sm)}>
                {result.title}
              </span>
              <span className={cn('text-ink3', chromeText.xs)}>
                {/* A problem the candidate never opened has no time to report —
                    this used to read "Not started · under a minute", which
                    describes a visit that did not happen. */}
                {VERDICT_LABEL[result.verdict]}
                {result.verdict === 'untouched' ? '' : ` · ${formatSpent(result.timeSpentMs)}`}
              </span>
            </li>
          ))}
        </ul>

        {report.review.length > 0 ? (
          <p className={cn('text-ink3', chromeText.sm)}>Review next: {report.review.join(', ')}.</p>
        ) : (
          <p className={cn('text-ink3', chromeText.sm)}>
            Clean sweep — every problem cleared its canonical suite inside the time budget.
          </p>
        )}

        <div>
          <button
            tabIndex={verificationPending ? -1 : 0}
            type="button"
            onClick={dismiss}
            disabled={verificationPending}
            className="rounded-lg bg-accent px-2.5 py-1 font-semibold text-[var(--accent-contrast)] disabled:opacity-50"
          >
            {verificationPending ? 'Verifying run…' : 'Close assessment'}
          </button>
        </div>
      </section>
    );
  }

  const total = session.itemIds.length;
  const currentTitle =
    problems.find((problem) => problem.itemId === currentId)?.title ?? currentId ?? '';

  return (
    <div
      role="region"
      className="mock-assessment-bar relative flex min-h-11 shrink-0 items-center gap-2 border-b border-edge bg-[var(--surface-glass)] px-2 py-1 backdrop-blur-xl sm:px-2.5"
      aria-label="Timed assessment in progress"
    >
      <MockAssessmentClock session={session} />

      <div className="mock-assessment-bar__identity flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2">
        <Tooltip label="Previous problem">
          <button
            tabIndex={0}
            type="button"
            onClick={prev}
            disabled={session.index === 0}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-edge bg-panel/60 text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-30"
            aria-label="Previous problem"
          >
            <ChevronLeftIcon className="h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
        <div className="flex min-w-0 flex-col text-center">
          <span className={cn('truncate font-medium text-ink', chromeText.sm)}>{currentTitle}</span>
          <span className={cn('tabular-nums text-ink3', chromeText.xs)}>
            {session.index + 1}/{total}
          </span>
        </div>
        <Tooltip label="Next problem">
          <button
            tabIndex={0}
            type="button"
            onClick={next}
            disabled={session.index === total - 1}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-edge bg-panel/60 text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-30"
            aria-label="Next problem"
          >
            <ChevronRightIcon className="h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
        {hasLearningMeta ? (
          <ProblemLearningMeta
            patterns={learningPatterns}
            difficulty={currentItem?.difficulty ?? pluginMeta?.difficulty}
            time={pluginMeta?.timeComplexity}
            space={pluginMeta?.spaceComplexity}
            onPatternClick={null}
            activePatternId={null}
            className="mock-assessment-bar__meta"
          />
        ) : null}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <div className="hidden w-14 sm:block">
          <MockAssessmentMeter session={session} />
        </div>
        {confirming ? (
          <div
            role="group"
            aria-label={confirming === 'submit' ? 'Confirm submission' : 'Confirm abandoning'}
            className="flex items-center gap-1.5"
          >
            <span className={cn('text-ink3', chromeText.xs)}>
              {confirming === 'submit' ? 'Submit and grade now?' : 'Discard this assessment?'}
            </span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setConfirming(null);
                if (confirming === 'submit') submit();
                else abandon();
              }}
              className={cn(
                'rounded-full px-2.5 py-0.5 font-semibold transition',
                confirming === 'submit'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-bad text-[var(--accent-contrast)]',
                chromeText.xs,
              )}
            >
              {confirming === 'submit' ? 'Submit' : 'Abandon'}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setConfirming(null)}
              className={cn(
                'rounded-full border border-edge px-2.5 py-0.5 font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink',
                chromeText.xs,
              )}
            >
              Keep going
            </button>
          </div>
        ) : (
          <>
            <Tooltip label="Abandon without grading" side="left">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirming('abandon')}
                className={cn(
                  'rounded-full border border-edge px-2.5 py-0.5 font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink',
                  chromeText.xs,
                )}
              >
                Abandon
              </button>
            </Tooltip>
            <Tooltip label="Submit and end the assessment" side="left">
              <button
                tabIndex={verificationPending ? -1 : 0}
                type="button"
                onClick={() => setConfirming('submit')}
                disabled={verificationPending}
                className={cn(
                  'rounded-full border border-edge px-2.5 py-0.5 font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-50',
                  chromeText.xs,
                )}
              >
                {verificationPending ? 'Verifying run…' : 'Submit assessment'}
              </button>
            </Tooltip>
          </>
        )}
      </div>
    </div>
  );
}
