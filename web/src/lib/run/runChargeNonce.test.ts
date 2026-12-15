import { describe, expect, it } from 'vitest';
import { reuseRunChargeNonce } from './runChargeNonce';
import type { RunResult } from './runnerTypes';

function result(overrides: Partial<RunResult>): RunResult {
  return {
    ok: false,
    stdout: '',
    stderr: '',
    exitCode: null,
    timeMs: 0,
    engine: 'piston',
    ...overrides,
  };
}

describe('reuseRunChargeNonce', () => {
  it('replays an outage and a refusal for free', () => {
    expect(reuseRunChargeNonce(result({ error: 'Run service error (HTTP 502)' }))).toBe(true);
    expect(
      reuseRunChargeNonce(
        result({
          error: 'You are out of tokens for this month.',
          denied: { reason: 'insufficient', message: 'You are out of tokens for this month.' },
        }),
      ),
    ).toBe(true);
  });

  it('buys a new execution after the proxy spent the nonce or the program ran', () => {
    // What the sandbox proxy really answers to a token it already spent. It is
    // a 409, not a 401: the signature is fine, the token is simply used up.
    expect(
      reuseRunChargeNonce(
        result({
          error: 'Run service error (HTTP 409): This run token was already used. Start a new run.',
          charged: { cost: 1, balance: 9, unlimited: false },
        }),
      ),
    ).toBe(false);
    // A token the proxy would not verify (expired in flight, rotated secret)
    // fails the same way for the same bytes, so it is finished too.
    expect(
      reuseRunChargeNonce(
        result({
          error: 'Run service error (HTTP 401): A short-lived run token is required.',
          charged: { cost: 1, balance: 9, unlimited: false },
        }),
      ),
    ).toBe(false);
    expect(
      reuseRunChargeNonce(result({ error: 'Run service response exceeded the output limit' })),
    ).toBe(false);
    expect(reuseRunChargeNonce(result({ ok: true, exitCode: 0, engine: 'piston' }))).toBe(false);
    expect(reuseRunChargeNonce(result({ error: 'Timed out after 3000ms', engine: 'worker' }))).toBe(
      false,
    );
  });

  it('buys a new execution after a paid Piston run timed out or was canceled', () => {
    const charged = { cost: 1, balance: 9, unlimited: false };
    expect(reuseRunChargeNonce(result({ error: 'Timed out after 16000ms', charged }))).toBe(false);
    expect(reuseRunChargeNonce(result({ error: 'Run canceled', charged }))).toBe(false);
    // No debit landed, so the token was never bought and the retry stays free.
    expect(reuseRunChargeNonce(result({ error: 'Timed out after 16000ms' }))).toBe(true);
  });

  it('buys a new execution when the API says the paid run has expired', () => {
    // run_token_api.go refuses to re-issue a token once the first one's window
    // has closed. The run then reaches the proxy with no token, which comes back
    // as a soft denial: it would read as an outage and keep the dead nonce.
    const message = 'This run has expired. Start a new run.';
    expect(
      reuseRunChargeNonce(result({ error: message, denied: { reason: 'unavailable', message } })),
    ).toBe(false);

    const outage = 'The run service is unavailable right now. Try again shortly.';
    expect(
      reuseRunChargeNonce(
        result({ error: outage, denied: { reason: 'unavailable', message: outage } }),
      ),
    ).toBe(true);
  });
});
