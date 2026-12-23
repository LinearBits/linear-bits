import { useEffect, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { insufficientTokenMessage } from '@/lib/run/runToken';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { useTokens } from '@/hooks/useTokens';
import type { TokenSpendOutcome } from '@/store/billing/tokensStore';
import { WALLET_CRITICAL_BELOW } from '@/surfaces/learning/learn/tokens/walletLevel';
import type { UnlockOffer } from './unlockOutcome';

/**
 * Spending a token on a problem WITHOUT making the learner press a button.
 *
 * A problem costs 1 token out of a monthly 1,000, and the catalogue holds a few
 * hundred. So the price is real but the decision is not: asking someone to
 * confirm it on every problem would be several hundred clicks a year to approve
 * a charge they will never feel. The cost is worth showing; the button is not.
 *
 * The compromise is consent ONCE. The first problem a learner opens shows the
 * ordinary token wall, and ticking its "open my next problems without asking"
 * box records that they know what opening a problem costs; from then on the
 * balance simply moves and the header chip shows it. The dashboard wallet card
 * turns it back off. That keeps the one thing a silent charge must never do — surprise
 * someone — while keeping the other few hundred out of the way.
 *
 * Consent is asked for AGAIN once the wallet runs low, because the calculus
 * changes at the bottom: with 40 tokens left, which problems get opened is a
 * decision again, and auto-spending through the last of someone's month is
 * exactly the surprise this is meant to avoid.
 */

/**
 * Consent is per ACCOUNT, not per browser.
 *
 * A single global key meant that on a shared machine — a family laptop, a lab
 * desktop — the second person to sign in inherited the first person's consent
 * and had tokens spent from their wallet without ever being asked. Keyed on the
 * profile id alone, deliberately: the account key `useTokens` builds also folds
 * in session epoch, plan and entitlement state, and consent keyed on that would
 * be wiped by an ordinary plan change or session refresh, re-walling a settled
 * learner for no reason.
 */
const consentKeyFor = (accountId: string) => `linear-pad:auto-unlock-problems:${accountId}`;

/**
 * Below this share of the monthly allowance the learner is asked again. A
 * fraction rather than a count so it tracks an operator repricing the allowance
 * — 1,000 tokens makes this 100, and a smaller allowance scales with it.
 *
 * The wallet's own 'critical' line, not a second number: the moment spending
 * stops being silent is the moment the chip and the nudge bar say why.
 */
const RECONFIRM_BELOW = WALLET_CRITICAL_BELOW;

/**
 * How long a spend may stay in flight before the gate gives up on it. Every
 * request already has a deadline, so this catches what those do not: a spend
 * that answered while the gate never opened (the grant refresh failed) and
 * anything that never settles at all. Either one left the learner on
 * "Opening…" with no way forward.
 */
export const SPENDING_STALE_MS = 2 * 60_000;

/**
 * Shown when a spend threw or went stale. Pressing the wall again is safe: the
 * server charges a target once per token period, and a target whose unlock is
 * live is never charged again (entitlement.SpendForUnlock).
 */
const STUCK_SPEND_MESSAGE =
  'Opening this problem took too long. Try again; a problem is never charged twice.';

function readConsent(accountId: string | null): boolean {
  if (!accountId) return false;
  return readStorageText(consentKeyFor(accountId)) === 'true';
}

function writeConsent(accountId: string | null): void {
  if (!accountId) return;
  writeStorageText(consentKeyFor(accountId), 'true');
}

export type AutoUnlockState =
  /** Nothing to buy here, or the viewer cannot buy it. Render the normal gate. */
  | { status: 'idle' }
  /** Ask first: no consent on record, or the wallet is nearly empty. */
  | { status: 'ask' }
  /** A spend is in flight. Hosts render their resolving placeholder. */
  | { status: 'spending' }
  /**
   * The spend failed. Hosts fall back to the explicit wall rather than
   * retrying: a silent charge that silently fails is the worst of both.
   */
  | { status: 'failed'; error: string };

/**
 * Records that THIS learner has accepted how much a problem costs.
 *
 * Call it only from an explicit opt-in on the wall (the "open later problems
 * without asking" box), never from the purchase alone: a press that reads as
 * buying one problem must not silently start charging for the next ones.
 */
export function rememberAutoUnlockConsent(accountId: string | null): void {
  writeConsent(accountId);
}

export function hasAutoUnlockConsent(accountId: string | null): boolean {
  return readConsent(accountId);
}

/** Turns automatic opening off again: the next locked problem shows its wall. */
export function forgetAutoUnlockConsent(accountId: string | null): void {
  if (!accountId) return;
  removeStorageValue(consentKeyFor(accountId));
}

/**
 * Buys `offer.target` as soon as the surface mounts, when that is allowed.
 *
 * Deliberately keyed to the target id: navigating between problems must charge
 * for each, while re-rendering the same problem must not. The ref, not the
 * state, is what enforces that — state updates lag a fast double render, and
 * this is a hook that spends money.
 */
export function useAutoUnlock(offer: UnlockOffer, enabled = true): AutoUnlockState {
  const tokens = useTokens();
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const accountId = useAuthOptional()?.profile?.id ?? null;
  const [state, setState] = useState<AutoUnlockState>({ status: 'idle' });
  const attempted = useRef<string | null>(null);
  const runGenRef = useRef(0);
  /** The spend still out for `attempted`, so a re-run follows it instead of buying again. */
  const inflight = useRef<{
    targetId: string;
    startedAt: number;
    promise: Promise<TokenSpendOutcome>;
  } | null>(null);
  const targetId = offer.target?.targetId ?? null;
  const action = offer.target?.action ?? null;
  const outcome = offer.outcome;
  const pricedOut = typeof offer.cost === 'number' && offer.cost > 0 && offer.balance < offer.cost;
  const lowBalance =
    offer.balance <= 0 ||
    pricedOut ||
    (tokens.allowance > 0 && offer.balance < Math.ceil(tokens.allowance * RECONFIRM_BELOW));

  // `spend` is read through a ref rather than named as a dependency. It comes
  // off a context value that is not guaranteed stable across renders, and an
  // unstable dependency on an effect that both sets state and SPENDS MONEY is a
  // render loop that bills for every turn of it.
  const spendRef = useRef(tokens.spend);
  spendRef.current = tokens.spend;
  // Read at effect start, not as a dependency. The spend itself refreshes the
  // balance, and listing that number here restarted the effect, dropped the
  // in-flight result, and left the gate on "spending" with no retry.
  const lowBalanceRef = useRef(lowBalance);
  lowBalanceRef.current = lowBalance;

  useEffect(() => {
    if (
      !enabled ||
      !targetId ||
      !action ||
      outcome !== 'token' ||
      planUnconfirmed ||
      planStillUnread
    ) {
      attempted.current = null;
      // Compare before writing: a fresh object every render is the other half
      // of the same loop.
      setState((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
      return;
    }
    if (!readConsent(accountId) || lowBalanceRef.current) {
      setState((prev) => (prev.status === 'ask' ? prev : { status: 'ask' }));
      return;
    }
    // The ref, not the state, is what makes this once-per-target: a state read
    // lags a fast double render, and this is the guard standing between a
    // learner and a double charge.
    let run = inflight.current;
    if (attempted.current === targetId) {
      // A dependency changed while this target's spend was still out. The
      // previous run stopped listening, so follow the same spend again rather
      // than sitting on 'spending' with nothing left to move it; never spend
      // twice.
      if (!run || run.targetId !== targetId) return;
    } else {
      attempted.current = targetId;
      run = { targetId, startedAt: Date.now(), promise: spendRef.current(action, targetId) };
      inflight.current = run;
      setState({ status: 'spending' });
    }
    const current = run;
    const runGen = ++runGenRef.current;
    const isRunCurrent = () => runGenRef.current === runGen;
    const finish = () => {
      if (inflight.current === current) inflight.current = null;
    };
    // A spend that never settles, or settles without the gate opening, must
    // not hold the learner on "Opening…". It falls back to the explicit wall
    // rather than spending again on its own.
    const stale = setTimeout(
      () => {
        if (!isRunCurrent()) return;
        runGenRef.current += 1;
        finish();
        setState({ status: 'failed', error: STUCK_SPEND_MESSAGE });
      },
      Math.max(0, SPENDING_STALE_MS - (Date.now() - current.startedAt)),
    );
    void current.promise.then(
      (result) => {
        if (!isRunCurrent()) return;
        if (!result.ok) {
          clearTimeout(stale);
          finish();
        }
        if (!result.ok && result.reason === 'pending') {
          attempted.current = null;
          setState((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
          return;
        }
        if (result.ok) {
          // No state change on success on purpose: the grant lands in the
          // entitlements map, the surrounding gate re-resolves to 'open', and
          // this hook unmounts with it. Setting 'idle' here would paint one frame
          // of the locked gate before that happens. The stale timer stays: a
          // gate that never opens still reaches the wall.
          return;
        }
        if (result.reason === 'signed-out') {
          openAuthDialog({ tab: 'login', source: 'token-spend-session-expired' });
        }
        setState({
          status: 'failed',
          error:
            result.reason === 'signed-out'
              ? 'Sign in again to open this problem. Nothing was spent.'
              : result.reason === 'insufficient'
                ? typeof result.balance === 'number'
                  ? insufficientTokenMessage(result.balance, result.cost)
                  : 'Not enough tokens left this period.'
                : 'Could not open this problem. Try again.',
        });
      },
      () => {
        // A throw anywhere in the spend path left the gate on "Opening…" for
        // good: nothing else ever moved it off 'spending'.
        clearTimeout(stale);
        finish();
        if (!isRunCurrent()) return;
        runGenRef.current += 1;
        setState({ status: 'failed', error: STUCK_SPEND_MESSAGE });
      },
    );
    return () => {
      runGenRef.current += 1;
      clearTimeout(stale);
    };
  }, [accountId, action, enabled, outcome, planStillUnread, planUnconfirmed, targetId]);

  return state;
}
