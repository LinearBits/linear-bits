import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import {
  fetchTokenState,
  isConsumableTokenAction,
  spendTokens,
  type TokenActionKey,
  type TokenSpend,
  type TokenState,
  type TokenUnlockActionKey,
  type TokenUnlockTargetKind,
} from '@/platform/api/tokensApi';
import { createRefillTimer, refillTimeIsFuture } from './refillTimer';

/**
 * One shared token balance for the whole app.
 *
 * The header chip, the unlock prompts, the dojo gate and the run meter all need
 * the same number, and GET /api/learning/tokens is also what claims the current
 * month's allowance server-side. A per-consumer fetch would mean a request storm
 * on every route change, so the state lives here and consumers subscribe.
 *
 * Keyed by account: the balance is per-profile, and serving the previous user's
 * tokens across a sign-out would be both wrong and a disclosure.
 */

type TokensStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface TokensSnapshot {
  accountKey: string | null;
  status: TokensStatus;
  /** Null until the first successful load, or after an account change. */
  state: TokenState | null;
}

export type TokenSpendOutcome =
  | { ok: true; alreadyUnlocked: boolean; unlimited: boolean; balance: number }
  | {
      ok: false;
      reason: 'insufficient' | 'unavailable' | 'signed-out' | 'error' | 'pending';
      error: string;
      accountChanged?: boolean;
      /** Present when the refusal body named what the spend would have cost. */
      cost?: number;
      /** Present when the refusal body named what was left. */
      balance?: number;
    };

const TOKEN_ACTION_PROBLEM_UNLOCK: TokenUnlockActionKey = 'problem_unlock';
const IDLE: TokensSnapshot = { accountKey: null, status: 'idle', state: null };
const ANONYMOUS_KEY = 'anonymous';

let snapshot: TokensSnapshot = IDLE;
let inflight: { key: string; promise: Promise<void> } | null = null;
// Bumped by every account change and every forced refresh. A response is only
// applied when its generation is still current, which is what keeps a slow
// reply from repopulating a balance after sign-out — the account key alone is
// not enough, because clearing state on sign-out also clears what to compare
// the late response against.
let generation = 0;
let accountRevision = 0;
let spendChain: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
// The monthly allowance lands at `period_end`; re-read then so an open tab
// does not keep the spent balance (and its locks) into the new period.
const refill = createRefillTimer(() => refreshTokens());

function scheduleRefill(): void {
  const state = snapshot.status === 'ready' && snapshot.accountKey ? snapshot.state : null;
  refill.schedule(state && !state.unlimited ? state.period_end : null);
}

registerAccountSessionReset(() => {
  generation += 1;
  accountRevision += 1;
  inflight = null;
  refill.reset();
  setSnapshot(IDLE);
});

function emit(): void {
  for (const listener of listeners) listener();
}

function setSnapshot(next: TokensSnapshot): void {
  if (
    snapshot.accountKey === next.accountKey &&
    snapshot.status === next.status &&
    snapshot.state === next.state
  )
    return;
  snapshot = next;
  scheduleRefill();
  emit();
}

export function getTokensSnapshot(): TokensSnapshot {
  return snapshot;
}

export function subscribeTokens(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTokensStore(accountKey: string | null): TokensSnapshot {
  const current = useSyncExternalStore(subscribeTokens, getTokensSnapshot, getTokensSnapshot);
  return accountKey && current.accountKey === accountKey ? current : IDLE;
}

/** Narrow selector for access gates so balance/status updates do not re-render list rows. */
export function useTokensUnlimitedStore(accountKey: string | null): boolean {
  return useSyncExternalStore(
    subscribeTokens,
    () =>
      accountKey && snapshot.accountKey === accountKey ? Boolean(snapshot.state?.unlimited) : false,
    () => false,
  );
}

async function load(
  accountKey: string,
  forGeneration: number,
  keepOnFailure: boolean,
): Promise<void> {
  setSnapshot({
    accountKey,
    status: 'loading',
    state: snapshot.accountKey === accountKey ? snapshot.state : null,
  });
  const res = await fetchTokenState();
  // A response from a superseded generation describes an account, or a moment,
  // that is no longer on screen.
  if (forGeneration !== generation) return;
  if (!res.ok || !res.data) {
    // A first load has nothing to show. A later read can fail after a charge
    // already painted the server's post-debit balance; dropping that state
    // made the chip and every gate treat a spent wallet as unread. A refusal
    // does not keep it: that balance is the one the server just rejected.
    const prior = keepOnFailure && snapshot.accountKey === accountKey ? snapshot.state : null;
    const kept = prior && refillTimeIsFuture(prior.period_end) ? prior : null;
    setSnapshot({ accountKey, status: kept ? 'ready' : 'error', state: kept });
    return;
  }
  setSnapshot({ accountKey, status: 'ready', state: res.data });
}

function start(accountKey: string, keepOnFailure: boolean): Promise<void> {
  if (inflight?.key === accountKey) return inflight.promise;
  const forGeneration = generation;
  const promise = load(accountKey, forGeneration, keepOnFailure).finally(() => {
    if (inflight?.key === accountKey && forGeneration === generation) inflight = null;
  });
  inflight = { key: accountKey, promise };
  return promise;
}

/**
 * Loads the balance for accountKey if it is not already loaded. Anonymous
 * viewers hold no tokens, so nothing is fetched for them.
 */
export function ensureTokens(accountKey: string | null): void {
  if (!accountKey || accountKey === ANONYMOUS_KEY) {
    refill.reset();
    if (snapshot !== IDLE) {
      accountRevision += 1;
      generation += 1;
      inflight = null;
      setSnapshot(IDLE);
    }
    return;
  }
  if (snapshot.accountKey !== accountKey) {
    refill.reset();
    accountRevision += 1;
  }
  if (
    (snapshot.accountKey === accountKey && snapshot.status === 'ready') ||
    inflight?.key === accountKey
  )
    return;
  generation += 1;
  void start(accountKey, false);
}

export function refreshTokens(options?: { keepOnFailure?: boolean }): Promise<void> {
  const key = snapshot.accountKey;
  if (!key) return Promise.resolve();
  generation += 1;
  inflight = null;
  return start(key, options?.keepOnFailure !== false);
}

/**
 * Records a debit that was taken somewhere other than this store.
 *
 * Runs and debug traces are charged by POST /api/learning/run-token, which
 * never touches this state. Without a nudge the header chip would keep showing
 * the pre-run balance until something else happened to refetch, and a learner
 * who runs code and watches the number stand still concludes the meter is
 * broken.
 *
 * `balance` is the server's post-debit figure (RunTokenGrant.balance, negative
 * for unlimited plans): applying it paints the new number in the same frame,
 * and the refresh that follows re-reads whatever else moved.
 * The caller supplies the account key from run start, so a late response cannot
 * paint another learner's wallet after a session change.
 */
export function noteTokensCharged(
  balance: number | undefined,
  expectedAccountKey: string | null,
): Promise<void> {
  const state = snapshot.state;
  if (!snapshot.accountKey || snapshot.accountKey !== expectedAccountKey) return Promise.resolve();
  // A failed read after the period ended discarded the old wallet. The run
  // still went through the server, so use it to recover a full current snapshot.
  if (!state) return refreshTokens({ keepOnFailure: false });
  // Nothing was debited on an unlimited plan, and a refetch per Run click would
  // be a request storm for the viewer who runs code most.
  if (state.unlimited) return Promise.resolve();
  if (typeof balance === 'number' && balance >= 0 && balance !== state.balance) {
    generation += 1;
    inflight = null;
    setSnapshot({ ...snapshot, state: { ...state, balance } });
  }
  return refreshTokens();
}

function targetKindFor(action: TokenUnlockActionKey): TokenUnlockTargetKind {
  if (action === 'dojo_session') return 'dojo';
  if (action === 'timed_assessment') return 'assessment';
  return 'problem';
}

/** Paints the balance a 402 already named, so a failed re-read does not forget it. */
function paintRefusedBalance(accountKey: string | null, balance: number): void {
  const state = snapshot.state;
  if (
    !snapshot.accountKey ||
    snapshot.accountKey !== accountKey ||
    !state ||
    state.unlimited ||
    balance < 0 ||
    balance === state.balance
  ) {
    return;
  }
  generation += 1;
  inflight = null;
  setSnapshot({ ...snapshot, state: { ...state, balance } });
}

/** Paints a successful spend before the re-read, so a failed re-read keeps it. */
function rememberSpend(
  accountKey: string | null,
  action: TokenUnlockActionKey,
  targetId: string,
  spend: TokenSpend | null,
): void {
  const state = snapshot.state;
  // The spend was answered for the account that clicked; if another one signed
  // in while it was in flight, its wallet must not wear this debit.
  if (!snapshot.accountKey || snapshot.accountKey !== accountKey) return;
  if (!state || !spend || spend.unlimited || state.unlimited) return;
  const kind = targetKindFor(action);
  const alreadyListed = state.unlocks.some(
    (unlock) => unlock.target_kind === kind && unlock.target_id === targetId,
  );
  const unlocks =
    spend.already_unlocked || !spend.expires_at || alreadyListed
      ? state.unlocks
      : [
          ...state.unlocks,
          {
            action_key: action,
            target_kind: kind,
            target_id: targetId,
            expires_at: spend.expires_at,
          },
        ];
  const balance =
    typeof spend.balance === 'number' && spend.balance >= 0 ? spend.balance : state.balance;
  if (balance === state.balance && unlocks === state.unlocks) return;
  generation += 1;
  inflight = null;
  setSnapshot({ ...snapshot, state: { ...state, balance, unlocks } });
}

export function tokenCostOf(action: TokenActionKey, state: TokenState | null): number | null {
  const price = state?.prices.find((p) => p.action_key === action);
  return price ? price.cost : null;
}

export function isTokenUnlockedLocally(
  kind: TokenUnlockTargetKind,
  targetId: string,
  state: TokenState | null,
): boolean {
  const unlocks = state?.unlocks ?? [];
  return unlocks.some(
    (u) =>
      u.target_kind === kind && u.target_id === targetId && Date.parse(u.expires_at) > Date.now(),
  );
}

/**
 * What the wallet snapshot says this spend will debit: the price on screen, or
 * zero where the server's effective debit is zero (an unlimited plan, a target
 * whose grant is live). Undefined when there is nothing to quote: no price has
 * been read, or the API does not advertise `price_confirmation`.
 */
function expectedCostFor(
  action: TokenUnlockActionKey,
  targetId: string,
  state: TokenState | null,
): number | undefined {
  if (!state?.price_confirmation) return undefined;
  if (state.unlimited || isTokenUnlockedLocally(targetKindFor(action), targetId, state)) return 0;
  return tokenCostOf(action, state) ?? undefined;
}

/** Omits the quote entirely, rather than sending `undefined`, when there is none. */
function sendSpend(
  action: TokenUnlockActionKey,
  targetId: string,
  expectedCost: number | undefined,
  expectedProfileId: string | undefined,
): ReturnType<typeof spendTokens> {
  if (expectedProfileId) return spendTokens(action, targetId, expectedCost, expectedProfileId);
  return expectedCost === undefined
    ? spendTokens(action, targetId)
    : spendTokens(action, targetId, expectedCost);
}

/**
 * Spends tokens on one target. The balance is always reloaded afterwards,
 * including on refusal: the server is authoritative about what a spend cost and
 * what is left, and a 402 is the one moment the client's number is provably
 * stale.
 *
 * The server is asked to debit only the price the wallet showed, and refuses
 * with a 409 when it has moved. That is what keeps a wallet read before an
 * operator repriced an action, left open in a tab, from being charged the new
 * price unseen; the silent consent-once unlock in particular must never spend
 * at a price nobody was shown.
 */
export async function spendTokensFor(
  action: TokenUnlockActionKey,
  targetId: string,
  expectedProfileId?: string,
): Promise<TokenSpendOutcome> {
  // Read now, not when the queued spend reaches the server: an earlier spend's
  // refresh can publish a new price in between, and nobody saw that one.
  const expectedCost = expectedCostFor(action, targetId, snapshot.state);
  const accountKey = snapshot.accountKey;
  const forAccountRevision = accountRevision;
  const runOne = () =>
    spendTokensForUnlocked(
      accountKey,
      forAccountRevision,
      action,
      targetId,
      expectedCost,
      expectedProfileId,
    );
  const run = spendChain.then(runOne, runOne);
  spendChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function spendTokensForUnlocked(
  accountKey: string | null,
  forAccountRevision: number,
  action: TokenUnlockActionKey,
  targetId: string,
  expectedCost: number | undefined,
  expectedProfileId: string | undefined,
): Promise<TokenSpendOutcome> {
  const currentAccount = () =>
    accountRevision === forAccountRevision && snapshot.accountKey === accountKey;
  const changedAccount = (): TokenSpendOutcome => ({
    ok: false,
    reason: 'unavailable',
    error: 'Account changed while the unlock was pending. Try again from the current account.',
    accountChanged: true,
  });
  if (!currentAccount()) return changedAccount();
  // The signature already excludes these; this catches a key that arrived as
  // data — a server price row, a stored intent. A consumable reaching /spend
  // would write a grant, and one paid run would then replay forever. Runs are
  // bought per use through POST /api/learning/run-token instead.
  if (isConsumableTokenAction(action)) {
    return {
      ok: false,
      reason: 'unavailable',
      error: 'Runs and debug traces are charged per use, not unlocked.',
    };
  }
  let res = await sendSpend(action, targetId, expectedCost, expectedProfileId);
  if (!currentAccount()) return changedAccount();
  if (!res.ok && res.status === 412) {
    ensureTokens(null);
    return changedAccount();
  }
  if (!res.ok && res.status === 409) {
    // The quote no longer matches what the server would debit, and nothing was
    // charged. Re-read the wallet so the price on screen, and the next quote, are
    // the current ones.
    await refreshTokens({ keepOnFailure: true });
    if (!currentAccount()) return changedAccount();
    // Not a new price when the target is now open (granted from another tab, by
    // the click before this one, or by an upgrade to an unlimited plan): the
    // debit is zero, and a quote of zero confirms exactly that.
    if (expectedCost !== 0 && expectedCostFor(action, targetId, snapshot.state) === 0) {
      res = await sendSpend(action, targetId, 0, expectedProfileId);
      if (!currentAccount()) return changedAccount();
    }
  }
  if (!res.ok) {
    if (res.status === 409) {
      const cost = res.details?.cost;
      const price =
        typeof cost === 'number' ? ` to ${cost} ${cost === 1 ? 'token' : 'tokens'}` : '';
      return {
        ok: false,
        reason: 'error',
        error: `The price changed${price}. Nothing was spent.`,
        ...(typeof cost === 'number' ? { cost } : {}),
      };
    }
    const refused = res.status === 402 ? res.details : undefined;
    if (typeof refused?.balance === 'number') paintRefusedBalance(accountKey, refused.balance);
    await refreshTokens({ keepOnFailure: typeof refused?.balance === 'number' });
    if (!currentAccount()) return changedAccount();
    if (res.status === 402) {
      return {
        ok: false,
        reason: 'insufficient',
        error: res.error,
        ...(typeof refused?.cost === 'number' ? { cost: refused.cost } : {}),
        ...(typeof refused?.balance === 'number' ? { balance: refused.balance } : {}),
      };
    }
    // 401 and 404 answer different questions and must not share a reason: a
    // lapsed session is fixed by signing in, while an unpriced action means
    // there is nothing here to buy and the plan is the honest ask.
    if (res.status === 401) {
      return { ok: false, reason: 'signed-out', error: res.error };
    }
    if (res.status === 404) {
      return { ok: false, reason: 'unavailable', error: res.error };
    }
    return { ok: false, reason: 'error', error: res.error };
  }
  // Bodies are painted per viewer, and this viewer just changed: the problem
  // was fetched at the read tier with its solutions stripped, and that payload
  // is what every cache still holds. Dropped BEFORE the balance refresh, because
  // the unlock lands in that refresh and the surfaces keyed on it re-pull the
  // moment it does — a learner who paid a token and then met "the content
  // service is unreachable" had been handed the stripped copy back.
  if (action === TOKEN_ACTION_PROBLEM_UNLOCK) clearContentBodyCaches();
  rememberSpend(accountKey, action, targetId, res.data);
  await refreshTokens();
  if (!currentAccount()) return changedAccount();
  const spend = res.data;
  return {
    ok: true,
    alreadyUnlocked: !!spend?.already_unlocked,
    unlimited: !!spend?.unlimited,
    balance: spend?.balance ?? snapshot.state?.balance ?? 0,
  };
}

/** Test helper — clears module state between vitest cases. */
export function resetTokensStoreForTests(): void {
  generation += 1;
  accountRevision += 1;
  snapshot = IDLE;
  inflight = null;
  spendChain = Promise.resolve();
  refill.reset();
  emit();
}
