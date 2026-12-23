import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { type ReactNode } from 'react';
import { CoinsIcon, LockIcon, LogInIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { SessionExpiredNotice } from '@/surfaces/commerce/billing/checkout/SessionExpiredNotice';
import {
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import { nextAllowanceOn, tokenCount, type UnlockOffer } from './unlockOutcome';
import { useUnlockPrompt } from './unlockPrompt';
import { useLockViewEvent } from './useLockViewEvent';
import { useStaffAccess } from '@/store/billing/staffAccess';

/**
 * Locked affordances for the read tier.
 *
 * The tier's premise is that a visitor sees WHERE the value is and cannot take
 * it. That makes honesty of labelling the whole design: a locked scene plate
 * shows its real title, a locked solutions block says it is the solutions, and
 * a locked Run button still looks like Run. What none of them do is carry the
 * payload — the withheld content is never sent to the browser, so there is
 * nothing to recover from devtools. Everything here draws a label the server
 * already published and a prompt; none of it draws withheld content.
 *
 * All of them label themselves off `useUnlockPrompt().ask`, which is the one
 * place the sign-in / token / plan precedence lives. None of them decides who
 * to pitch on its own.
 */

/** A failed plan read clears `walletKnown` even when the token balance has answered. */
function usePlanHold(signedIn: boolean): {
  unread: boolean;
  pending: boolean;
  recheck: () => void;
} {
  const entitlements = useOptionalEntitlements();
  return {
    unread: entitlements?.meError === true && signedIn,
    pending: planPayloadUnread(entitlements) && signedIn,
    recheck: () => {
      void entitlements?.refresh?.();
    },
  };
}

/** The ask, written for a control whose name is `label`. */
function askLabel(
  ask: UnlockOffer['ask'],
  offer: UnlockOffer,
  label: string,
  planLabel: string,
  planUnread: boolean,
  planPending = false,
) {
  if (offer.walletPending) return 'Checking your tokens…';
  if (planPending) return 'Checking your plan…';
  if (ask === 'sign-in') return `${label} starts with a free account`;
  if (ask === 'token' && offer.cost !== null) {
    return `Open ${label} for ${tokenCount(offer.cost)} — ${offer.balance} left`;
  }
  if (planUnread) return 'We could not confirm your plan';
  if (offer.signedIn && !offer.walletKnown) return `${label} — token balance could not be read`;
  if (typeof offer.cost === 'number' && offer.cost > 1) {
    return `${tokenCount(offer.cost)} open this problem, and ${label} is part of ${planLabel}`;
  }
  return `${label} is part of ${planLabel}`;
}

/** A plan pitch for a signed-in member waits once the wallet has answered. */
function planAskReady(ask: UnlockOffer['ask'], offer: UnlockOffer): boolean {
  return ask !== 'plan' || !offer.signedIn || offer.walletKnown;
}

/**
 * Wraps an interactive control so it renders in place, visibly locked, and
 * routes a click to the sign-in, spend or upgrade prompt instead of acting.
 *
 * The control keeps its own markup — the point is that the visitor sees the
 * real button, in the real place, so they know what they would get. The
 * original is muted and made inert, and a transparent button on top owns the
 * click, which is also what keeps the child's `onClick` from ever firing.
 */
export function LockedAffordance({
  label,
  children,
  className,
  source = 'locked-affordance',
}: {
  /** What is withheld, e.g. "Run", "Type-along". Named in the prompt. */
  label: string;
  children: ReactNode;
  className?: string;
  source?: string;
}) {
  const { reason, ask, offer, planLabel, prompt, reloadWallet } = useUnlockPrompt();
  const planHold = usePlanHold(offer.signedIn);
  const staff = useStaffAccess();
  if (staff || !reason) return <>{children}</>;
  const askText = askLabel(ask, offer, label, planLabel, planHold.unread, planHold.pending);
  return (
    <span
      className={cn('locked-affordance relative inline-flex', className)}
      data-testid="locked-affordance"
      data-reason={reason}
      data-ask={ask}
      data-label={label}
    >
      <span aria-hidden className="pointer-events-none opacity-50 grayscale">
        {children}
      </span>
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          if (offer.walletPending || planHold.pending) return;
          if (planHold.unread) {
            planHold.recheck();
            return;
          }
          if (!offer.walletKnown && offer.signedIn && ask !== 'sign-in') {
            void reloadWallet();
            return;
          }
          if (!planAskReady(ask, offer)) return;
          prompt({ source, featureLabel: label });
        }}
        title={askText}
        aria-label={askText}
        className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-panel2/35 transition hover:bg-panel2/55"
      >
        {ask === 'token' && !planHold.pending && !planHold.unread ? (
          <CoinsIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
        ) : (
          <LockIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
        )}
      </button>
    </span>
  );
}

/**
 * Placeholder for a withheld block of content — solutions, complexity, quiz,
 * a scene's method notes.
 *
 * The title is real and the body is absent. A blurred or scrambled rendering
 * of the actual content would be the alternative, and it would mean shipping
 * the content to the browser to hide it in CSS.
 *
 * The CALLER decides this block is withheld, because the caller is holding the
 * server's answer — a redacted field, a `locked` flag. It does not consult
 * the surrounding surface's own state: withheld blocks appear on pages that
 * are otherwise fully open (a scene past the per-problem allowance), and
 * checking the surface would have silently rendered nothing there.
 */
export function LockedSection({
  title,
  description,
  className,
  source = 'locked-section',
}: {
  /** Name of the withheld block, e.g. "Solutions". */
  title: string;
  /** One line on what it contains. Drawn from published copy, never content. */
  description?: string | undefined;
  className?: string;
  source?: string;
}) {
  const { ask, offer, planLabel, sessionExpired, prompt, reloadWallet } = useUnlockPrompt();
  const planHold = usePlanHold(offer.signedIn);
  const staff = useStaffAccess();
  if (staff) return null;
  if (sessionExpired) return <SessionExpiredNotice className={cn('text-left', className)} />;
  const guest = ask === 'sign-in';
  return (
    <section
      className={cn(
        'locked-section flex flex-col items-start gap-2 rounded-xl border border-dashed border-edge bg-panel2/40 px-3.5 py-3',
        className,
      )}
      data-testid="locked-section"
      data-reason={ask}
      data-title={title}
    >
      <p className="flex items-center gap-1.5 text-[length:var(--fs-sm)] font-semibold text-ink">
        <LockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
        {title}
      </p>
      {description ? <p className="text-[length:var(--fs-xs)] text-ink3">{description}</p> : null}
      {offer.walletPending ? (
        <p className="text-[length:var(--fs-xs)] text-ink3" role="status">
          Checking your tokens…
        </p>
      ) : planHold.pending ? (
        <p className="text-[length:var(--fs-xs)] text-ink3" role="status">
          Checking your plan…
        </p>
      ) : ask === 'token' && offer.target ? (
        // The whole problem comes with the spend, so the block names the problem
        // it belongs to rather than itself — paying twice for one problem is the
        // thing the wallet model exists to stop.
        <TokenUnlockButton
          action={offer.target.action}
          targetKind={offer.target.targetKind}
          targetId={offer.target.targetId}
          label="this problem"
        />
      ) : planHold.unread ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => planHold.recheck()}
          className="text-left text-[length:var(--fs-xs)] font-semibold text-ink underline"
        >
          We could not confirm your plan. Nothing was charged. Check again.
        </button>
      ) : guest || !offer.signedIn || offer.walletKnown ? (
        <>
          {!guest && typeof offer.cost === 'number' && offer.cost > 1 ? (
            <p className="text-[length:var(--fs-xs)] text-ink3">
              {offer.balance > 0 && offer.cost > offer.balance
                ? `${tokenCount(offer.cost)} open a whole problem, and ${tokenCount(offer.balance)} left cannot cover it.`
                : `${tokenCount(offer.cost)} open a whole problem, and your allowance is spent.`}
            </p>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={() => prompt({ source, featureLabel: title })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            {guest ? (
              <>
                <LogInIcon className="h-3.5 w-3.5" aria-hidden />
                Sign in free
              </>
            ) : (
              <>
                <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
                Unlock with {planLabel}
              </>
            )}
          </button>
        </>
      ) : (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void reloadWallet()}
          className="text-left text-[length:var(--fs-xs)] font-semibold text-ink underline"
        >
          Your token balance could not be read just now. Nothing was spent. Try again.
        </button>
      )}
    </section>
  );
}

/**
 * A withheld illustration — a scene plate, a memory-room door.
 *
 * Keeps the plate's shape in the strip so the count a reader sees is the real
 * one ("1 of 4", not "1 of 1"), and keeps the authored title so they know what
 * they are missing. The artwork is not fetched.
 */
export function LockedPlate({
  title,
  index,
  className,
  source = 'locked-plate',
}: {
  /** The plate's authored title, as published by the server. */
  title: string;
  /** 1-based position in the strip, for the accessible name. */
  index?: number;
  className?: string;
  source?: string;
}) {
  const { ask, offer, planLabel, prompt, reloadWallet } = useUnlockPrompt();
  const planHold = usePlanHold(offer.signedIn);
  const staff = useStaffAccess();
  if (staff) return null;
  // Unlike the other affordances this does NOT bail when the surrounding
  // surface is open. A plate past a per-problem scene allowance is withheld on
  // pages that are otherwise fully readable, and it is the caller — holding the
  // server's `locked` flag — that knows this one is withheld.
  const label = offer.walletPending
    ? 'Checking your tokens…'
    : planHold.pending
      ? 'Checking your plan…'
      : ask === 'sign-in'
        ? `Sign in free to open “${title}”`
        : ask === 'token' && offer.cost !== null
          ? // Scenes are part of the problem, so this plate is not a separate
            // purchase — the same token opens every plate on the problem.
            `${tokenCount(offer.cost)} opens this problem, “${title}” with it`
          : planHold.unread
            ? 'We could not confirm your plan'
            : !offer.signedIn || offer.walletKnown
              ? typeof offer.cost === 'number' && offer.cost > 1
                ? `${tokenCount(offer.cost)} open this problem, and ${planLabel} opens “${title}”`
                : `${planLabel} opens “${title}”`
              : 'Your token balance could not be read just now';
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => {
        if (offer.walletPending || planHold.pending) return;
        if (planHold.unread) {
          planHold.recheck();
          return;
        }
        if (offer.signedIn && !offer.walletKnown && ask !== 'sign-in') {
          void reloadWallet();
          return;
        }
        if (!planAskReady(ask, offer)) return;
        prompt({ source, featureLabel: title });
      }}
      title={label}
      aria-label={index ? `Scene ${index}: ${title}. ${label}` : `${title}. ${label}`}
      className={cn(
        'locked-plate group flex flex-col items-start justify-end gap-1 rounded-xl border border-dashed border-edge bg-panel2/40 p-3 text-left transition hover:bg-panel2/60',
        className,
      )}
      data-testid="locked-plate"
      data-reason={ask}
    >
      {ask === 'token' && !planHold.pending && !planHold.unread ? (
        <CoinsIcon className="h-4 w-4 text-ink3" aria-hidden />
      ) : (
        <LockIcon className="h-4 w-4 text-ink3" aria-hidden />
      )}
      <span className="text-[length:var(--fs-xs)] font-semibold text-ink2">{title}</span>
      <span className="text-[length:var(--fs-2xs)] text-ink3">{label}</span>
    </button>
  );
}

/**
 * Banner at the top of a read-tier surface, naming what is readable and what
 * is not. Rendered once per surface by {@link CatalogItemGate}; the inline
 * affordances above handle the individual slots.
 */
export function LockedRibbon({ title, className }: { title: string; className?: string }) {
  const { reason, ask, offer, planLabel, sessionExpired, prompt, reloadWallet } = useUnlockPrompt();
  const planHold = usePlanHold(offer.signedIn);
  const staff = useStaffAccess();
  const runLimits = paidRunLimitsPhrase(useRunAllowances());
  useLockViewEvent(reason ? ask : null);
  if (staff || !reason) return null;
  if (sessionExpired) return <SessionExpiredNotice className={cn('text-left', className)} />;
  if (offer.walletPending || planHold.pending) {
    return (
      <div
        className={cn(
          'locked-ribbon flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-edge bg-panel2/70 px-3.5 py-2.5',
          className,
        )}
        data-testid="locked-ribbon"
        role="status"
      >
        <p className="text-[length:var(--fs-xs)] text-ink3">
          {planHold.pending ? 'Checking your plan…' : 'Checking your tokens…'}
        </p>
      </div>
    );
  }
  const guest = ask === 'sign-in';
  // "Your allowance is spent" is a statement about a balance, so it is only
  // made when the wallet has actually answered (see UnlockOffer.walletKnown).
  // A failed read is not an empty allowance, and it must not grow a Pro button.
  const balanceUnread = offer.signedIn && !offer.walletKnown && !planHold.unread;
  const walletSpent =
    ask === 'plan' && offer.walletKnown && !offer.unlimited && offer.cost !== null;
  const allowanceOn = nextAllowanceOn(offer.periodEnd);
  const lede =
    ask === 'sign-in'
      ? 'Sign in free to open the whole problem.'
      : ask === 'token' && offer.cost !== null
        ? `${tokenCount(offer.cost)} opens the rest of it — every solution, its scenes and its memory room. You have ${offer.balance} left.`
        : planHold.unread
          ? 'A subscription you already have stays open. Nothing was charged.'
          : balanceUnread
            ? 'Your token balance could not be read just now. Nothing was spent.'
            : walletSpent
              ? `${
                  offer.balance > 0 && typeof offer.cost === 'number' && offer.cost > offer.balance
                    ? `${tokenCount(offer.cost)} open a whole problem, and ${tokenCount(offer.balance)} left cannot cover it`
                    : offer.cost !== null && offer.cost > 1
                      ? `${tokenCount(offer.cost)} open a whole problem, and your allowance is spent`
                      : 'Your allowance is spent'
                }${allowanceOn ? ` until ${allowanceOn}` : ''}. ${planLabel} opens this problem whole, with ${runLimits}.`
              : `This problem is in the ${planLabel} library. ${planLabel} opens its runner, solutions, dojos and memory room, with ${runLimits}.`;
  return (
    <div
      className={cn(
        'locked-ribbon flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-edge bg-panel2/70 px-3.5 py-2.5',
        className,
      )}
      data-testid="locked-ribbon"
      data-reason={reason}
      data-ask={ask}
    >
      <p className="flex items-center gap-1.5 text-[length:var(--fs-sm)] font-semibold text-ink">
        <LockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
        Reading “{title}” is free
      </p>
      <p className="text-[length:var(--fs-xs)] text-ink3">{lede}</p>
      {planHold.unread ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => planHold.recheck()}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink"
        >
          Check again
        </button>
      ) : balanceUnread ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void reloadWallet()}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink"
        >
          Try again
        </button>
      ) : ask === 'token' && offer.target ? (
        <TokenUnlockButton
          className="ml-auto"
          action={offer.target.action}
          targetKind={offer.target.targetKind}
          targetId={offer.target.targetId}
          label="this problem"
        />
      ) : (
        <button
          tabIndex={0}
          type="button"
          onClick={() => prompt({ source: 'locked-ribbon', featureLabel: title })}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
        >
          {guest ? (
            <>
              <LogInIcon className="h-3.5 w-3.5" aria-hidden />
              Sign in free
            </>
          ) : (
            <>
              <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
              Unlock with {planLabel}
            </>
          )}
        </button>
      )}
    </div>
  );
}
