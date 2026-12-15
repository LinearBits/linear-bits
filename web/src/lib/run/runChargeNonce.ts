import type { RunResult } from './runnerTypes';

/** The proxy's wording when a program printed more than a run may carry. */
const OUTPUT_LIMIT = /exceeded the output limit/i;
/**
 * The proxy turned a paid token away: 409 when it was already spent, 401 when
 * it would not verify (expired in flight, rotated secret). Either way another
 * try with the same nonce presents the same token and is refused the same way.
 */
const SPENT_NONCE = /\(HTTP (?:401|409)\)/;
/**
 * The API's answer to a nonce whose paid window has closed
 * (`runTokenExpiredMessage` in backend/internal/domains/learning/learning/run_token_api.go).
 * It carries no status here: the refusal comes back as a soft denial.
 */
const EXPIRED_RUN = /this run has expired/i;
/**
 * pistonRunner's wording when the deadline or the learner stopped a run. With a
 * debit on the result the token was bought, so execute was (all but always)
 * already in flight and the proxy spent the nonce: replaying it is a 409.
 */
const STOPPED_AFTER_DEBIT = /^(?:Timed out after \d+ms|Run canceled)$/;

/**
 * True when the next click should present the same charge key.
 *
 * The debit is idempotent on the nonce, and the nonce is also what the sandbox
 * proxy spends. A retry is free only when that proxy never accepted the token:
 * an empty wallet, a dropped connection, a 5xx. A program that ran — including
 * one that blew the output cap or the in-browser deadline — already bought its
 * slot. A refused token after a debit (409 spent, 401 unverifiable) is finished,
 * and so is a nonce the API will no longer mint for once its window has passed:
 * replaying either never runs again.
 */
export function reuseRunChargeNonce(result: RunResult): boolean {
  if (result.charged && SPENT_NONCE.test(result.error ?? '')) return false;
  if (result.charged && STOPPED_AFTER_DEBIT.test(result.error ?? '')) return false;
  if (result.denied && EXPIRED_RUN.test(result.denied.message)) return false;
  if (result.denied) return true;
  if (!result.error || result.engine === 'worker') return false;
  return !OUTPUT_LIMIT.test(result.error);
}
