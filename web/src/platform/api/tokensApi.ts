import { platformFetchResult, type PlatformResult } from './platformClient';

/**
 * Learn tokens: the single wallet every signed-in account spends here.
 *
 * One monthly allowance pays for everything that costs anything — opening a
 * problem, an arcade game, a timed assessment, running code, stepping through a
 * debug trace. Paid plans are unlimited and never see a price at all.
 *
 * The server contract lives in
 * backend/internal/domains/learning/learning/tokens_api.go. Costs
 * come from the server rather than a constant here, so an operator can reprice
 * an action — or take one off tokens entirely — without shipping a client.
 */

/**
 * Actions that buy lasting access: the debit writes a grant, and the target
 * stays open for the rest of the token period. `problem_unlock` opens ONE
 * PROBLEM WHOLE — statement, every solution, its scenes, its memory room — so
 * nothing on that problem may ask for a second token.
 */
export type TokenUnlockActionKey = 'problem_unlock' | 'dojo_session' | 'timed_assessment';

/**
 * Actions charged per use. They buy one execution and leave nothing behind, so
 * they never appear in `unlocks` and `isUnlocked` is meaningless for them. They
 * are bought through POST /api/learning/run-token (see lib/run/runToken.ts),
 * never through /api/learning/tokens/spend.
 */
export type TokenConsumableActionKey = 'code_run' | 'debug_trace';

export type TokenActionKey = TokenUnlockActionKey | TokenConsumableActionKey;

/** Target kinds a grant can be written against. */
export type TokenUnlockTargetKind = 'problem' | 'dojo' | 'assessment';

/** `run` is the consumable kind: it is priced, but nothing is ever unlocked. */
export type TokenTargetKind = TokenUnlockTargetKind | 'run';

const TOKEN_CONSUMABLE_ACTIONS: readonly TokenConsumableActionKey[] = ['code_run', 'debug_trace'];

export function isConsumableTokenAction(
  action: TokenActionKey,
): action is TokenConsumableActionKey {
  return (TOKEN_CONSUMABLE_ACTIONS as readonly string[]).includes(action);
}

/** Narrows a kind read from data (a price row, a stored gate) to a grantable one. */
export function isUnlockTargetKind(kind: TokenTargetKind): kind is TokenUnlockTargetKind {
  return kind !== 'run';
}

interface TokenPrice {
  action_key: TokenActionKey;
  target_kind: TokenTargetKind;
  cost: number;
  display_name: string;
  description?: string;
}

interface TokenUnlock {
  action_key: TokenUnlockActionKey;
  target_kind: TokenUnlockTargetKind;
  target_id: string;
  expires_at: string;
}

/** What one action cost this account over the current period. */
interface TokenUsageAction {
  /** A string, not TokenActionKey: the ledger may hold actions this build predates. */
  action_key: string;
  /** How many times it was bought. */
  count: number;
  tokens: number;
}

/**
 * This period's debits, read off the ledger. `balance` alone cannot say this:
 * rollover makes `allowance - balance` meaningless, and operator corrections
 * move the balance without being spend.
 */
export interface TokenUsage {
  spent: number;
  /** ISO time of the period's first debit; absent until something was spent. */
  first_spend_at?: string;
  actions: TokenUsageAction[];
}

export interface TokenState {
  balance: number;
  allowance: number;
  /** Maximum balance rollover may accumulate to; 0 means uncapped. */
  cap: number;
  unlimited: boolean;
  period_ref: string;
  period_end: string;
  prices: TokenPrice[];
  unlocks: TokenUnlock[];
  /** Absent on an API that predates the usage summary, and on unlimited plans. */
  usage?: TokenUsage;
  /**
   * True when /tokens/spend compares an `expected_cost` with the price it would
   * debit and answers 409 instead of charging on a mismatch. Absent on an API
   * that predates it, which must not be sent a quote.
   */
  price_confirmation?: boolean;
}

export interface TokenSpend {
  ok: true;
  action_key: TokenUnlockActionKey;
  target_id: string;
  cost: number;
  balance: number;
  unlimited: boolean;
  /** True when the target was already unlocked, so nothing was charged. */
  already_unlocked: boolean;
  expires_at?: string;
}

export function fetchTokenState(): Promise<PlatformResult<TokenState>> {
  return platformFetchResult('/api/learning/tokens');
}

/**
 * Buys one lasting unlock. Consumable actions are excluded at the type level:
 * this endpoint writes a grant, and a run that left a grant behind would be
 * bought once and replayed forever.
 *
 * `expectedCost` is the price the learner was shown (zero when the wallet shows
 * nothing to pay: an unlimited plan, or a target already open). A server that
 * advertises `price_confirmation` answers 409 with the current `cost` instead of
 * debiting when it differs. Leave it out for a wallet that does not advertise
 * that, and note that zero is a real quote, not an absent one.
 * `expectedProfileId` also binds the click to its account before any debit.
 */
export function spendTokens(
  actionKey: TokenUnlockActionKey,
  targetId: string,
  expectedCost?: number,
  expectedProfileId?: string,
): Promise<PlatformResult<TokenSpend>> {
  return platformFetchResult('/api/learning/tokens/spend', {
    method: 'POST',
    body: JSON.stringify({
      action_key: actionKey,
      target_id: targetId,
      ...(expectedCost === undefined ? {} : { expected_cost: expectedCost }),
      ...(expectedProfileId ? { expected_profile_id: expectedProfileId } : {}),
    }),
  });
}
