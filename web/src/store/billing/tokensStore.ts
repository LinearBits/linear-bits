import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
import { createRefillTimer, refillTimeIsFuture, type RefillTimer } from './refillTimer';

/**
 * One shared token balance for the whole app.
 *
 * The header chip, the unlock prompts, the dojo gate and the run meter all need
 * the same number, and GET /api/learning/tokens is also what claims the current
 * month's allowance server-side. A per-consumer fetch would mean a request storm
 * on every route change, so the state lives on `AppRuntime` and consumers subscribe.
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

interface TokensStoreRecord {
  snapshot: TokensSnapshot;
  inflight: { key: string; promise: Promise<void> } | null;
  // Bumped by every account change and every forced refresh. A response is only
  // applied when its generation is still current, which is what keeps a slow
  // reply from repopulating a balance after sign-out — the account key alone is
  // not enough, because clearing state on sign-out also clears what to compare
  // the late response against.
  generation: number;
  accountRevision: number;
  spendChain: Promise<unknown>;
  readonly listeners: Set<() => void>;
  // The monthly allowance lands at `period_end`; re-read then so an open tab
  // does not keep the spent balance (and its locks) into the new period.
  readonly refill: RefillTimer;
}

const TOKENS_STORE_TOKEN = createRuntimeToken<TokensStoreRecord>('store/billing/tokens');

function emit(record: TokensStoreRecord): void {
  for (const listener of [...record.listeners]) listener();
}

function scheduleRefill(record: TokensStoreRecord): void {
  const state =
    record.snapshot.status === 'ready' && record.snapshot.accountKey ? record.snapshot.state : null;
  record.refill.schedule(state && !state.unlimited ? state.period_end : null);
}

function setSnapshot(record: TokensStoreRecord, next: TokensSnapshot): void {
  const snap = record.snapshot;
  if (
    snap.accountKey === next.accountKey &&
    snap.status === next.status &&
    snap.state === next.state
  )
    return;
  record.snapshot = next;
  scheduleRefill(record);
  emit(record);
}

function recordOf(runtime: AppRuntime): TokensStoreRecord {
  return runtime.get(TOKENS_STORE_TOKEN, (rt) => {
    const record: TokensStoreRecord = {
      snapshot: IDLE,
      inflight: null,
      generation: 0,
      accountRevision: 0,
      spendChain: Promise.resolve(),
      listeners: new Set(),
      refill: createRefillTimer(() => void refreshTokens(undefined, rt)),
    };
    const reset = () => {
      record.generation += 1;
      record.accountRevision += 1;
      record.inflight = null;
      record.refill.reset();
      setSnapshot(record, IDLE);
    };
    rt.onAccountReset(reset);
    registerAccountSessionReset(reset);
    return record;
  });
}

export function getTokensSnapshot(runtime?: AppRuntime): TokensSnapshot {
  return runtime ? recordOf(runtime).snapshot : IDLE;
}

export function subscribeTokens(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => {};
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

export function useTokensStore(accountKey: string | null): TokensSnapshot {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeTokens(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => getTokensSnapshot(runtime), [runtime]);
  const current = useSyncExternalStore(subscribe, read, read);
  return accountKey && current.accountKey === accountKey ? current : IDLE;
}

/** Narrow selector for access gates so balance/status updates do not re-render list rows. */
export function useTokensUnlimitedStore(accountKey: string | null): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeTokens(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => {
    const snap = getTokensSnapshot(runtime);
    return accountKey && snap.accountKey === accountKey ? Boolean(snap.state?.unlimited) : false;
  }, [accountKey, runtime]);
  return useSyncExternalStore(subscribe, read, () => false);
}

async function load(
  record: TokensStoreRecord,
  accountKey: string,
  forGeneration: number,
  keepOnFailure: boolean,
): Promise<void> {
  setSnapshot(record, {
    accountKey,
    status: 'loading',
    state: record.snapshot.accountKey === accountKey ? record.snapshot.state : null,
  });
  const res = await fetchTokenState();
  // A response from a superseded generation describes an account, or a moment,
  // that is no longer on screen.
  if (forGeneration !== record.generation) return;
  if (!res.ok || !res.data) {
    // A first load has nothing to show. A later read can fail after a charge
    // already painted the server's post-debit balance; dropping that state
    // made the chip and every gate treat a spent wallet as unread. A refusal
    // does not keep it: that balance is the one the server just rejected.
    const prior =
      keepOnFailure && record.snapshot.accountKey === accountKey ? record.snapshot.state : null;
    const kept = prior && refillTimeIsFuture(prior.period_end) ? prior : null;
    setSnapshot(record, { accountKey, status: kept ? 'ready' : 'error', state: kept });
    return;
  }
  setSnapshot(record, { accountKey, status: 'ready', state: res.data });
}

function start(
  record: TokensStoreRecord,
  accountKey: string,
  keepOnFailure: boolean,
): Promise<void> {
  if (record.inflight?.key === accountKey) return record.inflight.promise;
  const forGeneration = record.generation;
  const promise = load(record, accountKey, forGeneration, keepOnFailure).finally(() => {
    if (record.inflight?.key === accountKey && forGeneration === record.generation) {
      record.inflight = null;
    }
  });
  record.inflight = { key: accountKey, promise };
  return promise;
}

/**
 * Loads the balance for accountKey if it is not already loaded. Anonymous
 * viewers hold no tokens, so nothing is fetched for them.
 */
export function ensureTokens(accountKey: string | null, runtime?: AppRuntime): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  if (!accountKey || accountKey === ANONYMOUS_KEY) {
    record.refill.reset();
    if (record.snapshot !== IDLE) {
      record.accountRevision += 1;
      record.generation += 1;
      record.inflight = null;
      setSnapshot(record, IDLE);
    }
    return;
  }
  if (record.snapshot.accountKey !== accountKey) {
    record.refill.reset();
    record.accountRevision += 1;
  }
  if (
    (record.snapshot.accountKey === accountKey && record.snapshot.status === 'ready') ||
    record.inflight?.key === accountKey
  )
    return;
  record.generation += 1;
  void start(record, accountKey, false);
}

export function refreshTokens(
  options?: { keepOnFailure?: boolean },
  runtime?: AppRuntime,
): Promise<void> {
  if (!runtime) return Promise.resolve();
  const record = recordOf(runtime);
  const key = record.snapshot.accountKey;
  if (!key) return Promise.resolve();
  record.generation += 1;
  record.inflight = null;
  return start(record, key, options?.keepOnFailure !== false);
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
  runtime?: AppRuntime,
): Promise<void> {
  if (!runtime) return Promise.resolve();
  const record = recordOf(runtime);
  const state = record.snapshot.state;
  if (!record.snapshot.accountKey || record.snapshot.accountKey !== expectedAccountKey) {
    return Promise.resolve();
  }
  // A failed read after the period ended discarded the old wallet. The run
  // still went through the server, so use it to recover a full current snapshot.
  if (!state) return refreshTokens({ keepOnFailure: false }, runtime);
  // Nothing was debited on an unlimited plan, and a refetch per Run click would
  // be a request storm for the viewer who runs code most.
  if (state.unlimited) return Promise.resolve();
  if (typeof balance === 'number' && balance >= 0 && balance !== state.balance) {
    record.generation += 1;
    record.inflight = null;
    setSnapshot(record, { ...record.snapshot, state: { ...state, balance } });
  }
  return refreshTokens(undefined, runtime);
}

function targetKindFor(action: TokenUnlockActionKey): TokenUnlockTargetKind {
  if (action === 'dojo_session') return 'dojo';
  if (action === 'timed_assessment') return 'assessment';
  return 'problem';
}

/** Paints the balance a 402 already named, so a failed re-read does not forget it. */
function paintRefusedBalance(
  record: TokensStoreRecord,
  accountKey: string | null,
  balance: number,
): void {
  const state = record.snapshot.state;
  if (
    !record.snapshot.accountKey ||
    record.snapshot.accountKey !== accountKey ||
    !state ||
    state.unlimited ||
    balance < 0 ||
    balance === state.balance
  ) {
    return;
  }
  record.generation += 1;
  record.inflight = null;
  setSnapshot(record, { ...record.snapshot, state: { ...state, balance } });
}

/** Paints a successful spend before the re-read, so a failed re-read keeps it. */
function rememberSpend(
  record: TokensStoreRecord,
  accountKey: string | null,
  action: TokenUnlockActionKey,
  targetId: string,
  spend: TokenSpend | null,
): void {
  const state = record.snapshot.state;
  // The spend was answered for the account that clicked; if another one signed
  // in while it was in flight, its wallet must not wear this debit.
  if (!record.snapshot.accountKey || record.snapshot.accountKey !== accountKey) return;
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
  record.generation += 1;
  record.inflight = null;
  setSnapshot(record, { ...record.snapshot, state: { ...state, balance, unlocks } });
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
  runtime?: AppRuntime,
): Promise<TokenSpendOutcome> {
  if (!runtime) {
    return { ok: false, reason: 'unavailable', error: 'Wallet runtime is not available.' };
  }
  const record = recordOf(runtime);
  // Read now, not when the queued spend reaches the server: an earlier spend's
  // refresh can publish a new price in between, and nobody saw that one.
  const expectedCost = expectedCostFor(action, targetId, record.snapshot.state);
  const accountKey = record.snapshot.accountKey;
  const forAccountRevision = record.accountRevision;
  const runOne = () =>
    spendTokensForUnlocked(
      record,
      runtime,
      accountKey,
      forAccountRevision,
      action,
      targetId,
      expectedCost,
      expectedProfileId,
    );
  const run = record.spendChain.then(runOne, runOne);
  record.spendChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function spendTokensForUnlocked(
  record: TokensStoreRecord,
  runtime: AppRuntime,
  accountKey: string | null,
  forAccountRevision: number,
  action: TokenUnlockActionKey,
  targetId: string,
  expectedCost: number | undefined,
  expectedProfileId: string | undefined,
): Promise<TokenSpendOutcome> {
  const currentAccount = () =>
    record.accountRevision === forAccountRevision && record.snapshot.accountKey === accountKey;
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
    ensureTokens(null, runtime);
    return changedAccount();
  }
  if (!res.ok && res.status === 409) {
    // The quote no longer matches what the server would debit, and nothing was
    // charged. Re-read the wallet so the price on screen, and the next quote, are
    // the current ones.
    await refreshTokens({ keepOnFailure: true }, runtime);
    if (!currentAccount()) return changedAccount();
    // Not a new price when the target is now open (granted from another tab, by
    // the click before this one, or by an upgrade to an unlimited plan): the
    // debit is zero, and a quote of zero confirms exactly that.
    if (expectedCost !== 0 && expectedCostFor(action, targetId, record.snapshot.state) === 0) {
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
    if (typeof refused?.balance === 'number') {
      paintRefusedBalance(record, accountKey, refused.balance);
    }
    await refreshTokens({ keepOnFailure: typeof refused?.balance === 'number' }, runtime);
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
  rememberSpend(record, accountKey, action, targetId, res.data);
  await refreshTokens(undefined, runtime);
  if (!currentAccount()) return changedAccount();
  const spend = res.data;
  return {
    ok: true,
    alreadyUnlocked: !!spend?.already_unlocked,
    unlimited: !!spend?.unlimited,
    balance: spend?.balance ?? record.snapshot.state?.balance ?? 0,
  };
}

/** Test helper — clears runtime state between vitest cases. */
export function resetTokensStoreForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const record = recordOf(runtime);
  record.generation += 1;
  record.accountRevision += 1;
  record.snapshot = IDLE;
  record.inflight = null;
  record.spendChain = Promise.resolve();
  record.refill.reset();
  emit(record);
}
