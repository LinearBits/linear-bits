import { useEffect, useState, type ReactNode } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { CoinsIcon, LockIcon } from 'lucide-react';
import { track } from '@/lib/analytics/track';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import '@/shell/auth/product-auth-gate.css';
import { useAuthOptional } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { rememberAutoUnlockConsent } from './autoUnlock';
import { useLockedAccessPrompt } from './useLockedAccessPrompt';
import { tokenCount, type UnlockTarget } from './unlockOutcome';

/**
 * The wall a signed-in viewer sees when a token would open the thing.
 *
 * It wears the same card as ProductPlanGate so a locked surface does not change
 * shape depending on which of the two the viewer qualifies for, but the order of
 * the CTAs is inverted: the spend is the accent button and the subscription is a
 * quiet line under it. Someone holding an allowance that covers this does not
 * need to be sold anything — they need the button.
 */
export function TokenWall({
  target,
  label,
  eyebrow = 'Learn tokens',
  title,
  lede,
  planLabel,
  source,
  preview,
  previewLabel,
  headingLevel = 'h2',
  testId = 'token-wall',
  rememberConsent = false,
  notice,
}: {
  target: UnlockTarget;
  /** What the token buys, e.g. "this problem". Read inside the spend button. */
  label: string;
  eyebrow?: string;
  title: string;
  lede: string;
  /** Resolved name of the plan that stops the counting — never written out. */
  planLabel: string;
  /** Telemetry source for the upgrade path, e.g. 'locked-catalog-item'. */
  source: string;
  preview?: ReactNode;
  /** Names a preview that carries real content — see ProductAuthGate. */
  previewLabel?: string;
  headingLevel?: 'h1' | 'h2';
  testId?: string;
  /**
   * Offer to open the NEXT problems without a wall. Set on the per-problem
   * gate, where a wall per problem would be several hundred approvals of a
   * charge nobody feels; left off for the discrete purchases (a dojo game, an
   * assessment), which are rare enough to be worth confirming each time. It is
   * an unticked box, not the spend itself: the button reads as buying one
   * problem, so consent to the later charges has to be asked for in words.
   */
  rememberConsent?: boolean;
  /** A spend that already failed, so the wall is a retry and not a first ask. */
  notice?: string;
}) {
  const { promptLockedAccess, offer, reloadWallet } = useLockedAccessPrompt(target);
  const [autoOpenLater, setAutoOpenLater] = useState(false);
  const auth = useAuthOptional();
  const accountId = auth?.profile?.id ?? null;
  const isStaff = useStaffAccess();
  const entitlements = useOptionalEntitlements();
  const planStillUnread = planPayloadUnread(entitlements);
  const planUnconfirmed = entitlements?.meError === true;
  const planHeld = planStillUnread || planUnconfirmed;
  // The wallet read failed (not merely pending): the spend button would render
  // nothing, leaving a card with no way forward.
  const walletUnreadable =
    !planHeld && offer.signedIn && !offer.walletKnown && !offer.walletPending;
  const Heading = headingLevel;
  const titleId = `token-wall-${target.targetKind}-${target.targetId}-title`;
  // The offer half of the token funnel: how often a spend is PUT to someone.
  // `token_spend` is how often it is taken, and the gap between the two is the
  // only measure of whether a one-token price is felt as a price at all.
  useEffect(() => {
    if (isStaff || planHeld) return;
    track('paywall_view', { reason: 'token' });
  }, [isStaff, planHeld, target.targetId]);
  return (
    <section
      className="product-auth-gate product-auth-gate--billing relative isolate flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-10"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <div className="product-auth-gate__glow product-auth-gate__glow--one" aria-hidden="true" />
      <div className="product-auth-gate__glow product-auth-gate__glow--two" aria-hidden="true" />
      <div
        className="product-auth-gate__card shadow-theme-xl"
        data-revealed="true"
        // The card is a two-column grid built around a preview; without one the
        // copy would sit in the left column and leave the rest of the card empty.
        {...(preview ? {} : { style: { gridTemplateColumns: 'minmax(0, 1fr)' } })}
      >
        <div className="product-auth-gate__copy">
          <div className="product-auth-gate__icon">
            {planHeld ? (
              <LockIcon className="h-6 w-6" strokeWidth={1.5} />
            ) : (
              <CoinsIcon className="h-6 w-6" strokeWidth={1.5} />
            )}
          </div>
          {planHeld ? null : <span className="product-auth-gate__eyebrow">{eyebrow}</span>}
          <Heading id={titleId}>
            {planStillUnread
              ? 'Checking your plan…'
              : planUnconfirmed
                ? 'We could not confirm your plan'
                : walletUnreadable
                  ? 'Your token balance could not be read'
                  : title}
          </Heading>
          <p className="product-auth-gate__lede">
            {planHeld
              ? 'Nothing was charged.'
              : walletUnreadable
                ? 'Your token balance could not be read just now. Nothing was spent.'
                : lede}
          </p>
          {notice ? (
            <p role="alert" className="text-[length:var(--fs-xs)] text-bad">
              {notice}
            </p>
          ) : null}
          {walletUnreadable ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => void reloadWallet()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-ink"
            >
              Try again
            </button>
          ) : (
            <>
              <TokenUnlockButton
                action={target.action}
                targetKind={target.targetKind}
                targetId={target.targetId}
                label={label}
                {...(rememberConsent
                  ? {
                      onUnlocked: () => {
                        if (autoOpenLater) rememberAutoUnlockConsent(accountId);
                      },
                    }
                  : {})}
              />
              {rememberConsent && !planHeld ? (
                <label className="inline-flex items-center gap-1.5 text-[length:var(--fs-xs)] text-ink2">
                  <input
                    type="checkbox"
                    checked={autoOpenLater}
                    onChange={(event) => setAutoOpenLater(event.target.checked)}
                  />
                  {typeof offer.cost === 'number' && offer.cost > 0
                    ? `Open my next problems without asking (${tokenCount(offer.cost)} each)`
                    : 'Open my next problems without asking'}
                </label>
              ) : null}
            </>
          )}
          {isStaff || planStillUnread || planUnconfirmed || walletUnreadable ? null : (
            <button
              tabIndex={0}
              type="button"
              onClick={() => promptLockedAccess({ reason: 'plan', feature: label, source })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-ink2 transition hover:bg-panel2 hover:text-ink"
            >
              Go unlimited with {planLabel}
            </button>
          )}
        </div>
        {preview ? (
          <aside
            className="product-auth-gate__preview"
            {...(previewLabel ? { 'aria-label': previewLabel } : { 'aria-hidden': true })}
          >
            {preview}
          </aside>
        ) : null}
      </div>
    </section>
  );
}
