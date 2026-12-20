import { withTimeout } from './timeout.mjs';

// Below the 13s the API leaves this process when its HTTP drain used all its time
// (backend/cmd/server TestShutdownBudgetFitsRailwayDrain), so the phases end here
// rather than in its SIGKILL.
const DEFAULT_TOTAL_TIMEOUT_MS = 12_000;
const DEFAULT_PHASE_TIMEOUT_MS = 8_000;

export async function completeShutdown({
  flushPending,
  destroyServer,
  closePool,
  closeConnections,
  onError,
  timeoutMs = DEFAULT_TOTAL_TIMEOUT_MS,
  phaseTimeoutMs = DEFAULT_PHASE_TIMEOUT_MS,
  now = Date.now,
}) {
  let failed = false;
  const startedAt = now();
  // Start draining pending stores while the server closes, so a slow or stuck
  // destroy does not eat the time the flush needs. The flush phase below runs
  // again after the destroy (joining this one if it is still going) to write
  // what the closing connections stored, and reports any failure.
  if (flushPending && destroyServer) {
    Promise.resolve()
      .then(flushPending)
      .catch(() => {});
  }
  const destroyPhaseMs = Math.min(phaseTimeoutMs, Math.max(1, Math.floor(timeoutMs * 0.35)));
  const phases = [
    ['server shutdown', destroyServer, destroyPhaseMs],
    ['pending store flush', flushPending, phaseTimeoutMs],
    ['Postgres pool shutdown', closePool, phaseTimeoutMs],
  ];

  for (const [phase, action, capMs] of phases) {
    if (!action) continue;
    try {
      const remainingMs = Math.max(1, timeoutMs - (now() - startedAt));
      await withTimeout(
        Promise.resolve().then(action),
        Math.max(1, Math.min(capMs, remainingMs)),
        phase,
      );
    } catch (err) {
      failed = true;
      onError(`[hocuspocus] ${phase} failed:`, err);
      if (phase === 'server shutdown' && closeConnections) {
        try {
          closeConnections();
        } catch {
          // Best-effort socket teardown after destroy timed out.
        }
      }
    }
  }

  return failed ? 1 : 0;
}

/**
 * Route SIGTERM and SIGINT to `shutdown` for the life of the process.
 *
 * `process.once` removed the handler after the first signal, so a second one —
 * Ctrl-C under `npm start`, which delivers SIGINT from the terminal and again
 * from npm, or a repeated SIGTERM during a slow drain — fell back to Node's
 * default action and killed the relay mid-flush, losing every pending store.
 * `shutdown` itself ignores calls after the first.
 */
export function installShutdownSignals(shutdown, { target = process, signals = ['SIGTERM', 'SIGINT'] } = {}) {
  for (const signal of signals) target.on(signal, () => void shutdown(signal));
}
