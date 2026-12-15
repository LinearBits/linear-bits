import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import type { TokenUnlockActionKey, TokenUnlockTargetKind } from '@/platform/api/tokensApi';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useTokens, type TokensApi } from '@/hooks/useTokens';

/**
 * What a viewer must do to see the thing, in the order the product offers it.
 *
 * The precedence is the whole point of naming these, and it is the same on
 * every locked surface:
 *
 *   'sign-in' — anonymous. An account is the free step; a visitor holds no
 *               tokens, so pitching either a spend or a plan skips it.
 *   'token'   — signed in and the balance covers the price. This OUTRANKS the
 *               plan pitch: selling a subscription to someone who can open the
 *               thing right now, out of an allowance they already have, is the
 *               dishonest version of this prompt.
 *   'plan'    — signed in, nothing to spend (or nothing priced here). Now the
 *               subscription is the honest ask, and it comes with when the next
 *               allowance lands so the viewer can also just wait.
 *
 * 'open' is the fourth answer and not an ask at all: an unlimited plan, or a
 * target this account already holds. One `problem_unlock` covers a problem
 * WHOLE — its solutions, its scenes, its memory room — so a surface that sees
 * 'open' must show its content rather than a second wall.
 */
export type UnlockAsk = 'sign-in' | 'token' | 'plan';
type UnlockOutcome = UnlockAsk | 'open';

/**
 * One priced thing a token buys LASTING access to. Costs come from the server,
 * never from here.
 *
 * Consumables (code_run, debug_trace) are deliberately outside this type: they
 * unlock nothing, so there is no "already open" state for a gate to check and
 * no wall for them to stand behind. Their denials arrive as `RunResult.denied`
 * from src/lib/run instead.
 */
export interface UnlockTarget {
  action: TokenUnlockActionKey;
  targetKind: TokenUnlockTargetKind;
  targetId: string;
}

export interface UnlockOffer {
  /**
   * What this surface owes, INCLUDING the 'open' answer. Gates that own the
   * content branch on this.
   */
  outcome: UnlockOutcome;
  /**
   * The ask to put on a control, whatever the surface's own state — the same
   * three-way, with 'open' folded back into the viewer's account status.
   *
   * A withheld block can sit on a page that is otherwise open (a scene past a
   * per-problem allowance), and a control there still needs a label.
   */
  ask: UnlockAsk;
  signedIn: boolean;
  /** Paid plans and admins. Never show them a cost, never debit them. */
  unlimited: boolean;
  /** Server price of the target, or null when nothing is priced here. */
  cost: number | null;
  balance: number;
  /** When the next allowance lands — the honest half of an "out of tokens" ask. */
  periodEnd: Date | null;
  target: UnlockTarget | null;
  /**
   * True once the wallet has actually answered. Until it has, a signed-in
   * viewer's balance reads as 0 and `ask` collapses to `'plan'` — which is
   * indistinguishable from a genuinely empty wallet, and is how a learner
   * holding a thousand tokens got shown an upgrade pitch during a refresh or a
   * token-endpoint outage.
   *
   * `ask` is still correct once this is true; callers use it only to decide
   * whether they may ASSERT emptiness in their copy.
   */
  walletKnown: boolean;
  /**
   * The wallet is still on its way. Distinct from an outage: an errored wallet
   * never resolves, so a surface that waits on it would hang forever.
   */
  walletPending: boolean;
}

/**
 * Resolves the one CTA a locked surface should offer.
 *
 * Pass the target a token would buy, or null for a surface with nothing priced
 * (a walled reading, a feature with no per-item unlock) — that collapses the
 * answer to sign-in or plan, which is what it was before tokens existed.
 */
export function useUnlockOffer(target: UnlockTarget | null): UnlockOffer {
  const tokens = useTokens();
  const staff = useStaffAccess();
  const spendingOn = useFeatureFlag('token_unlocks');
  const planUnconfirmed = useOptionalEntitlements()?.meError === true;
  const priced = unlockOfferFor(staff ? { ...tokens, unlimited: true } : tokens, target);
  const offer = spendingOn ? priced : withoutTokenSpend(priced);
  // A comp or gift lives on `/api/billing/me`. When that read fails the account
  // looks free, and an automatic spend would charge someone who should not pay.
  if (staff || offer.unlimited || !planUnconfirmed || !offer.signedIn) return offer;
  return { ...offer, outcome: 'plan', ask: 'plan', walletKnown: false, walletPending: false };
}

/**
 * {@link useUnlockOffer} over a wallet the caller already holds, so a host
 * that subscribes to the wallet for another reason does not open a second
 * subscription per locked control.
 */
export function unlockOfferFor(tokens: TokensApi, target: UnlockTarget | null): UnlockOffer {
  const cost = target ? tokens.costOf(target.action) : null;
  const affordable = !!target && tokens.canAfford(target.action);
  const held = !!target && tokens.isUnlocked(target.targetKind, target.targetId);
  const canBuy = !!target && cost !== null && cost > 0 && affordable && !tokens.unlimited;

  const ask: UnlockAsk = !tokens.signedIn ? 'sign-in' : canBuy ? 'token' : 'plan';
  const outcome: UnlockOutcome = !tokens.signedIn
    ? 'sign-in'
    : tokens.unlimited || held
      ? 'open'
      : ask;

  // An unlimited plan has nothing to look up, and an anonymous viewer holds no
  // wallet at all — both are "known" without a fetch.
  const walletKnown = !tokens.signedIn || tokens.unlimited || tokens.available;

  return {
    outcome,
    ask,
    signedIn: tokens.signedIn,
    unlimited: tokens.unlimited,
    cost,
    balance: tokens.balance,
    periodEnd: tokens.periodEnd,
    target,
    walletKnown,
    walletPending: tokens.signedIn && !walletKnown && !tokens.errored,
  };
}

/**
 * The offer with `token_unlocks` switched off: a balance that covers the price
 * is no longer a way in, so the ask falls to the plan — and the gates that
 * branch on `outcome` (TokenWall, the auto-spend) never see `'token'`. A target
 * already held stays `'open'`; switching spending off takes nothing back.
 */
export function withoutTokenSpend(offer: UnlockOffer): UnlockOffer {
  if (offer.ask !== 'token') return offer;
  return { ...offer, ask: 'plan', outcome: offer.outcome === 'token' ? 'plan' : offer.outcome };
}

/**
 * True only when the wallet has answered and is empty, or cannot cover the
 * priced target. Those are the only cases copy may say the allowance is spent:
 * a locked reading or quiz has no target, so a known, non-empty balance says
 * nothing about it.
 */
export function walletCannotCover(offer: UnlockOffer): boolean {
  if (!offer.signedIn || !offer.walletKnown || offer.unlimited) return false;
  if (offer.balance <= 0) return true;
  return offer.target !== null && typeof offer.cost === 'number' && offer.cost > offer.balance;
}

/** "1 token" / "3 tokens" — the unit is written out often enough to share. */
export function tokenCount(cost: number): string {
  return `${cost} ${cost === 1 ? 'token' : 'tokens'}`;
}

/**
 * "one token opens" / "4 tokens open". A missing or single-token cost keeps
 * the published sentence; a repriced action has to agree with the button.
 */
export function tokenOpens(cost: number | null | undefined): string {
  if (typeof cost === 'number' && cost > 1) return `${tokenCount(cost)} open`;
  return 'one token opens';
}

export interface LiveMeterSheet {
  unlimited: boolean;
  live: boolean;
  rows: readonly { actionKey: string; cost: number }[];
}

/**
 * Published sentence until the wallet answers. A different server cost replaces
 * it. A plan that does not count tokens uses the included sentence.
 */
export function liveMeterLine(
  sheet: LiveMeterSheet,
  actionKey: string,
  publishedCost: number,
  published: string,
  repriced: (cost: number) => string,
  included: string,
): string {
  if (sheet.unlimited) return included;
  if (!sheet.live) return published;
  const cost = sheet.rows.find((row) => row.actionKey === actionKey)?.cost;
  if (typeof cost !== 'number' || cost === publishedCost) return published;
  return repriced(cost);
}

/**
 * "Mar 4" for the date the next allowance lands, or null when the period end is
 * unknown — a promise of "more tokens soon" with no date is worse than no
 * promise, so callers drop the clause entirely rather than guess.
 */
export function nextAllowanceOn(periodEnd: Date | null): string | null {
  if (!periodEnd) return null;
  return periodEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
