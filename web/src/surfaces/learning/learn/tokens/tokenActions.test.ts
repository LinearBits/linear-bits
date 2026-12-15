import { describe, expect, it } from 'vitest';
import { isConsumableTokenAction, isUnlockTargetKind } from '@/platform/api/tokensApi';
import {
  TOKEN_ACTION_CODE_RUN,
  TOKEN_ACTION_DEBUG_TRACE,
  TOKEN_ACTION_DOJO_SESSION,
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_ACTION_TIMED_ASSESSMENT,
  TOKEN_TARGET_ASSESSMENT,
  TOKEN_TARGET_DOJO,
  TOKEN_TARGET_PROBLEM,
  TOKEN_TARGET_RUN,
} from './tokenActions';

/**
 * These keys are the client half of billing.token_prices (migration 240). A
 * drift here does not fail loudly at runtime — it becomes an unpriced action,
 * which reads to the learner as a surface that is free.
 */
describe('token action keys', () => {
  it('names every priced action', () => {
    expect([
      TOKEN_ACTION_PROBLEM_UNLOCK,
      TOKEN_ACTION_DOJO_SESSION,
      TOKEN_ACTION_TIMED_ASSESSMENT,
      TOKEN_ACTION_CODE_RUN,
      TOKEN_ACTION_DEBUG_TRACE,
    ]).toEqual(['problem_unlock', 'dojo_session', 'timed_assessment', 'code_run', 'debug_trace']);
  });

  // The split decides which endpoint charges: an unlock writes a grant through
  // /api/learning/tokens/spend, a consumable is bought per use through
  // /api/learning/run-token. A consumable that took the unlock path would be
  // paid for once and replayed forever.
  it('separates the actions that leave a grant from the ones charged per use', () => {
    for (const action of [
      TOKEN_ACTION_PROBLEM_UNLOCK,
      TOKEN_ACTION_DOJO_SESSION,
      TOKEN_ACTION_TIMED_ASSESSMENT,
    ]) {
      expect(isConsumableTokenAction(action)).toBe(false);
    }
    for (const action of [TOKEN_ACTION_CODE_RUN, TOKEN_ACTION_DEBUG_TRACE]) {
      expect(isConsumableTokenAction(action)).toBe(true);
    }
  });

  it('names the target kind each grant is written against', () => {
    expect([TOKEN_TARGET_PROBLEM, TOKEN_TARGET_DOJO, TOKEN_TARGET_ASSESSMENT]).toEqual([
      'problem',
      'dojo',
      'assessment',
    ]);
    for (const kind of [TOKEN_TARGET_PROBLEM, TOKEN_TARGET_DOJO, TOKEN_TARGET_ASSESSMENT]) {
      expect(isUnlockTargetKind(kind)).toBe(true);
    }
    expect(TOKEN_TARGET_RUN).toBe('run');
    expect(isUnlockTargetKind(TOKEN_TARGET_RUN)).toBe(false);
  });
});
