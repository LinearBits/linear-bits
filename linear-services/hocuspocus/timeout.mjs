export class OperationTimeoutError extends Error {
  constructor(label, timeoutMs) {
    super(`${label} timed out after ${timeoutMs}ms`);
    this.name = 'OperationTimeoutError';
    this.code = 'ETIMEDOUT';
  }
}

/**
 * Bound `operation` and reject with ETIMEDOUT when it overruns.
 *
 * The timer is deliberately NOT unref'd. An unref'd timer does not hold the
 * event loop open, so in the one case this helper exists for — an operation
 * that never settles (a wedged Postgres socket, a store that never returns) —
 * the loop could drain and Node could exit before the bound ever fired. The
 * caller then never saw ETIMEDOUT, never logged the stuck phase, and the
 * process died quietly with exit code 0: the shutdown bound reported nothing
 * precisely when it mattered. `.finally(clearTimeout)` already releases the
 * handle the instant the race settles, so a referenced timer only holds the
 * loop while the raced operation is genuinely in flight — which is exactly
 * when the process must stay alive.
 *
 * The same hazard is what made store-scheduler.test.mjs and shutdown.test.mjs
 * report `cancelled` instead of `pass` on Node 20 and 22: their stuck-operation
 * tests await a promise that only the timeout can settle, and with nothing else
 * on the loop the runner resolved first ("Promise resolution is still pending
 * but the event loop has already resolved").
 */
export function withTimeout(operation, timeoutMs, label) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return Promise.resolve(operation);
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new OperationTimeoutError(label, timeoutMs)), timeoutMs);
  });
  return Promise.race([Promise.resolve(operation), timeout]).finally(() => clearTimeout(timer));
}
