import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { CoinsIcon, SparklesIcon } from 'lucide-react';
// runnerTypes directly: the `@/lib/run` barrel drags the Go/Java/Python harness
// builders (~44 KB gzip) into whatever chunk imports it for one lookup.
import { insufficientTokenMessage } from '@/lib/run/runToken';
import { usageRefillLabel } from '@/platform/api/usageLimitApi';
import { runEngineFor, type RunDenial, type RunQuotaInfo } from '@/lib/run/runnerTypes';
import { cn } from '@/lib/utils/cn';
import { plural } from '@/lib/utils/plural';
import {
  codeRunUpgradeTitle,
  useCodeRunAccess,
} from '@/surfaces/learning/learn/premium/useCodeRunAccess';
import {
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { runQuotaLabel } from '@/surfaces/learning/learn/premium/useRunQuota';
import { useTokens } from '@/hooks/useTokens';
import { useStaffAccess } from '@/store/billing/staffAccess';

/** Run actions that can carry a server price during a policy rollback. */
type RunTokenAction = 'code_run' | 'debug_trace';

/**
 * The wallet, as the Run and Debug controls need to see it.
 *
 * Runs and traces are limited by the plan, not priced in tokens. If a server
 * temporarily advertises an active price, the controls can still show and
 * enforce that price; the server remains the authority for the final run-token
 * verdict.
 *
 * Prices are never constants here — they come from `billing.token_prices` with
 * the token state, so an operator can reprice a run without shipping a client.
 * A price that has not arrived yet is `null`, and the caller shows the plain
 * label rather than inventing a number.
 */
export interface RunMeter {
  /** True only for a viewer who actually spends tokens to run code. */
  metered: boolean;
  /**
   * Running code is Pro. True once the viewer is known not to hold it: the
   * Run controls stay clickable and open the sign-in or Pro prompt instead.
   */
  runLocked: boolean;
  hostedPlanAllowed: boolean;
  hostedRunCapReached: boolean;
  /** With `runLocked`: the viewer is anonymous, so sign-in comes first. */
  runNeedsSignIn: boolean;
  /**
   * The viewer's plan lacks `debug_trace`: Debug controls stay clickable (the
   * click opens the upgrade prompt) and wear the small Pro lock.
   */
  debugLocked: boolean;
  /**
   * "7 of 10 runs left today" for a Free member on the daily allowance; null
   * for unlimited plans, guests, and while the allowance has not answered.
   */
  quotaLabel: string | null;
  /**
   * Signed in, and the wallet has not answered yet. Sandbox runs wait; a
   * browser language does not, because it is never charged.
   */
  walletPending: boolean;
  /**
   * Signed in and `/api/billing/me` failed. A complimentary plan lives only on
   * that payload, so a sandbox run waits instead of debiting tokens.
   */
  planUnconfirmed: boolean;
  /**
   * Signed in and `/api/billing/me` has not answered yet. A sandbox run waits
   * so a complimentary plan is not debited before it arrives.
   */
  planPending: boolean;
  /** Server price of one sandbox execution; null when nothing is metered here. */
  runCost: number | null;
  /** Server price of one step-through trace; null when nothing is metered here. */
  debugCost: number | null;
  /** The empty-wallet denial currently on screen, or null. */
  denial: RunDenial | null;
  /**
   * Pre-flight: true when this run may proceed. Returns false — and raises the
   * out-of-tokens notice — only when the wallet is KNOWN to be short. A client
   * that could not load a balance, or a deployment with no price row, never
   * blocks here: the server's own answer is the authority, and guessing would
   * break runs that were going to work. Pass `lang` wherever it is known: a
   * plain language run in the browser costs no sandbox time and is not charged.
   * Browser-local plain runs stay in the worker. Step-through debug traces
   * require the `debug_trace` entitlement on both hosted and browser-local JS.
   */
  allowRun: (action: RunTokenAction, lang?: string) => boolean;
  /**
   * Answers a denial the server actually returned. False means "not mine" —
   * `unavailable` is a broken runner, and the caller keeps its outage treatment
   * rather than telling the learner to buy something.
   */
  handleDenial: (denial: RunDenial) => boolean;
  dismiss: () => void;
  /**
   * Repaint the balance after a charged run. Pass the server's post-debit
   * figure where the result carries one (`RunResult.charged.balance`) and the
   * number moves in the same frame; without it this can only refetch, and the
   * chip shows a stale balance until that lands.
   */
  noteCharged: (balance?: number, quota?: RunQuotaInfo, action?: RunTokenAction) => void;
}

/** Shown when a sandbox run is held because the plan has not answered yet. */
export const RUN_PLAN_PENDING = 'Checking your plan…';
/** Shown when a sandbox run is held because the plan payload failed to load. */
export const RUN_PLAN_UNCONFIRMED = 'We could not confirm your plan just now. Nothing was spent.';

function tokenWord(count: number): string {
  return plural(count, 'token');
}

const NOTICE_CLASS =
  'flex flex-col items-start gap-2 rounded-xl border border-edge bg-panel2/70 px-3.5 py-3';
const DISMISS_CLASS =
  'rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink2 transition hover:bg-panel2';

/**
 * "costs 3 tokens", or null when this viewer is not charged for the action —
 * an unlimited plan, an anonymous visitor, or prices that have not arrived.
 * Callers render nothing at all on null rather than guessing a number.
 */
export function tokenCostLabel(cost: number | null | undefined): string | null {
  if (typeof cost !== 'number' || cost <= 0) return null;
  return `costs ${cost} ${tokenWord(cost)}`;
}

/**
 * Wallet-aware Run/Debug controls for one surface.
 *
 * `feature` is what is being withheld ("the Run stage"), spoken in the sign-in
 * and upgrade dialogs; `source` tags those dialogs for telemetry.
 */
export function useRunMeter(feature: string, source: string, lang?: string): RunMeter {
  const tokens = useTokens();
  const staff = useStaffAccess();
  const entitlements = useOptionalEntitlements();
  const runAccess = useCodeRunAccess(`${source}-run`);
  const { executionPolicyInactive } = runAccess;
  const runPrice = tokens.costOf('code_run');
  const debugPrice = tokens.costOf('debug_trace');
  const hasActivePrice = (runPrice ?? 0) > 0 || (debugPrice ?? 0) > 0;
  // Only a signed-in, metered, non-staff viewer waits on the plan payload.
  const planGated = hasActivePrice && tokens.signedIn && !tokens.unlimited && !staff;
  const planUnconfirmed = planGated && entitlements?.meError === true;
  const planPending = planGated && planPayloadUnread(entitlements);
  // Signed in, and the wallet has neither answered nor failed.
  const walletUnanswered =
    tokens.signedIn && !tokens.unlimited && !tokens.available && !tokens.errored;
  const { promptLockedAccess } = useLockedAccessPrompt();
  const runAllowances = useRunAllowances(runAccess.planId);
  const { requestRun } = runAccess;
  const browserRun = lang !== undefined && runEngineFor(lang) === 'worker';
  const runLocked = !browserRun && !runAccess.allowed && !runAccess.pending;
  const hostedRunCapReached =
    !executionPolicyInactive &&
    Boolean(runAccess.quota.isPro) &&
    runAccess.quota.ready &&
    runAccess.quota.limit > 0 &&
    runAccess.quota.exhausted;
  const hostedPlanAllowed =
    executionPolicyInactive ||
    (!runAccess.needsSignIn && !runAccess.allowanceMetered && !runAccess.pending);
  const [denial, setDenial] = useState<RunDenial | null>(null);

  const metered = hasActivePrice && tokens.available && !tokens.unlimited;
  const { balance } = tokens;
  const quotaErrored = runAccess.quota.errored;
  // The notice is local state. A plan purchase or a portal change makes the
  // wallet unlimited, and a grant can refill it, but neither of those events
  // passed through this hook — so the "out of tokens" card stayed up over a
  // learner who could run again.
  useEffect(() => {
    setDenial((current) => {
      if (!current) return current;
      if (current.reason === 'unavailable') return quotaErrored ? current : null;
      if (!metered) return null;
      const cost = current.cost;
      if (current.reason === 'insufficient' && typeof cost === 'number' && balance >= cost) {
        return null;
      }
      return current;
    });
  }, [balance, metered, quotaErrored]);
  const { allowance, periodEnd, costOf, noteCharged: noteTokensCharged } = tokens;

  const { debugAllowed, requestDebug } = runAccess;
  // The Debug button is the `debug_trace` entitlement, which the admin can move
  // off Free; the meter below still caps the traces a plan holds.
  const debugPlan = useFeaturePlanPrompt('debug_trace', `${source}-debug`);
  const allowRun = useCallback(
    (action: RunTokenAction, lang?: string) => {
      const inBrowser = lang !== undefined && runEngineFor(lang) === 'worker';
      if (action === 'debug_trace') {
        if (debugPlan.locked) {
          debugPlan.prompt();
          return false;
        }
        if (inBrowser) return true;
        if (!debugAllowed && !requestDebug()) return false;
      } else {
        if (inBrowser) return true;
        if (!requestRun()) return false;
      }
      const cost = costOf(action);
      if (cost === null || cost <= 0) return true;
      // A failed plan read looks like Free. Starting a sandbox run would debit
      // a complimentary account whose plan never reached this tab.
      if (planUnconfirmed || planPending) return false;
      // The wallet has not answered yet. Starting now would hit the sandbox
      // before we know whether this click is affordable.
      if (!tokens.identityResolved) return false;
      if (walletUnanswered) return false;
      if (!metered) return true;
      if (cost <= balance) return true;
      setDenial({
        reason: 'insufficient',
        message: insufficientTokenMessage(balance, cost ?? undefined),
        cost,
        balance,
        ...(allowance > 0 ? { allowance } : {}),
        ...(periodEnd ? { periodEnd: periodEnd.toISOString() } : {}),
      });
      return false;
    },
    [
      allowance,
      balance,
      costOf,
      debugAllowed,
      debugPlan,
      metered,
      periodEnd,
      planPending,
      planUnconfirmed,
      requestDebug,
      requestRun,
      tokens.identityResolved,
      walletUnanswered,
    ],
  );

  const handleDenial = useCallback(
    (next: RunDenial) => {
      if (next.reason === 'signin') {
        // Signing in is the free step, so it is offered on its own — never
        // beside a price, and never as an upgrade.
        promptLockedAccess({ reason: 'sign-in', feature, source: `${source}-signin` });
        return true;
      }
      if (next.reason === 'pro') {
        // A spent Free debug taster also lands here; re-read the allowance so
        // the Debug control locks instead of offering a trace the server refuses.
        void runAccess.quota.refresh();
        if (next.usageLimit && runAccess.quota.isPro) {
          // A Pro cap is a limit, not a sale: show what ran out and when it
          // refills, and offer nothing to buy.
          setDenial(next);
          return true;
        }
        if (next.feature === 'premium_content') {
          // The server walled the PROBLEM, not the run. Authored problems are
          // free since migration 464, so only an operator paywall lands here;
          // the prompt names the plan that opens it and what that plan adds.
          promptLockedAccess({
            reason: 'plan',
            feature: 'this problem',
            source: `${source}-pro-problem`,
            title: `Run this problem with ${runAccess.planName}`,
            lede: `${runAccess.planName} opens this problem and adds ${paidRunLimitsPhrase(runAllowances)} and verified submissions.`,
          });
          return true;
        }
        promptLockedAccess({
          reason: 'plan',
          feature,
          source: `${source}-pro`,
          title: codeRunUpgradeTitle(runAccess.planName),
          lede: runAccess.upgradeLede,
        });
        return true;
      }
      if (next.reason === 'quota') {
        // The client thought a run was left and the server knew better (a
        // second tab spent it). Paint the server's count: the Run button locks
        // and the lock banner names the refill time; no second prompt here.
        if (next.quota) runAccess.quota.noteRun(next.quota);
        return true;
      }
      if (
        next.reason === 'insufficient' ||
        next.reason === 'ceiling' ||
        next.reason === 'account_changed'
      ) {
        setDenial(next);
        return true;
      }
      return false;
    },
    [
      feature,
      promptLockedAccess,
      runAccess.planName,
      runAccess.quota,
      runAccess.upgradeLede,
      runAllowances,
      source,
    ],
  );

  const dismiss = useCallback(() => setDenial(null), []);
  const noteCharged = useCallback(
    (balance?: number, quota?: RunQuotaInfo, action?: RunTokenAction) => {
      // A run is debited by POST /api/learning/run-token, which never passes
      // through the token store — without this the header chip would keep
      // showing the pre-run balance and the meter would look broken.
      if (metered) void noteTokensCharged(balance);
      // Same for the daily allowance: the response carries today's count.
      if (quota) runAccess.quota.noteRun(quota);
      if (action === 'debug_trace' && !browserRun) void runAccess.quota.refresh();
    },
    [browserRun, metered, noteTokensCharged, runAccess.quota],
  );
  const debugLocked = debugPlan.locked || (!browserRun && !debugAllowed && !runAccess.pending);
  const quotaLabel = executionPolicyInactive || browserRun ? null : runQuotaLabel(runAccess.quota);

  const walletPending = hasActivePrice && walletUnanswered;

  return useMemo(
    () => ({
      metered,
      runLocked,
      hostedPlanAllowed,
      hostedRunCapReached,
      runNeedsSignIn: runLocked && runAccess.needsSignIn,
      debugLocked,
      quotaLabel,
      walletPending,
      planUnconfirmed,
      planPending,
      runCost: metered && !browserRun ? runPrice : null,
      debugCost: metered && !browserRun ? debugPrice : null,
      denial,
      allowRun,
      handleDenial,
      dismiss,
      noteCharged,
    }),
    [
      allowRun,
      browserRun,
      hostedPlanAllowed,
      hostedRunCapReached,
      runPrice,
      debugPrice,
      denial,
      debugLocked,
      dismiss,
      handleDenial,
      metered,
      noteCharged,
      planPending,
      planUnconfirmed,
      quotaLabel,
      runAccess.needsSignIn,
      runLocked,
      walletPending,
    ],
  );
}

/** Shown while a sandbox run is held because the signed-in wallet has not answered. */
export function RunWalletPendingNotice({
  className,
  message = 'Checking your tokens…',
}: {
  className?: string;
  message?: string;
}) {
  const refresh = useOptionalEntitlements()?.refresh;
  const [checking, setChecking] = useState(false);
  const planHold = message === RUN_PLAN_UNCONFIRMED;
  return (
    <div
      role="status"
      data-testid="run-wallet-pending"
      className={cn('text-[length:var(--fs-xs)] text-ink3', className)}
    >
      {message}
      {planHold ? (
        <>
          {' '}
          <button
            tabIndex={checking || !refresh ? -1 : 0}
            type="button"
            className="font-semibold text-ink underline disabled:opacity-60"
            disabled={checking || !refresh}
            onClick={() => {
              if (!refresh) return;
              setChecking(true);
              void Promise.resolve(refresh()).finally(() => setChecking(false));
            }}
          >
            {checking ? 'Checking…' : 'Check again'}
          </button>
        </>
      ) : null}
    </div>
  );
}

function refillDate(periodEnd: string | undefined): string | null {
  if (!periodEnd) return null;
  const at = new Date(periodEnd);
  if (Number.isNaN(at.getTime())) return null;
  return at.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}

/** Checkout copy after a run was refused. A cost of one keeps the plan sentence. */
export function outOfTokensUpgradeLede(
  label: string,
  cost: number | undefined,
  balance = 0,
): string {
  const plan =
    'Pro stops the counting: run and trace your code as much as you like, with no monthly token budget.';
  const short =
    balance > 0 && typeof cost === 'number' && cost > balance
      ? `${balance} ${tokenWord(balance)} left cannot cover it. `
      : '';
  if (typeof cost === 'number' && cost > 1) {
    return short
      ? `${label} costs ${cost} tokens, and ${short}${plan}`
      : `${label} costs ${cost} tokens, and your allowance is spent. ${plan}`;
  }
  return short ? `${short}${plan}` : plan;
}

/**
 * What a metered learner sees instead of a run they cannot pay for.
 *
 * Rendered for `insufficient`, and for `ceiling` as a plain limit notice. A viewer who is merely signed out gets
 * the sign-in dialog instead, and a runner outage is reported as an outage —
 * upgrading is offered here because this is the one state where there is
 * nothing left to spend, so the pitch never stands in front of someone who
 * could simply pay a token.
 */
export function OutOfTokensNotice({
  denial,
  label,
  feature,
  source,
  onDismiss,
  className,
}: {
  denial: RunDenial;
  /** What the tokens would have bought, e.g. "Running code", "A debug trace". */
  label: string;
  feature: string;
  source: string;
  onDismiss: () => void;
  className?: string;
}) {
  const { promptLockedAccess, planLabel } = useLockedAccessPrompt();
  const isStaff = useStaffAccess();
  const cost = denial.cost;
  const balance = denial.balance ?? 0;
  const refill = refillDate(denial.periodEnd);
  const allowance = denial.allowance ?? 0;

  if (
    denial.reason === 'ceiling' ||
    denial.reason === 'account_changed' ||
    denial.reason === 'unavailable' ||
    (denial.reason === 'pro' && denial.usageLimit)
  ) {
    // A cost ceiling or a Pro cap, not a paywall: no plan changes it before
    // the reset, so the notice offers nothing to buy.
    const refillAt = usageRefillLabel(denial.usageLimit?.resetsAt);
    return (
      <div
        role="status"
        data-testid={
          denial.reason === 'account_changed'
            ? 'run-account-changed'
            : denial.reason === 'unavailable'
              ? 'run-allowance-unavailable'
              : 'run-ceiling'
        }
        className={cn(NOTICE_CLASS, className)}
      >
        <p className="text-[length:var(--fs-sm)] font-semibold text-ink">
          {denial.reason === 'ceiling'
            ? 'Daily run limit reached'
            : denial.reason === 'account_changed'
              ? 'Account changed'
              : denial.reason === 'unavailable'
                ? 'Run allowance unavailable'
                : 'Allowance used'}
        </p>
        {refillAt ? (
          <p className="text-[length:var(--fs-xs)] text-ink3">It refills {refillAt}.</p>
        ) : null}
        <p className="text-[length:var(--fs-xs)] text-ink3">{denial.message}</p>
        <button tabIndex={0} type="button" onClick={onDismiss} className={DISMISS_CLASS}>
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div role="status" data-testid="run-out-of-tokens" className={cn(NOTICE_CLASS, className)}>
      <p className="flex items-center gap-1.5 text-[length:var(--fs-sm)] font-semibold text-ink">
        <CoinsIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
        {balance > 0 ? 'Not enough tokens' : 'Out of tokens'}
      </p>
      <p className="text-[length:var(--fs-xs)] text-ink3">
        {typeof cost === 'number'
          ? balance > 0 && cost > balance
            ? `${label} costs ${cost} ${tokenWord(cost)}, and ${balance} ${tokenWord(balance)} left cannot cover it.`
            : `${label} costs ${cost} ${tokenWord(cost)}, and you have ${balance} left.`
          : `${label} costs more tokens than the ${balance} you have left.`}
        {refill && allowance > 0
          ? ` Your next ${allowance.toLocaleString()} land on ${refill}.`
          : refill
            ? ` Your next tokens land on ${refill}.`
            : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {isStaff ? null : (
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              promptLockedAccess({
                reason: 'plan',
                feature,
                source: `${source}-upgrade`,
                title: codeRunUpgradeTitle(planLabel),
                lede: outOfTokensUpgradeLede(label, cost, balance),
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border-0 bg-primary-solid px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-primary-solid-foreground shadow-[var(--button-shadow-raised)] transition-colors hover:bg-primary-solid-hover"
          >
            <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
            Become Pro
          </button>
        )}
        <button tabIndex={0} type="button" onClick={onDismiss} className={DISMISS_CLASS}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
