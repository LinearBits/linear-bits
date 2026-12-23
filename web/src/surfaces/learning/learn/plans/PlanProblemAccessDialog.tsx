import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import {
  CheckIcon,
  CoinsIcon,
  CrownIcon,
  Loader2Icon,
  LockIcon,
  ShieldCheckIcon,
  XIcon,
} from 'lucide-react';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  CYCLE_LABELS,
  CYCLE_SUFFIX,
  checkoutBlocked,
  checkoutBlockedNotice,
  cycleNote,
  defaultCycle,
  formatAmount,
  usePricingModel,
  type PricingPlan,
} from '@/surfaces/commerce/billing/catalog/pricingCatalog';
import {
  describeAllowance,
  runsAndTracesPhrase,
  useRunAllowances,
  type RunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { usePlanCheckout } from '@/surfaces/commerce/billing/checkout/usePlanCheckout';
import { PromoCodeField } from '@/surfaces/commerce/billing/promo/PromoCodeField';
import { promoCtaLabel } from '@/surfaces/commerce/billing/promo/promoCode';
import { useParkedPromoCode, usePromoCode } from '@/surfaces/commerce/billing/promo/usePromoCode';
import { STAFF_ACCESS_LEDE, STAFF_ACCESS_NAME, useStaffAccess } from '@/store/billing/staffAccess';
import {
  tokenCount,
  tokenOpens,
  useUnlockOffer,
  type UnlockTarget,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { refreshTokens } from '@/store/billing/tokensStore';
import './PlanProblemAccessDialog.css';

type PlanProblemAccessReason = 'sign-in' | 'token' | 'plan' | 'unread' | 'plan-hold';

/**
 * The plan pitch on a locked problem. Learning tokens are retired (migration
 * 270) and authored problems are free (migration 464), so it names what Pro
 * adds rather than a balance or a "Pro library".
 */
export const PLAN_ACCESS_LEDE =
  'Pro adds hosted runs and verified submissions, AI coaching and solution review, and saves your learning to your account on every device.';

export type PlanProblemAccessItem = {
  id?: string;
  title?: string | null;
};

export type PlanProblemAccessDialogProps = {
  item?: PlanProblemAccessItem | null;
  title?: string;
  reason: PlanProblemAccessReason;
  /** What a `'token'` ask buys — the problem this dialog is standing on. */
  token?: UnlockTarget;
  /** Called once the spend lands, to open what was just paid for. */
  onUnlocked?: () => void;
  /** A Pro-library problem: only the plan opens it, so tokens are never quoted. */
  proOnly?: boolean;
  onClose: () => void;
};

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function signInBenefits({ freeRuns }: Pick<RunAllowances, 'freeRuns'>): readonly string[] {
  const benefits = [
    'Open every Easy, Medium, and Hard problem with Python reference solutions and Memory Rooms',
    'Keep your bookmarks and tags on your account',
    'Notes, drafts and progress stay saved in this browser',
  ];
  if (freeRuns && freeRuns.limit !== 0) {
    benefits.push(capitalize(describeAllowance(freeRuns, ['hosted run', 'hosted runs'])));
  }
  return benefits;
}

function proBenefits(
  allowances: Pick<RunAllowances, 'paidRuns' | 'paidTraces'>,
): readonly string[] {
  const limits =
    runsAndTracesPhrase(allowances.paidRuns, allowances.paidTraces) ??
    'higher run and debug-trace limits';
  return [
    'Your learning saved to your account on every device',
    capitalize(limits),
    'AI coaching and solution review',
    'Mid & Senior company loops, Depth Rooms & Mistake Journal',
    'More live boards and guest seats',
  ];
}

function problemName(item: PlanProblemAccessItem | null | undefined, title: string | undefined) {
  return title?.trim() || item?.title?.trim() || 'this problem';
}

function SignInAccess({
  problem,
  titleId,
  onClose,
}: {
  problem: string;
  titleId: string;
  onClose: () => void;
}) {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const allowances = useRunAllowances();

  // Header / wallet / any in-place session flip must dismiss this sheet too —
  // otherwise it stays at the dialog layer and eats chrome clicks after login.
  useEffect(() => {
    if (signedIn) onClose();
  }, [signedIn, onClose]);

  return (
    <>
      <p className="plan-problem-access-dialog__eyebrow">Free account</p>
      <h2 id={titleId}>Open {problem} with a free account</h2>
      <p className="plan-problem-access-dialog__lede">
        Every problem, lesson, Python reference solution, and Memory Room is free with an account.
        Easy problems open without signing in.
      </p>
      <BenefitList benefits={signInBenefits(allowances)} />
      <button
        tabIndex={0}
        type="button"
        className="plan-problem-access-dialog__primary"
        onClick={() => {
          openAuthDialog({ tab: 'signup', source: 'plan-problem-access' });
        }}
      >
        Sign in free
      </button>
      <p className="plan-problem-access-dialog__fineprint">No card required.</p>
    </>
  );
}

function PlanHold({ problem, titleId }: { problem: string; titleId: string }) {
  const entitlements = useOptionalEntitlements();
  return (
    <>
      <p className="plan-problem-access-dialog__eyebrow">Plan</p>
      <h2 id={titleId}>We could not confirm your plan</h2>
      <p className="plan-problem-access-dialog__lede">
        A subscription you already have stays open, so {problem} stayed shut. Nothing was charged.
      </p>
      <button
        tabIndex={0}
        type="button"
        className="plan-problem-access-dialog__primary"
        onClick={() => void entitlements?.refresh?.()}
      >
        Check again
      </button>
    </>
  );
}

function UnreadBalance({ problem, titleId }: { problem: string; titleId: string }) {
  const runtime = useAppRuntime();
  return (
    <>
      <p className="plan-problem-access-dialog__eyebrow">Learn tokens</p>
      <h2 id={titleId}>Waiting on your token balance</h2>
      <p className="plan-problem-access-dialog__lede">
        Your token balance could not be read just now, so {problem} stayed shut. Nothing was spent.
      </p>
      <button
        tabIndex={0}
        type="button"
        className="plan-problem-access-dialog__primary"
        onClick={() => void refreshTokens(undefined, runtime)}
      >
        Try again
      </button>
    </>
  );
}

function PlanAccess({
  problem,
  titleId,
  holdingTokens = false,
}: {
  problem: string;
  titleId: string;
  /** The learner opened this from a spend they can still afford. */
  holdingTokens?: boolean;
}) {
  const model = usePricingModel();
  const paidPlan = useMemo(
    () =>
      model.plans.find((plan) => plan.id === 'pro' && plan.priceCents > 0) ??
      model.plans.find((plan) => plan.priceCents > 0),
    [model.plans],
  );
  const cycles =
    paidPlan?.availableCycles.filter((cycle) => (paidPlan.cyclePriceCents[cycle] ?? 0) > 0) ?? [];
  const [cycle, setCycle] = useState<BillingInterval | null>(null);
  const promoParked = useParkedPromoCode();
  const activeCycle =
    cycle && cycles.includes(cycle) ? cycle : defaultCycle(cycles, { promoParked });
  // A `?promo=` code parked earlier in the visit applies here too, so an
  // access wall is never the one checkout that silently drops the free month.
  const promo = usePromoCode({
    planId: paidPlan?.priceConfirmed ? paidPlan.id : null,
    interval: activeCycle,
  });
  const checkout = usePlanCheckout({ onFree: () => {}, plans: model.plans, promo });
  const appliedPromo = paidPlan ? promo.appliedFor(paidPlan.id, activeCycle) : null;
  const price = paidPlan?.cyclePriceCents[activeCycle] ?? null;
  const monthlyPrice = paidPlan?.cyclePriceCents.month ?? paidPlan?.priceCents ?? 0;
  const note = price ? cycleNote(activeCycle, price, monthlyPrice, paidPlan?.currency) : null;
  const trialDays = paidPlan?.cycleTrialDays[activeCycle] ?? 0;
  const livePriceConfirmed = Boolean(
    paidPlan?.priceConfirmed && price !== null && price > 0 && cycles.includes(activeCycle),
  );
  const planUnread = checkout.billingUnreadable;
  const blocked = !paidPlan || !livePriceConfirmed || checkoutBlocked(model) || planUnread;
  const current = paidPlan ? checkout.currentPlan === paidPlan.id : false;
  const included = checkout.staffAccess;
  const busy = paidPlan ? checkout.isBusy(paidPlan, activeCycle) : false;
  const blockedMessage = planUnread
    ? 'We could not confirm your plan just now. Nothing was charged.'
    : blocked
      ? (checkoutBlockedNotice(model) ?? 'Pro checkout is unavailable right now.')
      : null;

  const selectPlan = (plan: PricingPlan) => checkout.select(plan, activeCycle);
  const allowances = useRunAllowances(paidPlan?.id ?? 'pro');

  return (
    <>
      <p className="plan-problem-access-dialog__eyebrow">
        {included ? STAFF_ACCESS_NAME : 'LinearBits Pro'}
      </p>
      <h2 id={titleId}>{included ? 'Access is already included' : `Unlock ${problem}`}</h2>
      <p className="plan-problem-access-dialog__lede">
        {included
          ? STAFF_ACCESS_LEDE
          : holdingTokens
            ? 'You can open this problem with the tokens you already hold. Pro stops the counting entirely — nothing left to budget.'
            : PLAN_ACCESS_LEDE}
      </p>
      {included ? null : <BenefitList benefits={proBenefits(allowances)} />}

      {included ? null : (
        <section
          className="plan-problem-access-dialog__offer"
          aria-label="Pro subscription options"
        >
          {paidPlan?.priceConfirmed && cycles.length > 1 ? (
            <div
              className="plan-problem-access-dialog__cycles"
              role="group"
              aria-label="Billing cycle"
            >
              {cycles.map((option) => (
                <button
                  tabIndex={0}
                  key={option}
                  type="button"
                  aria-pressed={activeCycle === option}
                  onClick={() => setCycle(option)}
                >
                  {CYCLE_LABELS[option]}
                </button>
              ))}
            </div>
          ) : null}

          <div className="plan-problem-access-dialog__price-row" aria-live="polite">
            <div>
              <span>Pro access</span>
              <p>
                {livePriceConfirmed && price !== null ? (
                  <>
                    <strong>{formatAmount(price, paidPlan?.currency)}</strong>
                    <small>{CYCLE_SUFFIX[activeCycle]}</small>
                  </>
                ) : (
                  <strong className="plan-problem-access-dialog__price-pending">
                    {model.loading ? 'Confirming price…' : 'Price unavailable'}
                  </strong>
                )}
              </p>
            </div>
            <ShieldCheckIcon aria-hidden />
          </div>
          {livePriceConfirmed && price !== null ? (
            <>
              {note ? <p className="plan-problem-access-dialog__price-note">{note}</p> : null}
              {/* The weekly note already says "cancel anytime"; never print it twice. */}
              {appliedPromo || trialDays > 0 || !/cancel anytime/i.test(note ?? '') ? (
                <p className="plan-problem-access-dialog__price-note">
                  {appliedPromo
                    ? `${appliedPromo.headline} with ${appliedPromo.code} · card required, cancel anytime`
                    : trialDays > 0
                      ? `${trialDays}-day free trial for eligible new members · card required, cancel anytime`
                      : 'Cancel anytime'}
                </p>
              ) : null}
            </>
          ) : null}
        </section>
      )}

      {included || blocked || current || !paidPlan ? null : (
        <PromoCodeField
          promo={promo}
          planId={paidPlan.id}
          interval={activeCycle}
          currency={paidPlan.currency}
          className="plan-problem-access-dialog__promo"
        />
      )}
      {included ? null : (
        <button
          tabIndex={blocked || busy || current ? -1 : 0}
          type="button"
          className="plan-problem-access-dialog__primary"
          disabled={blocked || busy || current}
          onClick={() => paidPlan && selectPlan(paidPlan)}
        >
          {busy ? (
            <Loader2Icon className="plan-problem-access-dialog__spinner" aria-hidden />
          ) : null}
          {current
            ? 'Pro is already active'
            : busy
              ? 'Opening secure checkout…'
              : appliedPromo
                ? promoCtaLabel(appliedPromo.trialDays)
                : !blocked && trialDays > 0
                  ? `Start ${trialDays}-day trial`
                  : 'Become Pro'}
        </button>
      )}
      {checkout.error ? (
        <p
          className="plan-problem-access-dialog__message plan-problem-access-dialog__message--error"
          role="alert"
        >
          {checkout.error}
        </p>
      ) : included ? null : blockedMessage ? (
        <p className="plan-problem-access-dialog__message" role="status">
          {blockedMessage}
        </p>
      ) : (
        <p className="plan-problem-access-dialog__fineprint">Secure checkout by Stripe.</p>
      )}
    </>
  );
}

/**
 * The spend, for a learner whose allowance already covers this problem.
 *
 * It leads with the button and keeps the subscription as a quiet second step
 * in the same dialog: selling a plan to someone holding the price is the
 * dishonest version of this prompt.
 */
function TokenAccess({
  problem,
  titleId,
  target,
  onUnlocked,
  onPlan,
  staffIncluded,
}: {
  problem: string;
  titleId: string;
  target: UnlockTarget;
  onUnlocked: () => void;
  onPlan: () => void;
  staffIncluded: boolean;
}) {
  const offer = useUnlockOffer(target);
  const opens = tokenOpens(offer.cost);
  const opensLead = `${opens.charAt(0).toUpperCase()}${opens.slice(1)}`;

  return (
    <>
      <p className="plan-problem-access-dialog__eyebrow">Learn tokens</p>
      <h2 id={titleId}>
        {offer.cost === null ? `Open ${problem}` : `Open ${problem} for ${tokenCount(offer.cost)}`}
      </h2>
      <p className="plan-problem-access-dialog__lede">
        {opensLead} the whole problem — the statement, every solution and alternative approach, its
        scenes and its memory room — for the rest of this token period. You have{' '}
        {tokenCount(offer.balance)} left.
      </p>
      <TokenUnlockButton
        action={target.action}
        targetKind={target.targetKind}
        targetId={target.targetId}
        label="this problem"
        onUnlocked={onUnlocked}
        className="plan-problem-access-dialog__spend"
      />
      {staffIncluded ? null : (
        <button
          tabIndex={0}
          type="button"
          className="plan-problem-access-dialog__secondary"
          onClick={onPlan}
        >
          Or go unlimited
        </button>
      )}
    </>
  );
}

function BenefitList({ benefits }: { benefits: readonly string[] }) {
  return (
    <ul className="plan-problem-access-dialog__benefits">
      {benefits.map((benefit) => (
        <li key={benefit}>
          <span aria-hidden>
            <CheckIcon />
          </span>
          {benefit}
        </li>
      ))}
    </ul>
  );
}

export function PlanProblemAccessDialog({
  item,
  title,
  reason,
  token,
  onUnlocked,
  proOnly = false,
  onClose,
}: PlanProblemAccessDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const problem = problemName(item, title);
  // The plan is one click behind the spend rather than a separate dialog: a
  // learner who wants the subscription should not have to dismiss this and go
  // find it.
  const [planChosen, setPlanChosen] = useState(false);
  const spending = reason === 'token' && !!token && !planChosen && !proOnly;
  const isStaff = useStaffAccess();
  useFocusTrap(true, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '.plan-problem-access-dialog__close',
  });
  useBodyScrollLock(true);

  return (
    <div className="plan-problem-access-dialog" role="presentation">
      <button
        tabIndex={0}
        type="button"
        className="plan-problem-access-dialog__backdrop"
        aria-label="Close access dialog"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="plan-problem-access-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="plan-problem-access-dialog__glow" aria-hidden />
        <button
          tabIndex={0}
          type="button"
          className="plan-problem-access-dialog__close"
          aria-label="Close"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </button>
        <div className="plan-problem-access-dialog__mark" aria-hidden>
          {spending || reason === 'unread' ? (
            <CoinsIcon />
          ) : reason === 'sign-in' || reason === 'plan-hold' ? (
            <LockIcon />
          ) : (
            <CrownIcon />
          )}
        </div>
        <div className="plan-problem-access-dialog__content">
          {reason === 'sign-in' ? (
            <SignInAccess problem={problem} titleId={titleId} onClose={onClose} />
          ) : reason === 'plan-hold' ? (
            <PlanHold problem={problem} titleId={titleId} />
          ) : reason === 'unread' ? (
            <UnreadBalance problem={problem} titleId={titleId} />
          ) : spending && token ? (
            <TokenAccess
              problem={problem}
              titleId={titleId}
              target={token}
              onUnlocked={() => onUnlocked?.()}
              onPlan={() => setPlanChosen(true)}
              staffIncluded={isStaff}
            />
          ) : (
            <PlanAccess
              problem={problem}
              titleId={titleId}
              holdingTokens={reason === 'token' && planChosen && !proOnly}
            />
          )}
        </div>
      </div>
    </div>
  );
}
