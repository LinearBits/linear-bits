import type {
  TokenConsumableActionKey,
  TokenTargetKind,
  TokenUnlockActionKey,
  TokenUnlockTargetKind,
} from '@/platform/api/tokensApi';

/**
 * Action and target identifiers shared with billing.token_prices. The COST is
 * never hard-coded here — it comes from the server so pricing stays operator
 * data — but the keys themselves are a contract, and naming them once keeps a
 * typo from silently becoming an unpriced action (a 404 at spend time).
 *
 * The three unlock actions buy lasting access for the token period.
 * `problem_unlock` is the backbone: one token opens ONE PROBLEM WHOLE, so no
 * surface belonging to an unlocked problem may charge again.
 *
 * The two consumable actions buy a single execution and unlock nothing. They
 * are charged through POST /api/learning/run-token (src/lib/run/runToken.ts) —
 * `spendTokensFor` refuses them, and their target kind never appears in
 * `unlocks`.
 */
export const TOKEN_ACTION_PROBLEM_UNLOCK: TokenUnlockActionKey = 'problem_unlock';
export const TOKEN_ACTION_DOJO_SESSION: TokenUnlockActionKey = 'dojo_session';
export const TOKEN_ACTION_TIMED_ASSESSMENT: TokenUnlockActionKey = 'timed_assessment';

export const TOKEN_ACTION_CODE_RUN: TokenConsumableActionKey = 'code_run';
export const TOKEN_ACTION_DEBUG_TRACE: TokenConsumableActionKey = 'debug_trace';

export const TOKEN_TARGET_PROBLEM: TokenUnlockTargetKind = 'problem';
export const TOKEN_TARGET_DOJO: TokenUnlockTargetKind = 'dojo';
export const TOKEN_TARGET_ASSESSMENT: TokenUnlockTargetKind = 'assessment';

/** The consumable target kind. Nothing is ever unlocked against it. */
export const TOKEN_TARGET_RUN: TokenTargetKind = 'run';
