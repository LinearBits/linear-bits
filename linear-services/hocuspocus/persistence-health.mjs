import { withTimeout } from './timeout.mjs';

const PROBE_CACHE_MS = 5_000;

export function createPersistenceHealthCheck({
  pool,
  health,
  hasPendingStores,
  timeoutMs,
  now = Date.now,
}) {
  let lastProbe = null;
  let probeInFlight = null;

  function probeDatabase() {
    probeInFlight ??= withTimeout(
      Promise.resolve().then(() => pool.query('SELECT NOT pg_is_in_recovery() AS writable')),
      timeoutMs,
      'Postgres health probe',
    )
      .then(
        (res) => (res?.rows?.[0]?.writable === false ? false : true),
        () => false,
      )
      .then((ok) => {
        lastProbe = { at: now(), ok };
      })
      .finally(() => {
        probeInFlight = null;
      });
    return probeInFlight;
  }

  return async function checkPersistence() {
    if (!pool) {
      const status = health.status();
      return status.ok ? { ok: true, detail: 'no database configured' } : status;
    }
    if (!lastProbe || now() - lastProbe.at >= PROBE_CACHE_MS) await probeDatabase();
    if (!lastProbe.ok) return { ok: false, detail: 'database unreachable' };

    // An idle replica can recover without a document write to clear its database error.
    if (!hasPendingStores()) health.clearError();
    return health.status();
  };
}
