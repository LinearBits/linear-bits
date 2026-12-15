import { useCallback, useEffect, useRef, useState } from 'react';
import { isAnalyticsLanguage, trackOnce } from '@/lib/analytics/track';
import { scheduleReview } from '@/store/persistence/srs';
import type { RunResult } from '@/lib/run';
import {
  appendRunHistory,
  clearRunHistory,
  previewLine,
  readRunHistory,
  RUN_HISTORY_LIMIT,
  type RunHistoryEntry,
} from '@/store/persistence/runHistory';
import { isShapeOnlyCase, type RunTestCase, type SuiteReport } from './runStudioShared';
import type { Judge } from './judge';
import {
  classifyRunnerOutage,
  runnerOutageWarning,
  RUN_VERDICT_LABELS,
  verdictForRun,
} from '@/lib/run/runVerdict';
import { publicProblemPreview } from '@/content/publicProblemPreviews';
import { completePublicProblemFirstRun } from '@/store/acquisition/publicProblemActivation';
import type { PublicActivationFollowup } from './useRunStudioController';

export function useRunStudioHistory({
  itemId,
  methodKey,
  lang,
  persistentHistoryOwner,
  verificationAudienceKey,
  saveLocally,
  deferReviewScheduling,
  running,
  result,
  suiteReport,
  suiteRunning,
  selectedCase,
  judge,
  setWarning,
  startCooldown,
  onAudienceSwitchReset,
}: {
  itemId: string;
  methodKey: string;
  lang: string;
  persistentHistoryOwner: string | null;
  verificationAudienceKey: string;
  saveLocally: boolean;
  deferReviewScheduling: boolean;
  running: boolean;
  result: RunResult | null;
  suiteReport: SuiteReport | null;
  suiteRunning: boolean;
  selectedCase: RunTestCase | null;
  judge: Judge;
  setWarning: (warning: string | null) => void;
  startCooldown: (ms: number) => void;
  onAudienceSwitchReset: () => void;
}) {
  const [history, setHistory] = useState<RunHistoryEntry[]>(() =>
    persistentHistoryOwner ? readRunHistory(persistentHistoryOwner, itemId, methodKey) : [],
  );
  const [historyAudienceKey, setHistoryAudienceKey] = useState(verificationAudienceKey);
  const [historyOwnerKey, setHistoryOwnerKey] = useState(persistentHistoryOwner);
  const [activationFollowup, setActivationFollowup] = useState<PublicActivationFollowup | null>(
    null,
  );
  const historyResultRef = useRef<RunResult | null>(null);
  const runHistoryAudienceRef = useRef<string | null>(null);
  const previousVerificationAudienceRef = useRef(verificationAudienceKey);

  useEffect(() => {
    setHistory(
      persistentHistoryOwner ? readRunHistory(persistentHistoryOwner, itemId, methodKey) : [],
    );
    setHistoryOwnerKey(persistentHistoryOwner);
  }, [itemId, methodKey, persistentHistoryOwner]);

  useEffect(() => setActivationFollowup(null), [itemId]);

  useEffect(() => {
    if (previousVerificationAudienceRef.current === verificationAudienceKey) return;
    previousVerificationAudienceRef.current = verificationAudienceKey;
    onAudienceSwitchReset();
    runHistoryAudienceRef.current = null;
    setHistory(
      persistentHistoryOwner ? readRunHistory(persistentHistoryOwner, itemId, methodKey) : [],
    );
    setHistoryAudienceKey(verificationAudienceKey);
    setHistoryOwnerKey(persistentHistoryOwner);
    setActivationFollowup(null);
  }, [itemId, methodKey, onAudienceSwitchReset, persistentHistoryOwner, verificationAudienceKey]);

  const recordHistory = useCallback(
    (entry: RunHistoryEntry) => {
      if (persistentHistoryOwner) {
        setHistory(appendRunHistory(persistentHistoryOwner, itemId, methodKey, entry));
      } else {
        setHistory((current) => [entry, ...current].slice(0, RUN_HISTORY_LIMIT));
      }
      // Activation: the first time this visit that someone ran their own code.
      // trackOnce, because the tenth run of a session is not a tenth activation.
      trackOnce(
        'first_run',
        entry.lang && isAnalyticsLanguage(entry.lang) ? { language: entry.lang } : {},
      );

      // A run that never produced a verdict (a compile error, the runner being
      // down) is not the first attempt the follow-up congratulates; leave the
      // one-time latch for a run that did.
      if (entry.status === 'error') return;
      const activation = completePublicProblemFirstRun(itemId);
      if (!activation) return;
      const preview = publicProblemPreview(itemId);
      const nextItemId = preview?.relatedItemIds[0];
      const next = nextItemId ? publicProblemPreview(nextItemId) : null;
      if (!nextItemId || !next) return;

      const failedAttempt = entry.status === 'failed';
      if (saveLocally && failedAttempt && !deferReviewScheduling) scheduleReview(itemId, false);
      setActivationFollowup({
        nextItemId,
        nextTitle: next.title,
        reviewScheduled: saveLocally && failedAttempt && !deferReviewScheduling,
        // Set by recordCompletion, and only when a verified pass latched.
        solveSaved: false,
      });
    },
    [deferReviewScheduling, itemId, methodKey, persistentHistoryOwner, saveLocally],
  );

  const onClearHistory = useCallback(() => {
    if (persistentHistoryOwner) clearRunHistory(persistentHistoryOwner, itemId, methodKey);
    setHistory([]);
  }, [itemId, methodKey, persistentHistoryOwner]);

  // Run history: one entry per finished single run (suites append on completion above).
  useEffect(() => {
    if (running || !result || suiteReport || suiteRunning) return;
    if (historyResultRef.current === result) return;
    historyResultRef.current = result;
    // A wallet or session refusal never reached the sandbox, so there is no run
    // to record. Filed as history it read as an attempt that errored — "You are
    // out of tokens for this month." sitting in the run log next to real
    // compiler output, and counting against the learner's own record of how
    // they did. Only the soft denial is kept, because that one IS an outage the
    // history should show.
    if (result.denied && result.denied.reason !== 'unavailable') return;
    const runAudienceKey = runHistoryAudienceRef.current;
    runHistoryAudienceRef.current = null;
    if (!runAudienceKey || runAudienceKey !== verificationAudienceKey) return;
    const matchOutput = result.stdout ?? '';
    const gradedMatch =
      result.ok && selectedCase?.runnerCase
        ? judge.grade({
            caseId: selectedCase.id,
            runnerCase: selectedCase.runnerCase,
            stdout: matchOutput,
          })
        : null;
    const outputMatches =
      gradedMatch && selectedCase && isShapeOnlyCase(selectedCase) ? null : gradedMatch;
    const actualOutput = result.stdout || result.stderr || result.error || '';
    const verdict = verdictForRun(result, outputMatches);
    recordHistory({
      at: Date.now(),
      status:
        result.error || !result.ok
          ? 'error'
          : outputMatches === true
            ? 'passed'
            : outputMatches === false
              ? 'failed'
              : 'ran',
      caseLabel: selectedCase?.label ?? 'Custom',
      ms: result.timeMs,
      // A kill leaves no stdout/stderr at all, so the preview would be blank.
      preview: previewLine(actualOutput) || (verdict ? RUN_VERDICT_LABELS[verdict] : ''),
      lang,
      // No `code` here on purpose: only a graded suite run is a submission, so
      // the source of a single case would occupy the ring's small code budget
      // without any surface ever reading it back.
      ...(verdict ? { verdict } : {}),
    });
    // A single run is one request against the proxy's 15/60s budget, so this is
    // where the learner actually hits the limiter.
    const outage = classifyRunnerOutage(result.error);
    if (!outage) return;
    startCooldown(outage.cooldownMs);
    // A disabled Run button counting down needs a sentence next to it; without a
    // cooldown the results pane already carries the runner's own message.
    if (outage.cooldownMs > 0) setWarning(runnerOutageWarning(outage));
  }, [
    judge,
    lang,
    recordHistory,
    result,
    running,
    selectedCase,
    setWarning,
    startCooldown,
    suiteReport,
    suiteRunning,
    verificationAudienceKey,
  ]);

  return {
    history:
      historyAudienceKey === verificationAudienceKey && historyOwnerKey === persistentHistoryOwner
        ? history
        : [],
    activationFollowup,
    setActivationFollowup,
    recordHistory,
    onClearHistory,
    runHistoryAudienceRef,
  };
}
