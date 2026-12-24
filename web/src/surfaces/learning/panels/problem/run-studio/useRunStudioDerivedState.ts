import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import type { RunResult } from '@/lib/run';
import { verdictForRun } from '@/lib/run/runVerdict';
import type { RunTestCase, SuiteReport } from './runStudioShared';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import type { useAuthOptional } from '@/platform/session/authContext';
import type { HostedLab } from './hostedLab';
import { programLineOffset } from './compilerLines';
import { confirmCodeReset } from './resetConfirm';
import {
  actualOutputForResult,
  buildLineDecorations,
  buildResultStatus,
  buildTestEvidence,
  consoleToneFor,
  matchOutputForResult,
  outputMatchesForCase,
} from './runStudioDerived';
import { useRunQuickCodeActions } from './useRunQuickCodeActions';
import type { useRunStudioActions } from './useRunStudioActions';
import type { useDebugSession } from './useDebugSession';
import type { buildRunnableProgram } from '@/lib/run';

type PreparedProgram = ReturnType<typeof buildRunnableProgram>;

export function useRunStudioDerivedState({
  itemId,
  analyticsPattern,
  lang,
  methodKey,
  reference,
  variants,
  active,
  codeApproachLabel,
  targetTime,
  draft,
  draftRef,
  displayDraft,
  prepared,
  result,
  running,
  clear,
  selectedCase,
  suiteRunning,
  suiteReport,
  suiteSource,
  canonicalCaseCount,
  passedCaseIds,
  gradedCases,
  practiceAllowed,
  expectedProfileId,
  onLockedPractice,
  trackedResetToSolution,
  meter,
  auth,
  actions,
  debug,
  handleRunDenied,
}: {
  itemId: string;
  analyticsPattern: string | undefined;
  lang: string;
  methodKey: string;
  reference: string;
  variants: CodeVariant[];
  active: number;
  codeApproachLabel: string | undefined;
  targetTime: string | undefined;
  draft: string;
  draftRef: MutableRefObject<string>;
  displayDraft: string;
  prepared: PreparedProgram;
  result: RunResult | null;
  running: boolean;
  clear: () => void;
  selectedCase: RunTestCase | null;
  suiteRunning: boolean;
  suiteReport: SuiteReport | null;
  suiteSource: string | null;
  canonicalCaseCount: number;
  passedCaseIds: ReadonlySet<string>;
  gradedCases: RunTestCase[];
  practiceAllowed: boolean;
  expectedProfileId: string | undefined;
  onLockedPractice: () => void;
  trackedResetToSolution: () => void;
  meter: {
    handleDenial: (denial: NonNullable<RunResult['denied']>) => boolean;
    noteCharged: (
      balance: number | undefined,
      quota: RunResult['quota'] | undefined,
      feature?: 'code_run' | 'debug_trace',
    ) => void;
    allowRun: (feature: 'code_run' | 'debug_trace', lang?: string) => boolean;
  };
  auth: ReturnType<typeof useAuthOptional>;
  actions: ReturnType<typeof useRunStudioActions>;
  debug: ReturnType<typeof useDebugSession>;
  handleRunDenied: (denial: NonNullable<RunResult['denied']>) => unknown;
}) {
  // A denial is not a failed program: the run never reached the sandbox, so the
  // console must not paint a verdict for it. The result is dropped and the
  // wallet's own answer — sign in, or an empty wallet — stands in its place. A
  // run that DID reach the sandbox was paid for, so the header chip is told.
  const settledRunRef = useRef<RunResult | null>(null);
  useEffect(() => {
    if (!result || running || settledRunRef.current === result) return;
    settledRunRef.current = result;
    if (result.denied) {
      if (result.denied.reason === 'account_changed') void auth?.refreshProfile?.();
      if (meter.handleDenial(result.denied)) clear();
      return;
    }
    const runVerdict = verdictForRun(result, outputMatchesForCase(result, selectedCase));
    recordEngagement('run_completed', {
      section: 'problem',
      feature: 'code_editor',
      outcome: runVerdict ?? 'ungraded',
      problemId: itemId,
      pattern: analyticsPattern,
    });
    // The server's own post-debit figure when the run carried one, so the chip
    // lands on the right number rather than the last one it read; likewise
    // today's remaining runs for a Free member.
    meter.noteCharged(result.charged?.balance, result.quota);
  }, [analyticsPattern, auth, clear, itemId, meter, result, running, selectedCase]);

  const actualOutput = actualOutputForResult(result);
  const matchOutput = matchOutputForResult(result);
  const outputMatches = outputMatchesForCase(result, selectedCase);
  const verdict = result ? verdictForRun(result, outputMatches) : null;
  // Compiler diagnostics count lines in the harnessed program; the editor does not
  // have those lines. Aligning the two is the only way the reported line is usable.
  // Paired with the draft `prepared` was built from, so it re-splits the program
  // only when the debounced build lands rather than on every keystroke.
  const compileLineOffset = useMemo(
    () => (prepared.ok ? programLineOffset(prepared.program.source, displayDraft) : 0),
    [displayDraft, prepared],
  );
  // The reference diff is O(lines²); like the harness it follows the debounced draft.
  const { referenceDiff, lineDecorations } = useMemo(
    () =>
      buildLineDecorations({
        draft: displayDraft,
        reference,
        referenceOpen: actions.referenceOpen,
        referenceTab: actions.referenceTab,
        ignoreSpaces: actions.diffIgnoreSpaces,
        ignoreNewlines: actions.diffIgnoreNewlines,
        debugMode: actions.viewingTrace,
        debugStatus: debug.status,
        debugLine: debug.currentStep?.line,
      }),
    [
      displayDraft,
      reference,
      actions.referenceOpen,
      actions.referenceTab,
      actions.diffIgnoreSpaces,
      actions.diffIgnoreNewlines,
      actions.viewingTrace,
      debug.status,
      debug.currentStep?.line,
    ],
  );
  const draftLines = useMemo(() => draft.split('\n'), [draft]);
  // The dock's one-click Reset replaced a long, synced draft with no prompt;
  // it now asks under the same rule as the gear menu's "Reset recall".
  const draftLineCount = draftLines.length;
  const confirmedDockReset = useCallback(async () => {
    if (await confirmCodeReset(draftLineCount)) trackedResetToSolution();
  }, [draftLineCount, trackedResetToSolution]);
  const resultStatus = buildResultStatus({
    suiteRunning,
    suiteReport,
    canonicalCaseCount,
    running,
    result,
    verdict,
  });
  const consoleTone = consoleToneFor({
    suiteRunning,
    running,
    suiteReport,
    result,
    verdict,
    outputMatches,
  });
  // Same source the Reflect stage reviews against, so the two mounts cannot
  // disagree about what this problem's published reference and bound are.
  const solutionReview = useMemo(
    () => ({
      itemId: itemId,
      reference,
      language: lang,
      // Opening a problem opens every approach to it, so the review always gets
      // whatever alternates the bundle carries.
      alternateReferences: variants.filter((_, index) => index !== active),
      targetTime,
      referenceApproachLabel: codeApproachLabel,
      verifiedCode: suiteSource ?? undefined,
      readCurrentDraft: () => draftRef.current,
    }),
    [
      active,
      codeApproachLabel,
      draftRef,
      itemId,
      lang,
      targetTime,
      reference,
      suiteSource,
      variants,
    ],
  );
  const testEvidence = useMemo(
    () =>
      buildTestEvidence({
        suiteRunning,
        running,
        suiteReport,
        result,
        selectedCase,
        matchOutput,
        passedCaseIds,
        gradedCases,
        canonicalCaseCount,
      }),
    [
      suiteRunning,
      running,
      suiteReport,
      result,
      selectedCase,
      matchOutput,
      passedCaseIds,
      gradedCases,
      canonicalCaseCount,
    ],
  );

  const hostedLab = useMemo<HostedLab>(
    () => ({
      slug: itemId,
      lang,
      readDraft: () => draftRef.current,
      expectedProfileId,
      allowRun: () => {
        if (!practiceAllowed) {
          onLockedPractice();
          return false;
        }
        return meter.allowRun('code_run', lang);
      },
      noteCharged: (balance, quota) => meter.noteCharged(balance, quota, 'code_run'),
      handleDenial: (denial) => {
        handleRunDenied(denial);
      },
    }),
    [
      draftRef,
      expectedProfileId,
      handleRunDenied,
      itemId,
      lang,
      meter,
      onLockedPractice,
      practiceAllowed,
    ],
  );
  const quickCodeActions = useRunQuickCodeActions({
    itemId: itemId,
    methodKey,
    lang,
    practiceAllowed,
    onLockedPractice,
    editorViewRef: actions.editorViewRef,
    languageAutocompleteEnabled: actions.languageAutocompleteEnabled,
    setAutocomplete: actions.setAutocomplete,
    ghostEnabled: actions.ghostEnabled,
    setGhost: actions.setGhost,
    referenceOpen: actions.referenceOpen,
    setReferenceOpen: actions.setReferenceOpen,
    showHarness: actions.showHarness,
    setShowHarness: actions.setShowHarness,
    copyCode: actions.copyCode,
  });

  return {
    actualOutput,
    matchOutput,
    outputMatches,
    verdict,
    compileLineOffset,
    referenceDiff,
    lineDecorations,
    draftLines,
    confirmedDockReset,
    resultStatus,
    consoleTone,
    solutionReview,
    testEvidence,
    hostedLab,
    quickCodeActions,
  };
}
