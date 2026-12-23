import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClockIcon, LogInIcon } from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import {
  useCatalogItemVerdict,
  useIsPracticeBlocked,
  withheldLockReason,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import {
  authorizePremiumLearningOperation,
  premiumOperationRefusalMessage,
} from '@/platform/api/learningApi';
import { usePremiumActionIntentHandler } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import {
  TIMED_ASSESSMENTS,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { useUnlockOffer } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  TOKEN_ACTION_TIMED_ASSESSMENT,
  TOKEN_TARGET_ASSESSMENT,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  MOCK_DURATION_MINUTES,
  MOCK_PROBLEM_COUNT,
  type MockCandidate,
} from '@/store/interview/mockAssessment';
import {
  beginMockAssessment,
  mockAssessmentAudienceForAuth,
  useMockAssessment,
} from '@/store/interview/mockAssessmentStore';
import { countLabel } from '@/lib/utils/plural';

// Learner-facing: "Add a few coding problems" was an instruction only an
// author could act on.
const NOTHING_GRADABLE =
  'None of these problems can be auto-scored yet, so there is nothing a timed assessment could grade. Try another plan.';

/**
 * Starts the timed multi-problem assessment the plan copy advertises.
 *
 * The pool is the plan's own problems, minus two kinds the mock must never draw:
 * anything with no canonical suite (it would score zero however well it was
 * answered) and anything this viewer may not PRACTICE. Readability is not the
 * bar here — a problem the viewer can only read still cannot be run, judged or
 * graded, so on a timed clock it is an unanswerable question.
 */
export function MockAssessmentStartButton({
  planId,
  planTitle,
  itemIds,
  className,
  compact = false,
}: {
  planId: string;
  planTitle: string;
  itemIds: readonly string[];
  className?: string;
  compact?: boolean;
}) {
  const auth = useAuthOptional();
  const { canMark: canSavePersonalization } = usePersonalizationAccess();
  const audience = mockAssessmentAudienceForAuth(auth, canSavePersonalization);
  const planRequestKey = useMemo(
    () => JSON.stringify([planId, planTitle, itemIds]),
    [planId, planTitle, itemIds],
  );
  const { catalog } = useCatalog();
  const { session } = useMockAssessment(audience);
  const isPracticeBlocked = useIsPracticeBlocked();
  const timedAssessments = usePremiumFeature(TIMED_ASSESSMENTS);
  // An assessment is a priced purchase, not a plan feature: the flag is the
  // unlimited answer, and one 3-token unlock buys this plan's assessment for
  // the rest of the token period. `outcome === 'open'` covers both.
  const assessmentOffer = useUnlockOffer({
    action: TOKEN_ACTION_TIMED_ASSESSMENT,
    targetKind: TOKEN_TARGET_ASSESSMENT,
    targetId: planId,
  });
  const entitled = timedAssessments.allowed || assessmentOffer.outcome === 'open';
  // Learning tokens are retired (migration 270): a withheld problem names the
  // plan that opens it, never a price or a balance.
  const withheldAsk = 'need Pro';
  const withheldPool =
    'None of these problems are open yet, so there is nothing an assessment could grade. Pro opens them.';
  const [error, setError] = useState<string | null>(null);
  const [authorizing, setAuthorizing] = useState(false);
  const mountedRef = useRef(false);
  const authorizingRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const candidatePoolKey = useMemo(
    () =>
      JSON.stringify(
        itemIds.map((id) => {
          const item = catalog.getItem(id);
          return [id, item?.kind, item?.title, item?.tags?.[0], isPracticeBlocked(id)];
        }),
      ),
    [itemIds, catalog, isPracticeBlocked],
  );

  // Runner-case counts come from the problem briefs, whose generated data is
  // ~73 KiB gz — loaded behind a dynamic import so this button does not drag
  // it onto the plans route's first paint.
  const [candidateResult, setCandidateResult] = useState<{
    key: string;
    candidates: MockCandidate[];
  } | null>(null);
  const candidates = candidateResult?.key === candidatePoolKey ? candidateResult.candidates : null;
  const [poolError, setPoolError] = useState(false);
  const [poolAttempt, setPoolAttempt] = useState(0);
  useEffect(() => {
    if (!entitled) return;
    let cancelled = false;
    setPoolError(false);
    void import('@/content/problemBriefs')
      .then(({ briefFor }) => {
        if (cancelled) return;
        const out: MockCandidate[] = [];
        for (const id of itemIds) {
          const item = catalog.getItem(id);
          if (!item || item.kind !== 'problem') continue;
          if (isPracticeBlocked(id)) continue;
          out.push({
            itemId: id,
            title: item.title ?? id,
            runnerCaseCount: briefFor(item).runnerCases.length,
            ...(item.tags?.[0] ? { topic: item.tags[0] } : {}),
          });
        }
        setCandidateResult({ key: candidatePoolKey, candidates: out });
      })
      .catch(() => {
        // Navigation / test teardown abort the chunk load too; only a mounted
        // button gets the error, with a retry that re-keys this effect.
        if (cancelled) return;
        setPoolError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [candidatePoolKey, catalog, entitled, itemIds, isPracticeBlocked, poolAttempt]);

  const gradable = (candidates ?? []).filter((candidate) => candidate.runnerCaseCount > 0).length;
  const problemCount = useMemo(
    () => itemIds.filter((id) => catalog.getItem(id)?.kind === 'problem').length,
    [catalog, itemIds],
  );
  const withheld = useMemo(
    () =>
      itemIds.filter((id) => catalog.getItem(id)?.kind === 'problem' && isPracticeBlocked(id))
        .length,
    [catalog, itemIds, isPracticeBlocked],
  );
  const verdictFor = useCatalogItemVerdict();
  const withheldReason = useMemo(
    () =>
      withheldLockReason(
        itemIds.filter((id) => catalog.getItem(id)?.kind === 'problem'),
        verdictFor,
      ),
    [catalog, itemIds, verdictFor],
  );
  const { promptLockedAccess, reloadWallet } = useLockedAccessPrompt();
  const entitlements = useOptionalEntitlements();
  // The catalog verdict is "plan" whenever practice is closed, including while
  // the wallet has not answered. That is not the same as an empty allowance.
  // A failed plan read also forces the wallet to look unknown, so name that
  // hold before blaming the token balance.
  const planUnread = entitlements?.meError === true && assessmentOffer.signedIn;
  const planStillUnread = planPayloadUnread(entitlements) && assessmentOffer.signedIn;
  const withheldWalletHold =
    assessmentOffer.signedIn &&
    (assessmentOffer.walletPending ||
      assessmentOffer.walletKnown === false ||
      planUnread ||
      planStillUnread);

  const requestContextRef = useRef({
    audience,
    planRequestKey,
    session,
    timedAssessmentsAllowed: entitled,
    candidates,
    gradable,
  });
  requestContextRef.current = {
    audience,
    planRequestKey,
    session,
    timedAssessmentsAllowed: entitled,
    candidates,
    gradable,
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestGenerationRef.current += 1;
      authorizingRef.current = false;
    };
  }, []);

  useEffect(() => {
    requestGenerationRef.current += 1;
    if (!authorizingRef.current) return;
    authorizingRef.current = false;
    setAuthorizing(false);
  }, [audience, planRequestKey, session, entitled]);

  const onStart = useCallback(async () => {
    const requestedAudience = audience;
    if (
      !mountedRef.current ||
      authorizingRef.current ||
      !entitled ||
      !requestedAudience ||
      candidates === null ||
      gradable === 0 ||
      session !== null
    ) {
      return;
    }
    const generation = ++requestGenerationRef.current;
    const requestedPlanKey = planRequestKey;
    authorizingRef.current = true;
    setAuthorizing(true);

    const requestIsCurrent = () => {
      const current = requestContextRef.current;
      return (
        mountedRef.current &&
        requestGenerationRef.current === generation &&
        current.audience === requestedAudience &&
        current.planRequestKey === requestedPlanKey &&
        current.session === null &&
        current.timedAssessmentsAllowed &&
        current.candidates !== null &&
        current.gradable > 0
      );
    };

    try {
      // Enforcement boundary, not a formality: the mock is driven entirely by
      // the browser's clock. The plan id goes with it because that is what a
      // token unlock was bought against — without it the server sees only the
      // subscription flag and refuses a learner the assessment they just paid
      // three tokens for.
      const authorization = await authorizePremiumLearningOperation('timed-assessments', planId);
      if (!requestIsCurrent()) return;
      if (!authorization.ok || authorization.data?.authorized !== true) {
        setError(premiumOperationRefusalMessage('timed-assessments', authorization));
        return;
      }
      const currentCandidates = requestContextRef.current.candidates;
      if (currentCandidates === null) return;
      const started = beginMockAssessment(requestedAudience, {
        id: planId,
        title: `${planTitle} assessment`,
        candidates: currentCandidates,
      });
      if (requestIsCurrent()) setError(started ? null : NOTHING_GRADABLE);
    } catch {
      if (requestIsCurrent()) {
        setError('Timed assessments could not be authorized. Refresh your plan and try again.');
      }
    } finally {
      if (mountedRef.current && requestGenerationRef.current === generation) {
        authorizingRef.current = false;
        setAuthorizing(false);
      }
    }
  }, [audience, candidates, entitled, gradable, planId, planRequestKey, planTitle, session]);

  usePremiumActionIntentHandler(
    useCallback(
      (intent) => {
        if (
          intent.kind !== 'start-timed-assessment' ||
          intent.planId !== planId ||
          !entitled ||
          authorizing ||
          candidates === null ||
          gradable === 0 ||
          audience === null ||
          session !== null
        ) {
          return false;
        }
        void onStart();
        return true;
      },
      [audience, authorizing, candidates, entitled, gradable, onStart, planId, session],
    ),
  );

  const assessmentStatusText =
    candidates === null
      ? null
      : gradable > 0
        ? `${countLabel(Math.min(gradable, MOCK_PROBLEM_COUNT), 'problem')}, ${MOCK_DURATION_MINUTES} minutes, one clock. Review only after you submit.${
            withheld > 0
              ? ` ${countLabel(withheld, 'problem')} in this plan ${withheld === 1 ? 'is' : 'are'} not open to you and will not be drawn.`
              : ''
          }`
        : withheld > 0 && withheld === problemCount
          ? withheldReason === 'sign-in'
            ? 'Practicing these problems needs a free account, so there is nothing an assessment could grade yet.'
            : withheldWalletHold
              ? assessmentOffer.walletPending
                ? 'Checking your tokens before these problems can be included.'
                : planStillUnread
                  ? 'Checking your plan before these problems can be included.'
                  : planUnread
                    ? 'These problems stayed shut because we could not confirm your plan. Nothing was charged, so there is nothing an assessment could grade yet.'
                    : 'These problems stayed shut because your token balance could not be read. Nothing was spent, so there is nothing an assessment could grade yet.'
              : withheldPool
          : withheld > 0
            ? withheldWalletHold
              ? assessmentOffer.walletPending
                ? `${countLabel(withheld, 'problem')} here ${withheld === 1 ? 'is' : 'are'} waiting while your tokens load, and the rest have no test suite — so there is nothing an assessment could grade.`
                : planStillUnread
                  ? `${countLabel(withheld, 'problem')} here ${withheld === 1 ? 'is' : 'are'} waiting while your plan loads, and the rest have no test suite — so there is nothing an assessment could grade.`
                  : planUnread
                    ? `${countLabel(withheld, 'problem')} here stayed shut because we could not confirm your plan, and the rest have no test suite — nothing was charged, so there is nothing an assessment could grade.`
                    : `${countLabel(withheld, 'problem')} here stayed shut because your token balance could not be read, and the rest have no test suite — nothing was spent, so there is nothing an assessment could grade.`
              : `${countLabel(withheld, 'problem')} here ${withheldReason === 'sign-in' ? 'need a free account' : withheldAsk}, and the rest have no test suite — so there is nothing an assessment could grade.`
            : 'Needs at least one problem with a test suite.';

  if (!entitled) {
    if (timedAssessments.loading || !timedAssessments.resolved) {
      return (
        <div
          className={cn(compact ? 'min-h-7' : 'min-h-10', className)}
          data-testid="timed-assessments-gate-loading"
          aria-hidden="true"
        />
      );
    }
    if (planStillUnread) {
      return (
        <p className={cn('text-ink3', chromeText.xs, className)} role="status">
          Checking your plan…
        </p>
      );
    }
    if (assessmentOffer.ask === 'sign-in') {
      // Sign-in comes first: the account may already hold Pro.
      const mockLede = `A four-problem, ${MOCK_DURATION_MINUTES}-minute mock with one clock. It comes with Pro.`;
      return (
        <div
          className={cn('flex flex-col items-start', compact ? 'gap-0' : 'gap-1.5', className)}
          data-testid="timed-assessments-signin"
        >
          {compact ? (
            <span className="sr-only">{mockLede}</span>
          ) : (
            <p className={cn('text-ink3', chromeText.xs)}>{mockLede}</p>
          )}
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              promptLockedAccess({
                reason: 'sign-in',
                feature: 'timed assessments',
                source: 'locked-timed-assessment',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            <LogInIcon className="h-3.5 w-3.5" aria-hidden />
            Sign in
          </button>
        </div>
      );
    }
    // The upsell resolves the rest of the ladder itself: the spend becomes the
    // button whenever the balance covers it, and the plan drops to a quiet line.
    return (
      <PremiumFeatureUpsell
        compact={compact}
        feature={TIMED_ASSESSMENTS}
        title="Timed assessment"
        lede="Run a four-problem, 70-minute mock with one clock — review only after you submit."
        token={{
          action: TOKEN_ACTION_TIMED_ASSESSMENT,
          targetKind: TOKEN_TARGET_ASSESSMENT,
          targetId: planId,
        }}
        tokenLabel="this assessment"
        intent={{ kind: 'start-timed-assessment', planId }}
        {...(className != null ? { className } : {})}
      />
    );
  }

  const startLabel = session
    ? compact
      ? 'In progress'
      : 'Assessment in progress'
    : compact
      ? 'Start mock'
      : 'Start timed assessment';

  return (
    <div className={cn('flex flex-col', compact ? 'gap-0' : 'gap-1', className)}>
      <button
        tabIndex={0}
        type="button"
        onClick={() => void onStart()}
        disabled={authorizing || gradable === 0 || audience === null || session !== null}
        aria-label={compact && !session ? 'Start timed assessment' : undefined}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg border border-edge font-medium text-ink3 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink disabled:opacity-40',
          compact ? 'px-2 py-1 text-[length:var(--fs-xs)]' : 'px-3 py-1.5 text-sm',
        )}
      >
        <AlarmClockIcon className="h-3.5 w-3.5" aria-hidden />
        {startLabel}
      </button>
      {/* Copy waits for the async candidate pool — a "needs a test suite"
          verdict must not flash while the briefs chunk is still loading. */}
      {entitled && candidates === null && !compact ? (
        poolError ? (
          <p role="alert" className={cn('text-bad', chromeText.xs)}>
            The problem list could not load.{' '}
            <button
              tabIndex={0}
              type="button"
              className="font-semibold text-ink underline"
              onClick={() => setPoolAttempt((attempt) => attempt + 1)}
            >
              Try again
            </button>
          </p>
        ) : (
          <p className={cn('text-ink3', chromeText.xs)} aria-live="polite">
            Preparing problems…
          </p>
        )
      ) : null}
      {assessmentStatusText !== null ? (
        compact && gradable > 0 ? (
          <span className="sr-only">{assessmentStatusText}</span>
        ) : (
          <p
            className={cn(
              'text-ink3',
              chromeText.xs,
              compact && gradable === 0 && 'max-w-[11rem] leading-snug',
            )}
          >
            {assessmentStatusText}
          </p>
        )
      ) : null}
      {planUnread ? (
        <button
          tabIndex={0}
          type="button"
          className="text-left text-[length:var(--fs-xs)] font-semibold text-ink underline"
          onClick={() => void entitlements?.refresh?.()}
        >
          Check again
        </button>
      ) : assessmentOffer.signedIn &&
        assessmentOffer.walletKnown === false &&
        !assessmentOffer.walletPending ? (
        <button
          tabIndex={0}
          type="button"
          className="text-left text-[length:var(--fs-xs)] font-semibold text-ink underline"
          onClick={() => void reloadWallet()}
        >
          Try again
        </button>
      ) : null}
      {candidates !== null &&
      withheld > 0 &&
      withheldReason &&
      !withheldWalletHold &&
      !(compact && gradable > 0) ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            promptLockedAccess({
              reason: withheldReason,
              feature: 'every problem in this plan',
              source: 'locked-mock-pool',
            })
          }
          className={cn('self-start font-medium text-accent hover:underline', chromeText.xs)}
        >
          {withheldReason === 'sign-in'
            ? 'Sign in free to include them'
            : 'Unlock them for the assessment'}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className={cn('text-bad', chromeText.xs)}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
