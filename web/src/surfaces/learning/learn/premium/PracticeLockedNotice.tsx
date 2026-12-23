import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { LockIcon, LogInIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { SessionExpiredNotice } from '@/surfaces/commerce/billing/checkout/SessionExpiredNotice';
import {
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import { tokenCount } from './unlockOutcome';
import { ProTeaseHighlights } from './ProTeaseHighlights';
import { useUnlockPrompt } from './unlockPrompt';
import { useLockViewEvent } from './useLockViewEvent';
import { useStaffAccess } from '@/store/billing/staffAccess';

/** Hard-lock notice for drills or panels mounted outside CatalogItemGate. */
export function PracticeLockedNotice({
  drill = 'Practice',
  className,
  compact = false,
}: {
  /** What is being withheld, e.g. "Run", "Type-along". Used in the headline. */
  drill?: string;
  className?: string;
  compact?: boolean;
}) {
  const { reason, ask, offer, planLabel, sessionExpired, prompt, reloadWallet } = useUnlockPrompt();
  const entitlements = useOptionalEntitlements();
  const isStaff = useStaffAccess();
  const runLimits = paidRunLimitsPhrase(useRunAllowances());
  // Before the early returns, so the hook order holds. Reports nothing when
  // there is no reason, which is the same condition the first return checks.
  useLockViewEvent(reason ? ask : null);

  if (!reason || isStaff) return null;
  if (sessionExpired) return <SessionExpiredNotice {...(className != null ? { className } : {})} />;
  const planStillUnread = planPayloadUnread(entitlements) && offer.signedIn;
  // A priced wallet is not proof the plan is free. A comp or subscription can
  // still be on its way, and the headline must not charge for it.
  if (planStillUnread) {
    return (
      <div
        className={cn(
          'practice-locked-notice flex flex-col items-start gap-2 rounded-xl border border-edge bg-panel2/70 px-3.5 py-3',
          compact && 'px-3 py-2.5',
          className,
        )}
        data-testid="practice-locked-notice"
        role="status"
      >
        <p className="text-[length:var(--fs-xs)] text-ink3">Checking your plan…</p>
      </div>
    );
  }
  if (offer.walletPending) {
    return (
      <div
        className={cn(
          'practice-locked-notice flex flex-col items-start gap-2 rounded-xl border border-edge bg-panel2/70 px-3.5 py-3',
          compact && 'px-3 py-2.5',
          className,
        )}
        data-testid="practice-locked-notice"
        role="status"
      >
        <p className="text-[length:var(--fs-xs)] text-ink3">Checking your tokens…</p>
      </div>
    );
  }
  const guest = ask === 'sign-in';
  const spendable = ask === 'token' && offer.target && offer.cost !== null;
  const planUnread = entitlements?.meError === true && offer.signedIn;

  // Learning tokens are retired (migration 270), so the plan pitch never states
  // a balance or an allowance. It names what the plan adds instead.
  const headline = guest
    ? `${drill} starts with a free account`
    : spendable && offer.cost !== null
      ? `${tokenCount(offer.cost)} opens ${drill} and the rest of this problem`
      : planUnread
        ? 'We could not confirm your plan'
        : !offer.signedIn || offer.walletKnown
          ? `${drill} is part of ${planLabel}`
          : `${drill} — token balance could not be read`;
  const lede = guest
    ? 'Every problem, Python reference solution, Doodle, and Memory Room is free with an account, and Easy problems open without signing in. A free account also keeps your bookmarks and tags.'
    : spendable
      ? `The unlock covers the whole problem for the rest of this token period. You have ${tokenCount(offer.balance)} left.`
      : planUnread
        ? 'A subscription you already have stays open. Nothing was charged.'
        : !offer.signedIn || offer.walletKnown
          ? `${planLabel} adds ${runLimits} and verified submissions, AI coaching and solution review, and saves your learning to your account on every device.`
          : 'Your token balance could not be read just now. Nothing was spent.';

  return (
    <div
      className={cn(
        'practice-locked-notice flex flex-col items-start gap-2 rounded-xl border border-edge bg-panel2/70 px-3.5 py-3',
        compact && 'px-3 py-2.5',
        className,
      )}
      data-testid="practice-locked-notice"
      data-reason={reason}
      data-ask={ask}
    >
      <p className="flex items-center gap-1.5 text-[length:var(--fs-sm)] font-semibold text-ink">
        <LockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
        {headline}
      </p>
      <p className="text-[length:var(--fs-xs)] text-ink3">{lede}</p>
      {compact || guest ? null : <ProTeaseHighlights compact />}
      {spendable && offer.target ? (
        <>
          <TokenUnlockButton
            action={offer.target.action}
            targetKind={offer.target.targetKind}
            targetId={offer.target.targetId}
            label="this problem"
          />
          {isStaff || planStillUnread ? null : (
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                prompt({
                  source: 'locked-practice-pro',
                  featureLabel: drill,
                  ask: 'plan',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink2 transition hover:bg-panel hover:text-ink"
            >
              Go unlimited with {planLabel}
            </button>
          )}
        </>
      ) : guest ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => prompt({ source: 'locked-practice', featureLabel: drill })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
        >
          <LogInIcon className="h-3.5 w-3.5" aria-hidden />
          Sign in free
        </button>
      ) : planUnread ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void entitlements?.refresh?.()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink"
        >
          Check again
        </button>
      ) : offer.signedIn && !offer.walletKnown ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void reloadWallet()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink"
        >
          Try again
        </button>
      ) : isStaff ? null : (
        <button
          tabIndex={0}
          type="button"
          onClick={() => prompt({ source: 'locked-practice', featureLabel: drill })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
        >
          <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
          Unlock with {planLabel}
        </button>
      )}
    </div>
  );
}
