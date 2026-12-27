import { useCallback, useEffect, useState } from 'react';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { runEngineFor, type RunResult } from '@/lib/run';
import { debugTraceSupported } from '@/lib/run/debugTrace';
import { runnerJudgeSupports, runnerVariantSupportLoaded } from '@/lib/run/verifiedLanguages';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { mockAssessmentAudienceForAuth } from '@/store/interview/mockAssessmentStore';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { useActiveReview } from '@/store/study/reviewSession';
import { runnerVariantSupportQuery } from '@/surfaces/learning/learn/problems/runnerVariantSupportQuery';
import { resolveRunCompletionAccess } from './runCompletionAccess';

interface RunMeterHandle {
  hostedPlanAllowed: boolean;
  hostedRunCapReached: boolean;
  runLocked: boolean;
  runNeedsSignIn: boolean;
  debugLocked: boolean;
  quotaLabel: string | null;
  runCost: number | null;
  debugCost: number | null;
  denial: NonNullable<RunResult['denied']> | null;
  planUnconfirmed: boolean;
  planPending: boolean;
  walletPending: boolean;
  dismiss: () => void;
  allowRun: (feature: 'code_run' | 'debug_trace', lang?: string) => boolean;
  noteCharged: (
    balance?: number,
    quota?: RunResult['quota'],
    feature?: 'code_run' | 'debug_trace',
  ) => void;
  handleDenial: (denial: NonNullable<RunResult['denied']>) => boolean;
}

export function useRunStudioAccess({
  itemId,
  contentVersion,
  lang,
  runnable,
  disabledReason,
  meter,
  planPendingLabel,
  planUnconfirmedLabel,
}: {
  itemId: string;
  contentVersion: string;
  lang: string;
  runnable: boolean;
  disabledReason: string | null;
  meter: RunMeterHandle;
  planPendingLabel: string;
  planUnconfirmedLabel: string;
}) {
  const auth = useAuthOptional();
  const { canMark: canSavePersonalization, canSave: canSaveDraft } = usePersonalizationAccess();
  const historyOwnerId = canSaveDraft
    ? auth?.userId || auth?.profile?.id || (!auth || auth.configured === false ? 'local' : null)
    : null;
  const mockAssessmentAudience = mockAssessmentAudienceForAuth(auth, canSavePersonalization);
  const activeReview = useActiveReview(auth?.userId ?? '');
  const runAttestationEnabled = useFeatureFlag('run_attestation');
  const supportReady = useAccountQuery(runnerVariantSupportQuery(itemId)).isSuccess;
  const trustedPairSupported =
    (supportReady || runnerVariantSupportLoaded(itemId)) &&
    (runnerJudgeSupports(itemId, contentVersion, lang) ||
      (contentVersion === '1.0.0' && runnerJudgeSupports(itemId, '1', lang)));
  const completionAccess = resolveRunCompletionAccess(
    auth,
    runAttestationEnabled,
    trustedPairSupported,
    meter.hostedPlanAllowed,
  );
  const verificationAudienceKey = JSON.stringify([
    auth?.configured ?? null,
    auth?.loading ?? null,
    auth?.authUnavailable ?? null,
    auth?.userId ?? null,
    auth?.identityEpoch ?? null,
    auth?.isAnonymous ?? null,
    Boolean(auth?.profile),
    completionAccess.mode,
  ]);

  const practiceAccess = useCatalogItemAccess(itemId);
  const practiceAllowed = practiceAccess.state === 'open';
  const practiceReadable = practiceAccess.state === 'locked' && practiceAccess.read === true;
  const practiceSettled = practiceAccess.state !== 'resolving';
  const isProblemRunLocked = practiceSettled && !practiceAllowed;
  const [practiceNoticeOpen, setPracticeNoticeOpen] = useState(false);
  useEffect(() => {
    if (practiceAllowed) setPracticeNoticeOpen(false);
  }, [practiceAllowed]);
  const openPracticeNotice = useCallback(() => setPracticeNoticeOpen((open) => !open), []);
  const { promptLockedAccess, planLabel } = useLockedAccessPrompt();
  const runLimits = paidRunLimitsPhrase(useRunAllowances());
  const promptProProblemLock = useCallback(() => {
    setPracticeNoticeOpen(true);
    promptLockedAccess({
      reason: auth?.profile ? 'plan' : 'sign-in',
      feature: 'this problem',
      source: 'run-studio-pro-problem',
      title: `Run this problem with ${planLabel}`,
      lede: `${planLabel} opens this problem and adds ${runLimits} and verified submissions. It also saves your learning to your account on every device.`,
    });
  }, [auth?.profile, planLabel, promptLockedAccess, runLimits]);

  const debugTraceFlag = useFeatureFlag('debug_trace');
  const debugSupported = debugTraceFlag && debugTraceSupported(lang);

  const effectiveRunLocked = meter.runLocked || isProblemRunLocked;
  const effectiveRunNeedsSignIn = isProblemRunLocked ? false : meter.runNeedsSignIn;
  const sandboxMeterHeld =
    runEngineFor(lang) === 'piston' &&
    (meter.planUnconfirmed || meter.planPending || meter.walletPending);
  const runActionReady = runnable && practiceSettled && !sandboxMeterHeld;
  const runUnavailableReason = !practiceSettled
    ? 'Checking Run access'
    : sandboxMeterHeld && meter.planUnconfirmed
      ? planUnconfirmedLabel
      : sandboxMeterHeld && meter.planPending
        ? planPendingLabel
        : sandboxMeterHeld && meter.walletPending
          ? 'Checking your tokens'
          : !runnable
            ? disabledReason
            : null;
  const handleDebugCharged = useCallback(
    (balance?: number, quota?: RunResult['quota']) =>
      meter.noteCharged(balance, quota, 'debug_trace'),
    [meter],
  );
  const expectedProfileId =
    auth && !auth.isAnonymous ? (auth.userId ?? auth.profile?.id ?? undefined) : undefined;
  const handleRunDenied = useCallback(
    (denial: NonNullable<RunResult['denied']>) => {
      if (denial.reason === 'account_changed') void auth?.refreshProfile?.();
      return meter.handleDenial(denial);
    },
    [auth, meter],
  );

  return {
    auth,
    canSavePersonalization,
    canSaveDraft,
    historyOwnerId,
    mockAssessmentAudience,
    activeReview,
    runAttestationEnabled,
    trustedPairSupported,
    meter,
    completionAccess,
    verificationAudienceKey,
    practiceAccess,
    practiceAllowed,
    practiceReadable,
    practiceSettled,
    isProblemRunLocked,
    practiceNoticeOpen,
    openPracticeNotice,
    promptProProblemLock,
    debugTraceFlag,
    debugSupported,
    effectiveRunLocked,
    effectiveRunNeedsSignIn,
    sandboxMeterHeld,
    runActionReady,
    runUnavailableReason,
    handleDebugCharged,
    expectedProfileId,
    handleRunDenied,
  };
}
