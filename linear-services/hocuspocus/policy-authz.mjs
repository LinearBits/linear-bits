/**
 * Live authorization re-checks, persistence/authz health tracking, connection
 * access holds, and revocation sweeps for the Hocuspocus relay.
 */

/**
 * Wrap a logger so a flood cannot become a log flood: the first line goes out,
 * then at most one per `everyMs`, carrying the count of lines held back.
 */
export function createLogThrottle(log, { everyMs = 10_000, now = Date.now } = {}) {
  let lastAt = null;
  let held = 0;
  return (message) => {
    const at = now();
    if (lastAt !== null && at - lastAt < everyMs) {
      held += 1;
      return;
    }
    lastAt = at;
    log(held > 0 ? `${message} (${held} more since the last line)` : message);
    held = 0;
  };
}

/**
 * Persistence health behind /healthz.
 *
 * Transient failures (a Postgres blip) clear themselves once a query succeeds.
 * One document is never the replica's health: a room that outgrew the ceiling
 * used to fail /healthz for good, which restarted the relay (and, embedded,
 * failed the pad API's /readyz) and took every other room down with it.
 * createDocumentSizeGuard refuses the update that would get it there instead.
 */
export function createPersistenceHealth() {
  let lastError = null;
  let authzError = null;
  return {
    recordError(detail) {
      lastError = String(detail);
    },
    clearError() {
      lastError = null;
    },
    get lastError() {
      return lastError;
    },
    recordAuthzError(detail) {
      authzError = String(detail);
    },
    clearAuthzError() {
      authzError = null;
    },
    status() {
      if (lastError) return { ok: false, detail: 'last store failed' };
      if (authzError) return { ok: false, detail: 'authorization degraded' };
      return { ok: true, detail: 'ok' };
    },
  };
}

/** Consecutive indeterminate re-checks before a connection is denied. */
export const AUTHZ_UNKNOWN_DENY_AFTER = 2;

/**
 * Authorization health as /healthz reports it.
 *
 * One indeterminate sweep (the pad API redeploying, a 3 s timeout under load)
 * used to flip /healthz to 503 at once, and the Docker healthcheck then
 * restarted the relay — dropping every live room over the same blip the authz
 * streak above deliberately tolerates. Health now degrades only after the same
 * number of consecutive indeterminate sweeps that would start denying
 * connections, and an authoritative sweep (or one with nothing to check)
 * recovers it.
 */
export function createAuthzHealthTracker(health, { degradeAfter = AUTHZ_UNKNOWN_DENY_AFTER } = {}) {
  let streak = 0;
  return {
    /** Report one sweep. Returns whether authorization health is degraded after it. */
    record({ unknown = 0 } = {}) {
      if (unknown > 0) {
        streak += 1;
        if (streak >= degradeAfter) {
          health.recordAuthzError('live authorization re-check failed');
          return true;
        }
        return false;
      }
      streak = 0;
      health.clearAuthzError();
      return false;
    },
    get streak() {
      return streak;
    },
  };
}

/**
 * One authorization question: this user, in this document, holding this guest
 * token. The sweep checks it once, and the retry streak counts it, per key.
 */
function authzKey(documentName, sub, gth) {
  return `${documentName}\0${sub}\0${gth || ''}`;
}

async function discardBody(res) {
  try {
    await res.body?.cancel();
  } catch {
    // Already consumed or errored: nothing left to release.
  }
}

/**
 * Live authorization re-check against the pad API.
 *
 * A collab token is valid for its whole TTL and is only ever checked at connect
 * time, so locking an interview board or ending the session did not reach a
 * guest who was ALREADY connected — they kept writing to the relay until they
 * chose to leave. This asks the pad API again for every live connection.
 *
 * 401/403 fail closed immediately — those are definitive auth failures, not
 * blips. A 5xx, timeout, or malformed body is indeterminate: one retry keeps a
 * brief outage from ejecting the room; a second unknown denies the connection.
 *
 * An allowed verdict may also say `readOnly: true` (a spectator, or a non-host
 * while the host has the board locked); see connectionReadOnly for what the
 * relay does with it. Only an authoritative `{"allowed":true,"readOnly":true}`
 * sets it — an indeterminate verdict never carries it.
 */
export function createDocumentAuthz({
  endpoint,
  secret,
  origin = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = 3000,
}) {
  if (!endpoint || !secret) return null;
  // The pad API exempts /api/collab/authz from the browser Origin check because
  // this call carries no cookie — X-Collab-Secret is the credential. An
  // allowlisted Origin is still sent when one is configured so an older API
  // that has not picked up the exemption keeps accepting the re-check.
  const headers = {
    'Content-Type': 'application/json',
    'X-Collab-Secret': secret,
    ...(origin ? { Origin: origin } : {}),
  };
  const unknownStreak = new Map();
  // First unknown is a retry; the second denies. 401/403 never enter this path.
  const UNKNOWN_DENY_AFTER = AUTHZ_UNKNOWN_DENY_AFTER;
  /** One question to the pad API, with no retry bookkeeping. */
  async function ask(documentName, sub, gth) {
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers,
        // POST, not a query string: the profile id must not land in access logs.
        body: JSON.stringify({ document: documentName, sub, gth: gth || undefined }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      // Only a 2xx body is read. Leaving any other unread holds its pooled
      // socket until garbage collection, once per sweep while the API errors.
      if (!res.ok) await discardBody(res);
      if (res.status === 401 || res.status === 403) {
        return {
          allowed: false,
          reason: `authz denied (${res.status})`,
        };
      }
      if (!res.ok) {
        return {
          allowed: true,
          indeterminate: true,
          reason: `authz unavailable (${res.status})`,
        };
      }
      const body = await res.json();
      if (body?.allowed === false) return { allowed: false, reason: String(body.reason ?? 'revoked') };
      if (body?.allowed === true) {
        if (body.readOnly === true) return { allowed: true, readOnly: true };
        const deny = denyList(body.deny);
        return deny.length ? { allowed: true, deny } : { allowed: true };
      }
      return {
        allowed: true,
        indeterminate: true,
        reason: 'authz returned an invalid response',
      };
    } catch {
      return {
        allowed: true,
        indeterminate: true,
        reason: 'authz unreachable',
      };
    }
  }
  async function admission(documentName, sub, gth = '') {
    const verdict = await ask(documentName, sub, gth);
    // Connect-time admission fails closed on indeterminate responses so a
    // revoked/suspended user cannot open a fresh session during a Pad outage.
    // Callers acting on already-live connections check verdict.indeterminate to
    // defer to the periodic sweep's retry budget instead of kicking live rooms.
    if (verdict.indeterminate) return { allowed: false, indeterminate: true, readOnly: false };
    if (verdict.allowed !== true) return { allowed: verdict.allowed, readOnly: false };
    return { allowed: true, readOnly: verdict.readOnly === true, deny: verdict.deny ?? [] };
  }
  return {
    endpoint,
    async check(documentName, sub, gth = '') {
      // Keyed like the sweep's groups: one user holding two guest tokens in a room
      // is two groups, and a shared streak let one unreachable sweep deny the second.
      const key = authzKey(documentName, sub, gth);
      const verdict = await ask(documentName, sub, gth);
      if (verdict.indeterminate) {
        const n = (unknownStreak.get(key) ?? 0) + 1;
        unknownStreak.set(key, n);
        if (n >= UNKNOWN_DENY_AFTER) {
          // Still indeterminate: the API never answered. Dropping the flag here
          // made the sweep that starts denying report zero unknowns, so
          // /healthz recovered at the exact moment it should have degraded.
          return {
            allowed: false,
            indeterminate: true,
            reason: 'authz unavailable after retries',
          };
        }
        return verdict;
      }
      unknownStreak.delete(key);
      return verdict;
    },
    /**
     * The connect-time question: false only on a definitive denial. A collab token
     * stays validly signed for its whole TTL after a kick, a lock or an invite
     * rotation, and the sweep only closes the connection it finds, so a client
     * replaying the token was admitted again for another sweep interval each time.
     * An unanswered check admits (the sweep's retry rule still applies to the
     * live connection) and never touches the sweep's retry streak.
     */
    async admits(documentName, sub, gth = '') {
      return (await admission(documentName, sub, gth)).allowed;
    },
    /**
     * `admits`, plus whether the pad API wants the connection read-only. An
     * indeterminate answer carries no `readOnly`: the token's own `ro` applies,
     * and the sweep corrects it once the API answers.
     */
    admission,
    /** Forget a key's retry streak once its last connection closes. */
    forget(documentName, sub, gth = '') {
      unknownStreak.delete(authzKey(documentName, sub, gth));
    },
  };
}

/**
 * Whether a connection must be read-only (Hocuspocus `connection.readOnly`:
 * sync and awareness still flow, every document update is refused).
 *
 * An authoritative allowed verdict decides, in both directions: a lock reaches
 * a connected guest on the next sweep, and an unlock — or a spectator taking a
 * seat — hands the write back. The collab token's `ro` claim only describes the
 * room when it was minted; the pad API answers from the same rule
 * (collab.roomAccess) about the room as it is now, so holding a connection to a
 * stale `ro` left a guest who joined a locked board unable to save anything
 * after the unlock until their socket happened to reconnect. The token's `ro`
 * still applies at connect time while the API cannot answer. Returns undefined
 * when the verdict must not change anything: a denial (the connection is being
 * closed) or an indeterminate answer (the API did not say).
 *
 * @param {{ allowed?: boolean, indeterminate?: boolean, readOnly?: boolean } | undefined} verdict
 * @returns {boolean | undefined}
 */
export function connectionReadOnly(verdict) {
  if (verdict?.allowed !== true || verdict.indeterminate) return undefined;
  return verdict.readOnly === true;
}

/**
 * The document root types a connection may not write, from an authoritative
 * allowed verdict (see connectionReadOnly); undefined when the verdict must
 * not change anything.
 *
 * @param {{ allowed?: boolean, indeterminate?: boolean, deny?: string[] } | undefined} verdict
 * @returns {string[] | undefined}
 */
export function connectionDeny(verdict) {
  if (verdict?.allowed !== true || verdict.indeterminate) return undefined;
  return verdict.deny ?? [];
}

/** A `deny` claim or verdict field as a list of root type names. */
export function denyList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((name) => typeof name === 'string' && name).slice(0, 32);
}

/**
 * Holds a connection read-only after it wrote to one or more denied roots so a
 * subsequent authorization sweep only lifts the hold once those roots are no
 * longer denied. A `'*'` hold (malformed or unplaceable update) names no root,
 * so the next writable verdict lifts it with a resync: an honest client's
 * unplaceable update only referenced structs the relay refused earlier, and
 * the resync delivers them; a forged one is simply held again.
 *
 * @param {{ readOnly: boolean, scopeHoldRoots?: Set<string> | null }} connection
 * @param {Iterable<string>} violatedRoots
 */
export function holdConnectionForScope(connection, violatedRoots) {
  const held = connection.scopeHoldRoots ?? new Set();
  for (const root of violatedRoots) held.add(root);
  if (held.size === 0) return;
  connection.scopeHoldRoots = held;
  connection.readOnly = true;
}

/**
 * Applies `readOnly` (from connectionReadOnly) to a live connection.
 *
 * Lifting it also calls `resync`, which must send the client a sync step 1.
 * Every update the relay refused while the connection was read-only is missing
 * from the document, and Yjs holds each later update from that client as
 * pending until the missing ones arrive — so without a fresh sync, everything
 * the client wrote after the write came back stayed invisible to the room until
 * it reconnected. The client answers the sync step with all of it.
 *
 * When the connection is held read-only for a scope violation (`scopeHoldRoots`),
 * lifting `readOnly` while those roots are STILL in `currentDeny` would make
 * `resync` re-send the exact same unapplied denied-root struct in SyncStep2 and
 * wedge every subsequent valid edit in a 60s refusal loop. The hold is lifted
 * only once `currentDeny` no longer blocks any held root.
 *
 * @param {{ readOnly: boolean, scopeHoldRoots?: Set<string> | null }} connection
 * @param {boolean | undefined} readOnly
 * @param {(connection: object) => void} resync
 * @param {Iterable<string>} [currentDeny]
 */
export function applyConnectionAccess(connection, readOnly, resync, currentDeny) {
  if (readOnly === undefined) return;
  if (readOnly) {
    connection.readOnly = true;
    return;
  }
  const held = connection.scopeHoldRoots;
  if (held?.size) {
    const deniedNow = new Set(currentDeny ?? []);
    if ([...held].some((root) => deniedNow.has(root))) {
      connection.readOnly = true;
      return;
    }
    connection.scopeHoldRoots = null;
  }
  if (!connection.readOnly) return;
  connection.readOnly = false;
  resync(connection);
}

/** Live connections, so a revoked one can be found and closed. */
export function createConnectionRegistry() {
  /** @type {Map<object, { key: string, documentName: string }>} */
  const live = new Map();
  /** @type {Map<string, Set<object>>} */
  const byDocument = new Map();
  /** @type {Map<string, number>} */
  const openPerKey = new Map();
  return {
    track(entry) {
      if (!live.has(entry)) {
        const { documentName, sub, gth } = entry;
        const key = authzKey(documentName, sub, gth);
        live.set(entry, { key, documentName });
        openPerKey.set(key, (openPerKey.get(key) ?? 0) + 1);
        let connections = byDocument.get(documentName);
        if (!connections) {
          connections = new Set();
          byDocument.set(documentName, connections);
        }
        connections.add(entry);
      }
      return () => {
        const tracked = live.get(entry);
        if (!tracked) return false;
        const { key, documentName } = tracked;
        live.delete(entry);
        const connections = byDocument.get(documentName);
        connections.delete(entry);
        if (connections.size === 0) byDocument.delete(documentName);
        const left = openPerKey.get(key) - 1;
        if (left > 0) openPerKey.set(key, left);
        else openPerKey.delete(key);
        return true;
      };
    },
    entries(documentName) {
      return documentName === undefined ? [...live.keys()] : [...(byDocument.get(documentName) ?? [])];
    },
    /** Whether any live connection is still open for this document, user and guest token. */
    has(documentName, sub, gth = '') {
      return openPerKey.has(authzKey(documentName, sub, gth));
    },
    get size() {
      return live.size;
    },
  };
}

/**
 * Re-check live connections with bounded concurrency, reporting each verdict as
 * soon as it resolves. Returns how many connections were denied.
 *
 * Connections are checked once per document, user and guest-token pair: two tabs
 * of the same learner in one room used to cost two identical API calls every
 * sweep, and — because each call advanced the same retry streak — a single
 * unreachable-API sweep denied that learner outright instead of retrying.
 */
export async function sweepRevocations(registry, authz, onVerdict, { concurrency = 8, documentName } = {}) {
  if (!authz) return 0;
  const groups = new Map();
  for (const entry of registry.entries(documentName)) {
    const key = authzKey(entry.documentName, entry.sub, entry.gth);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  const pending = [...groups.values()];
  const workerCount = Math.min(
    pending.length,
    Math.max(1, Math.min(32, Number.isFinite(concurrency) ? Math.floor(concurrency) : 8)),
  );
  let revoked = 0;
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < pending.length) {
      const group = pending[nextIndex++];
      const [first] = group;
      const verdict = await authz.check(first.documentName, first.sub, first.gth);
      // The last connection may have closed while the check was in flight: its
      // close already forgot the streak, which this verdict has just re-created.
      if (registry.has && !registry.has(first.documentName, first.sub, first.gth)) {
        authz.forget?.(first.documentName, first.sub, first.gth);
      }
      for (const entry of group) {
        if (!verdict.allowed) revoked += 1;
        onVerdict(entry, verdict);
      }
    }
  };
  await Promise.all(Array.from({ length: workerCount }, worker));
  return revoked;
}

/** Coalesce timer ticks while one authorization sweep is still running. */
export function createNonOverlappingSweep(runSweep) {
  let active = null;
  return () => {
    if (active) return active;
    const task = Promise.resolve().then(runSweep);
    active = task.finally(() => {
      active = null;
    });
    return active;
  };
}
