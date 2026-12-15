import { useCallback, useMemo } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { usePracticeAccess } from './practiceAccess';
import type { UnlockAsk, UnlockOffer, UnlockTarget } from './unlockOutcome';
import { useLockedAccessPrompt } from './useLockedAccessPrompt';

interface UnlockPromptIntent {
  /** Telemetry label for where the visitor was standing. */
  source: string;
  /** What was withheld, e.g. "Run", "Scene 2". Used in the dialog copy. */
  featureLabel?: string;
  /**
   * Force a different ask than the wallet's current one. Used for a secondary
   * Pro path on a spendable lock — the primary control still spends tokens.
   */
  ask?: UnlockAsk;
}

export interface UnlockPrompt {
  /**
   * What the surrounding SURFACE withholds, or null when it withholds nothing.
   * `'sign-in'` is cleared by a free account; `'plan'` is cleared by a token or
   * a subscription, and `ask` says which of those to offer.
   *
   * Null does not mean nothing is locked — a single withheld scene plate can
   * sit on an otherwise open page. Use `ask` to label a control.
   */
  reason: CatalogLockReason | null;
  /**
   * The ask to put on a control, whatever the surface's own state.
   *
   * Falls back to the viewer's account status rather than to `'plan'`: a
   * per-item lock (a scene past the allowance) can appear on a page that is
   * itself open, and pitching a subscription to a visitor who has not even
   * signed in skips the free step that would have unlocked it. `'token'`
   * outranks `'plan'` for anyone whose allowance already covers the price.
   */
  ask: UnlockAsk;
  /** Price, balance and target behind the `'token'` ask. */
  offer: UnlockOffer;
  /** Display name of the plan that clears a `'plan'` denial. */
  planLabel: string;
  /**
   * The viewer pays but the session lapsed. Callers show
   * {@link SessionExpiredNotice} instead of a pitch — telling a subscriber to
   * buy what they already own is the worst version of this prompt.
   */
  sessionExpired: boolean;
  /** Resolves the ask: sign-in panel, the token spend, or the upgrade path. */
  prompt: (intent: UnlockPromptIntent) => void;
  /** Re-reads the wallet after a failed balance check. */
  reloadWallet: () => Promise<void>;
}

/**
 * The CTA behind every locked affordance, aimed by the surrounding surface.
 *
 * This is the CONTEXTUAL flavor of {@link useLockedAccessPrompt}: that hook
 * takes the reason as an argument because its callers each know which item
 * they are gating, while a locked affordance is anonymous — it only knows it
 * sits inside a read-tier surface. Reading the reason off
 * `PracticeAccessContext` is what lets a locked Run button, a locked scene
 * plate and a locked solutions section all ask the same question without any
 * of them being told who locked them. The same context carries the token
 * target, so none of them has to be told which problem it is standing on
 * either.
 *
 * The dialog routing itself is NOT duplicated here; it delegates, so a
 * provider-less embed or a pricing-page fallback behaves identically whichever
 * flavor opened it.
 */
export function useUnlockPrompt(): UnlockPrompt {
  const access = usePracticeAccess();
  const tokenTargetId = access.state === 'locked' ? (access.tokenTargetId ?? null) : null;
  const target = useMemo<UnlockTarget | null>(
    () =>
      tokenTargetId
        ? {
            action: TOKEN_ACTION_PROBLEM_UNLOCK,
            targetKind: TOKEN_TARGET_PROBLEM,
            targetId: tokenTargetId,
          }
        : null,
    [tokenTargetId],
  );
  // Plan label, session state and the offer all ride on the prompt hook's own
  // subscriptions — a read-tier page carries a dozen of these, and each used to
  // open its own entitlement, integrity and wallet subscriptions on top.
  const { promptLockedAccess, planLabel, sessionExpired, offer, reloadWallet } =
    useLockedAccessPrompt(target);
  const proOnly = access.state === 'locked' && access.proOnly === true;
  const reason = proOnly ? 'plan' : access.state === 'locked' ? access.reason : null;
  const ask = proOnly ? 'plan' : offer.ask;

  const prompt = useCallback(
    ({ source, featureLabel, ask: forcedAsk }: UnlockPromptIntent) => {
      const reason = forcedAsk ?? ask;
      promptLockedAccess({
        reason,
        feature: featureLabel ?? 'this',
        source,
        ...(reason === 'token' && target ? { token: target } : {}),
      });
    },
    [promptLockedAccess, ask, target],
  );

  return { reason, ask, offer, planLabel, sessionExpired, prompt, reloadWallet };
}
