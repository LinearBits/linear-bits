/**
 * Production Hocuspocus server — persists Yjs binary state to Postgres.
 *
 * Railway: binds to $PORT. Local dev: HOCUSPOCUS_PORT (default 1234).
 */
import { Database } from '@hocuspocus/extension-database';
import { Logger } from '@hocuspocus/extension-logger';
import { OutgoingMessage, Server } from '@hocuspocus/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import pg from 'pg';
import * as Y from 'yjs';
import { verifyCollabToken } from './auth.mjs';
import { loadRelayConfig } from './config.mjs';
import { createPersistenceHealthCheck } from './persistence-health.mjs';
import { createDocumentPersistence, isDocumentTooLarge } from './persistence.mjs';
import {
  applyConnectionAccess,
  assertClientMessage,
  clientAddress,
  connectionDeny,
  connectionReadOnly,
  createAuthRateLimit,
  createAuthzHealthTracker,
  createClientOwnership,
  createConnectionRegistry,
  createDocumentAuthz,
  createDocumentSizeGuard,
  createLogThrottle,
  createMessageRateLimit,
  createNonOverlappingSweep,
  createOriginGuard,
  createPersistenceHealth,
  createPreAuthGuard,
  createPreAuthSlots,
  createUpgradeAdmission,
  denyList,
  documentUpdateOf,
  frameMatchesDocumentBytes,
  holdConnectionForScope,
  isLiveUpdate,
  pruneAwarenessMeta,
  serializeByKey,
  sweepRevocations,
  settledWrittenDeniedRoots,
} from './policy.mjs';
import { completeShutdown, installShutdownSignals } from './shutdown.mjs';
import { createStoreScheduler } from './store-scheduler.mjs';

const PG_CONNECT_TIMEOUT_MS = 2_000;
const PG_QUERY_TIMEOUT_MS = 5_000;
const PG_IDLE_IN_TX_TIMEOUT_MS = 60_000;
const PG_PROBE_TIMEOUT_MS = 2_000;

let config;
try {
  config = loadRelayConfig();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
const {
  port,
  databaseUrl,
  authSecret,
  allowInsecure,
  bindAddress,
  maxDocumentBytes,
  maxPayloadBytes,
  authTimeoutMs,
  preAuthBudgetBytes,
  maxPreAuthSockets,
  maxPreAuthSocketsPerIp,
  trustProxyHeaders,
  messageBytesPerSec,
  messagesPerSec,
  awarenessBytesPerSec,
  authsPerSecPerIp,
  allowedOrigins,
  hostedDeploy,
  authzUrl,
  authzIntervalMs,
  authzConcurrency,
  requireDurableStore,
} = config;

function docTag(documentName) {
  return createHash('sha256').update(String(documentName)).digest('hex').slice(0, 10);
}

function pgPoolOptions(connectionString) {
  const opts = {
    connectionString,
    max: config.pgPoolMax,
    connectionTimeoutMillis: PG_CONNECT_TIMEOUT_MS,
    query_timeout: PG_QUERY_TIMEOUT_MS,
    statement_timeout: PG_QUERY_TIMEOUT_MS,
    idle_in_transaction_session_timeout: PG_IDLE_IN_TX_TIMEOUT_MS,
  };
  if (!/[?&]options=/i.test(connectionString)) {
    opts.options = '-c max_parallel_workers_per_gather=0';
  }
  if (!/sslmode=require|ssl=true/i.test(connectionString)) {
    return opts;
  }
  let host = '';
  try {
    host = new URL(connectionString).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  opts.ssl = isLocal ? { rejectUnauthorized: false } : true;
  return opts;
}

const originGuard = createOriginGuard(allowedOrigins, {
  allowAny: allowInsecure && allowedOrigins.length === 0,
  allowLoopback: !hostedDeploy,
});

if (!databaseUrl) {
  console.warn('[hocuspocus] DATABASE_URL unset — documents will not persist across restarts');
}

const pool = databaseUrl ? new pg.Pool(pgPoolOptions(databaseUrl)) : null;

/** Per-document store queue; its entries belong to createStoreScheduler. */
const pendingStores = new Map();
const failedStores = new Map();
const health = createPersistenceHealth();
const authz = createDocumentAuthz({
  endpoint: authzUrl,
  secret: authSecret,
  origin: allowedOrigins[0] ?? '',
});
const liveConnections = createConnectionRegistry();
const authzHealth = createAuthzHealthTracker(health);
if (requireDurableStore && authSecret && !authz) {
  health.recordAuthzError('live authorization re-check is not configured');
}

// pg emits 'error' on *idle* clients when Postgres restarts, fails over, or the
// network blips. EventEmitter throws on an unhandled 'error', so without this
// the whole collab server exits — dropping every live session — over something
// transient the pool would otherwise reconnect through on the next query.
pool?.on('error', (err) => {
  const detail = err instanceof Error ? err.message : String(err);
  health.recordError(detail);
  console.error(`[hocuspocus] idle Postgres client error: ${detail}`);
});

const persistence = pool
  ? createDocumentPersistence({
      pool,
      connectTimeoutMs: PG_CONNECT_TIMEOUT_MS,
      queryTimeoutMs: PG_QUERY_TIMEOUT_MS,
      maxDocumentBytes,
    })
  : null;

/** Per-document monotonic eviction counter so in-flight stores abort after delete/erasure. */
let nextEvictionEpoch = 0;
const evictionEpochs = new Map();

function bumpEvictionEpoch(documentName) {
  const next = ++nextEvictionEpoch;
  evictionEpochs.set(documentName, next);
  return next;
}

async function runStore(documentName, state) {
  if (!persistence) return;
  const epoch = evictionEpochs.get(documentName) ?? 0;
  try {
    await persistence.store(documentName, state, {
      shouldAbort: () => (evictionEpochs.get(documentName) ?? 0) !== epoch,
    });
  } catch (err) {
    if (!isDocumentTooLarge(err)) health.recordError(err instanceof Error ? err.message : String(err));
    throw err;
  }
}

/**
 * Tell everyone in the room that their edits are not being persisted.
 *
 * A dropped store is otherwise invisible from the browser: the CRDT keeps
 * merging, everyone sees everyone, and the work disappears at reload.
 */
function signalRoom(documentName, payload) {
  try {
    server.hocuspocus?.documents?.get(documentName)?.broadcastStateless(JSON.stringify(payload));
  } catch (err) {
    console.error(`[hocuspocus] failed to signal doc:${docTag(documentName)}:`, err);
  }
}

/** Documents whose last store was refused for size (see scheduleStore). */
const oversizedDocuments = new Set();
const debounceMs = config.storeDebounceMs;
const storeScheduler = createStoreScheduler({
  pendingStores,
  runStore,
  debounceMs: 0,
  // Reserve pool connections for document fetches and /healthz probes.
  storeConcurrency: pool ? Math.max(1, pool.options.max - 3) : 1,
  // Retrying the same state cannot shrink it: the store waits for the room's next edit.
  isPermanentFailure: isDocumentTooLarge,
  onFailure(documentName, error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (isDocumentTooLarge(error)) {
      // A merge with another writer's row outgrew the ceiling: the room hears
      // it, the replica stays healthy (see scheduleStore's oversized path).
      // Getting this far means Postgres answered, so an earlier failure of this
      // document no longer holds /healthz red.
      oversizedDocuments.add(documentName);
      if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
      signalRoom(documentName, { type: 'persistence-error', reason: 'document-too-large', detail });
      console.error(`[hocuspocus] store refused for doc:${docTag(documentName)}: ${detail}`);
      return;
    }
    failedStores.set(documentName, detail);
    health.recordError(detail);
    signalRoom(documentName, { type: 'persistence-error', reason: 'store-failed' });
    console.error(`[hocuspocus] store failed for doc:${docTag(documentName)}:`, error);
  },
  onRecovered(documentName) {
    const recovered = failedStores.delete(documentName);
    // A room told its board was too large hears when a store fits again.
    const shrunk = oversizedDocuments.delete(documentName);
    if (failedStores.size === 0) health.clearError();
    if (recovered || shrunk) signalRoom(documentName, { type: 'persistence-recovered' });
  },
  onDiscard(documentName, state, error) {
    oversizedDocuments.delete(documentName);
    if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
    const detail = error instanceof Error ? error.message : String(error);
    console.error(
      `[hocuspocus] dropping ${state.byteLength} unsaved bytes of doc:${docTag(documentName)}: the document unloaded while its store was refused (${detail})`,
    );
  },
});

function scheduleStore(documentName, state) {
  documentSize.measured(documentName, state.byteLength);
  if (state.byteLength > maxDocumentBytes) {
    const detail = `doc:${docTag(documentName)} is ${state.byteLength} bytes, over the ${maxDocumentBytes}-byte limit (HOCUSPOCUS_MAX_DOCUMENT_BYTES)`;
    console.error(`[hocuspocus] refusing to store ${detail}`);
    // documentSize refuses the update that would get a room here, so this is a
    // backstop. It stays the room's problem, said in the room: failing /healthz
    // over it restarted the replica and dropped every other room as well.
    oversizedDocuments.add(documentName);
    signalRoom(documentName, { type: 'persistence-error', reason: 'document-too-large', detail });
    return;
  }
  storeScheduler.schedule(documentName, state);
}

const checkPersistence = createPersistenceHealthCheck({
  pool,
  health,
  hasPendingStores: () => storeScheduler.activeCount() > 0 || failedStores.size > 0,
  timeoutMs: PG_CONNECT_TIMEOUT_MS + PG_PROBE_TIMEOUT_MS,
});

// Whoever can reach the public hostname drives these, so each logs once per
// interval instead of once per attempt (the Logger below is trimmed for the
// same reason: every line is a stdout write multiplied by Railway log ingestion).
const warnRefused = createLogThrottle(console.warn);
const warnExpired = createLogThrottle(console.warn);
const warnScope = createLogThrottle(console.warn);
const preAuthSlots = createPreAuthSlots({
  maxSockets: maxPreAuthSockets,
  maxPerAddress: maxPreAuthSocketsPerIp,
  addressOf: (request) => clientAddress(request, { trustProxyHeaders }),
});
const upgradeAdmission = createUpgradeAdmission({
  originGuard,
  slots: preAuthSlots,
  onRefused: (err) => warnRefused(`[hocuspocus] refusing websocket upgrade: ${err.message}`),
});
const preAuth = createPreAuthGuard({
  deadlineMs: authTimeoutMs,
  budgetBytes: preAuthBudgetBytes,
  onExpire: ({ reason, bytes, frames, limit }) =>
    warnExpired(
      reason === 'budget'
        ? `[hocuspocus] closing unauthenticated socket: ${frames} frames (${bytes} bytes) sent before authenticating, budget ${limit}`
        : `[hocuspocus] closing unauthenticated socket: not authenticated within ${authTimeoutMs}ms`,
    ),
});
const postAuthTimeoutMs = config.postAuthTimeoutMs;
const postAuthSlots = createPreAuthSlots({
  maxSockets: Math.min(maxPreAuthSockets, 128),
  maxPerAddress: Math.min(maxPreAuthSocketsPerIp, 8),
  addressOf: (request) => clientAddress(request, { trustProxyHeaders }),
});
const postAuth = createPreAuthGuard({
  deadlineMs: postAuthTimeoutMs,
  budgetBytes: Math.min(maxPayloadBytes, 4 * 1024 * 1024),
  onExpire: ({ reason, bytes, frames, limit }) =>
    warnExpired(
      reason === 'budget'
        ? `[hocuspocus] closing stalled post-auth socket: ${frames} frames (${bytes} bytes) queued during load, budget ${limit}`
        : `[hocuspocus] closing stalled post-auth socket: document load did not complete within ${postAuthTimeoutMs}ms`,
    ),
});
const socketDocuments = new WeakMap();
const connectionMessageQueues = new WeakMap();
const MAX_TIMER_DELAY_MS = 2_147_483_647;
const EMPTY_DENY_SET = Object.freeze(new Set());
const requestSockets = new WeakMap();
const pendingDocSockets = new Map();
const loadingDocs = new Map();
const evictedDocs = new Set();
// Bumped when a /revoke re-check of a document starts. A connection whose
// admission was asked before the latest bump is re-checked once it goes live:
// it was not yet in liveConnections for the re-check to reach.
let recheckSequence = 0;
const documentRechecks = new Map();
// Admissions still awaiting the pad API, per document. The document can unload
// (its last other peer leaving) while one is, and dropping its re-check mark
// then would let that socket go live unchecked.
const admittingDocs = new Map();

function trackPendingDocSocket(documentName, ws, request) {
  // A re-auth on the same socket replaces its entry and its close listener.
  untrackPendingDocSocket(documentName, request);
  let set = pendingDocSockets.get(documentName);
  if (!set) {
    set = new Set();
    pendingDocSockets.set(documentName, set);
  }
  const cleanup = () => untrackPendingDocSocket(documentName, request);
  set.add({ ws, request, cleanup });
  ws.once('close', cleanup);
}

function hasActiveOrInFlightDocState(documentName) {
  return (
    Boolean(server?.hocuspocus?.documents?.has(documentName)) ||
    loadingDocs.has(documentName) ||
    admittingDocs.has(documentName) ||
    pendingDocSockets.has(documentName)
  );
}

function cleanupEvictedIfIdle(documentName) {
  if (!hasActiveOrInFlightDocState(documentName)) {
    evictedDocs.delete(documentName);
    documentRechecks.delete(documentName);
    if (!pendingStores.has(documentName)) {
      evictionEpochs.delete(documentName);
    }
  }
}

function closePendingDocSockets(documentName, code, reason, deferMs = 0) {
  const waiting = pendingDocSockets.get(documentName);
  if (!waiting) return;
  pendingDocSockets.delete(documentName);
  for (const entry of waiting) {
    entry.ws.off('close', entry.cleanup);
    postAuth.authenticated(entry.request);
    postAuthSlots.release(entry.request);
    if (entry.ws.readyState !== entry.ws.OPEN) continue;
    if (deferMs > 0) {
      setTimeout(() => {
        if (entry.ws.readyState === entry.ws.OPEN) {
          entry.ws.close(code, reason);
        }
      }, deferMs).unref();
    } else {
      entry.ws.close(code, reason);
    }
  }
}
function untrackPendingDocSocket(documentName, request) {
  const set = pendingDocSockets.get(documentName);
  if (!set) return;
  for (const entry of set) {
    if (entry.request !== request) continue;
    set.delete(entry);
    entry.ws.off('close', entry.cleanup);
  }
  if (set.size === 0) pendingDocSockets.delete(documentName);
}

const documentSize = createDocumentSizeGuard({
  maxDocumentBytes,
  measure: (document) => Y.encodeStateAsUpdate(document).byteLength,
});
const clientOwnership = createClientOwnership();
const authRateLimit = createAuthRateLimit({
  addressBurst: Math.max(64, authsPerSecPerIp * 8),
  addressPerSecond: authsPerSecPerIp,
  addressOf: (request) => clientAddress(request, { trustProxyHeaders }),
});
const messageRateLimit = createMessageRateLimit({
  bytesPerSecond: messageBytesPerSec,
  burstBytes: Math.max(maxPayloadBytes, messageBytesPerSec),
  framesPerSecond: messagesPerSec,
  burstFrames: messagesPerSec * 5,
  awarenessBytesPerSecond: awarenessBytesPerSec,
  awarenessBurstBytes: awarenessBytesPerSec * 8,
});

const serverConfiguration = {
  port,
  address: bindAddress,
  debounce: debounceMs,
  maxDebounce: 10_000,
  unloadImmediately: true,
  // The library's own SIGTERM handler calls process.exit as soon as the HTTP
  // server closes, which skips the store flush below. Shutdown owns the signal.
  stopOnSignals: false,
  extensions: [
    // Track in-flight documents before Database/extension hooks so failed
    // afterLoadDocument still destroys the Y.Doc and clears Awareness timers.
    {
      async onLoadDocument({ documentName, document }) {
        loadingDocs.set(documentName, document);
        if (evictedDocs.has(documentName)) {
          throw Object.assign(new Error('document-deleted'), { evicted: true });
        }
      },
    },
    // Connect/disconnect/destroy only. The defaults also log every Yjs update
    // (onChange), every debounced store and every HTTP request — a synchronous
    // stdout write on the collab hot path, multiplied by Railway log ingestion.
    new Logger({ onChange: false, onStoreDocument: false, onRequest: false, onUpgrade: false }),
    ...(pool
      ? [
          new Database({
            // Finish any store still pending from the document's previous session
            // first, so a quick rejoin loads its last edits instead of racing them;
            // a state that still could not be written loads merged into the row.
            fetch: async ({ documentName }) =>
              persistence.fetch(documentName, {
                unwritten: await storeScheduler.settle(documentName),
              }),
            store: async ({ documentName, state }) => {
              if (evictedDocs.has(documentName)) return;
              scheduleStore(documentName, state);
            },
          }),
        ]
      : []),
  ],
  async onRequest({ request, response }) {
    let handled;
    try {
      handled = await routeRequest(request, response);
    } catch (err) {
      // The library rethrows a hook's error out of its async request listener,
      // where it becomes an unhandled rejection that exits the process: one
      // aborted /revoke body (ECONNRESET mid-read) took every live room down
      // with it, pending stores unflushed.
      console.error('[hocuspocus] HTTP request failed:', err);
      if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain' });
      response.end();
      handled = true;
    }
    // Rejecting with nothing is how a hook says "answered": the default
    // response is skipped.
    if (handled) return Promise.reject();
  },
  // A disallowed Origin never gets a websocket. onConnect below repeats the check
  // for the Auth message, but by then the library has already been queueing the
  // socket's frames.
  onUpgrade: upgradeAdmission,
  async onConnect({ requestHeaders, request, documentName }) {
    // Throws to reject: Hocuspocus merges a hook's return value into the
    // connection context and admits the socket regardless, so returning false
    // here made the allowlist a no-op that accepted every origin.
    originGuard.assertAllowed(requestHeaders.origin);
    if (request && documentName) {
      const bound = socketDocuments.get(request);
      if (bound && bound.name !== documentName) {
        throw new Error('socket cannot multiplex multiple documents');
      }
      if (!bound) {
        socketDocuments.set(request, { name: documentName, bytes: Buffer.from(documentName, 'utf8') });
      }
    }
  },
  async onAuthenticate({ token, documentName, request, connectionConfig }) {
    if (request && documentName) {
      const bound = socketDocuments.get(request);
      if (bound && bound.name !== documentName) {
        throw new Error('socket cannot multiplex multiple documents');
      }
      if (!bound) {
        socketDocuments.set(request, { name: documentName, bytes: Buffer.from(documentName, 'utf8') });
      }
    }
    authRateLimit.charge(request);
    // When HOCUSPOCUS_AUTH_SECRET is set, require a document-scoped token minted
    // by POST /api/collab/token. Only HOCUSPOCUS_ALLOW_INSECURE reaches the
    // anonymous branch, and the boot guard above keeps that out of production.
    let user = { id: 'anonymous' };
    let recheckSeen = null;
    if (authSecret) {
      const claims = verifyCollabToken(authSecret, token, documentName);
      // `ro`: a spectator, or a non-host on a locked board, was minted a
      // read-only capability. It holds whatever the client does until the pad
      // API says otherwise about the room as it is now. Comment access is not
      // read-only here — commenting guests write their own cards into this
      // same document.
      // `deny`: root types of the document this user may not write (the canvas
      // graph, for a guest the host has not let move panels); see
      // updateWritesRoots. The re-check's answer replaces it, as with `ro`.
      user = {
        id: claims.sub,
        gth: claims.gth || '',
        ro: claims.ro === true,
        deny: denyList(claims.deny),
        exp: typeof claims.exp === 'number' ? claims.exp : null,
      };
      let readOnly = user.ro;
      if (authz) {
        recheckSeen = recheckSequence;
        admittingDocs.set(documentName, (admittingDocs.get(documentName) ?? 0) + 1);
        // A kicked guest or a locked canvas still holds a validly signed token until
        // it expires; without this the sweep's close was undone by a reconnect.
        // The same answer says whether the room is view-only for this user now
        // (a lock or an unlock since the token was minted); an unanswered check
        // keeps the token's `ro`.
        let admission;
        try {
          admission = await authz.admission(documentName, user.id, user.gth);
        } finally {
          const left = admittingDocs.get(documentName) - 1;
          if (left > 0) admittingDocs.set(documentName, left);
          else admittingDocs.delete(documentName);
        }
        if (evictedDocs.has(documentName)) {
          cleanupEvictedIfIdle(documentName);
          throw new Error('document-deleted');
        }
        if (!admission.allowed) {
          cleanupEvictedIfIdle(documentName);
          throw new Error('authorization revoked');
        }
        readOnly = admission.readOnly ?? user.ro;
        if (admission.deny) user.deny = admission.deny;
      }
      // Hocuspocus builds the Connection from this: sync step 2 and updates from
      // it are answered with a failed sync status and never applied.
      if (readOnly) connectionConfig.readOnly = true;
    }
    if (evictedDocs.has(documentName)) {
      cleanupEvictedIfIdle(documentName);
      throw new Error('document-deleted');
    }
    // The token checks out, so the socket moves onto the bounded post-auth
    // document-load guard (and dedicated post-auth slot cap) until `connected`.
    const postAuthRefusal = postAuthSlots.acquire(request);
    if (postAuthRefusal) {
      cleanupEvictedIfIdle(documentName);
      throw new Error(postAuthRefusal.reason);
    }
    preAuth.authenticated(request);
    preAuthSlots.release(request);
    if (request && documentName) {
      const ws = requestSockets.get(request);
      if (ws && ws.readyState === ws.OPEN) {
        postAuth.watch(ws, request);
        trackPendingDocSocket(documentName, ws, request);
      }
    }
    return recheckSeen === null ? { user } : { user, recheckSeen };
  },
  async beforeHandleMessage({ update, connection, document, context }) {
    return serializeByKey(connectionMessageQueues, connection, async () => {
      assertClientMessage(update);
      messageRateLimit.charge(connection.request, update);
      // Hocuspocus drains queued messages before `connected` finishes, so if a
      // /revoke occurred between onAuthenticate and now, re-check before
      // applying any queued update.
      if (
        authz &&
        context?.user?.id &&
        typeof context?.recheckSeen === 'number' &&
        (documentRechecks.get(document.name) ?? -1) >= context.recheckSeen
      ) {
        const verdict = await authz.admission(document.name, context.user.id, context.user.gth || '');
        if (!verdict.indeterminate) {
          context.recheckSeen = recheckSequence;
          if (!verdict.allowed) {
            connection.readOnly = true;
            connection.close({ code: 4403, reason: 'authorization-revoked' });
            throw new Error('authorization revoked');
          }
          const denyNow = connectionDeny(verdict);
          if (denyNow && context.user) context.user.deny = denyNow;
          applyConnectionAccess(connection, connectionReadOnly(verdict), requestResync, denyNow ?? context.user?.deny);
        }
      }
      const rawDeny = context?.user?.deny;
      const deny = rawDeny?.length ? new Set(rawDeny) : EMPTY_DENY_SET;
      if (authSecret) {
        clientOwnership.recordAwareness(document, update, {
          owner: context?.user?.id,
          deny,
          readOnly: connection.readOnly,
        });
      }
      // An update that writes a root type this user may not write, or inserts
      // under a client id it does not own (createClientOwnership), turns the
      // connection read-only, so the library refuses it (and anything after it)
      // without closing the socket; the next re-check decides again. Closing
      // instead looped an honest client whose edit raced a permission change:
      // every reconnect re-sent the refused edit. Without an auth secret nobody
      // is restricted, so there is nothing to own.
      const docUpdate = authSecret && !connection.readOnly ? documentUpdateOf(update) : null;
      if (docUpdate) {
        let preDecoded = null;
        let decodeFailed = false;
        if (deny.size || (isLiveUpdate(update) && context?.user?.id)) {
          try {
            preDecoded = Y.decodeUpdate(docUpdate);
          } catch {
            decodeFailed = true;
          }
        }
        let violated = deny.size
          ? decodeFailed
            ? new Set(['*'])
            : await settledWrittenDeniedRoots(document, docUpdate, deny, preDecoded)
          : EMPTY_DENY_SET;
        // Checked and claimed with no await in between, and before the library
        // applies the update, so two writers can never both claim one id.
        if (!violated.size && !connection.readOnly) {
          violated = decodeFailed
            ? deny.size
              ? new Set(['*'])
              : EMPTY_DENY_SET
            : clientOwnership.admit(document, docUpdate, {
                owner: context?.user?.id,
                deny,
                claim: isLiveUpdate(update),
                decoded: preDecoded,
              });
        }
        if (violated.size) {
          holdConnectionForScope(connection, violated);
          warnScope('[hocuspocus] holding a connection read-only: it wrote outside its access');
        }
      }
      // A read-only connection's updates are refused by the library, not applied.
      if (!connection.readOnly) documentSize.admit(document, update);
    });
  },
  async afterUnloadDocument({ documentName }) {
    persistence?.forget(documentName);
    storeScheduler.documentUnloaded(documentName);
    if (!pendingStores.has(documentName) && failedStores.delete(documentName) && failedStores.size === 0) {
      health.clearError();
    }
    documentSize.forget(documentName);
    oversizedDocuments.delete(documentName);
    clientOwnership.unloaded(documentName);
    cleanupEvictedIfIdle(documentName);
  },
  async connected({ connection, documentName, context }) {
    untrackPendingDocSocket(documentName, connection.request);
    postAuth.authenticated(connection.request);
    postAuthSlots.release(connection.request);
    if (evictedDocs.has(documentName)) {
      connection.close({ code: 4404, reason: 'document-deleted' });
      const ws = connection.webSocket;
      if (ws?.readyState === ws?.OPEN) {
        preAuth.watch(ws, connection.request);
        ws.close(4404, 'document-deleted');
      }
      cleanupEvictedIfIdle(documentName);
      return;
    }
    // A document the relay closes (a refused frame, a revocation) leaves the
    // socket open, and the library queues whatever arrives for it next until a
    // new Auth: back on the pre-auth clock it goes.
    connection.onClose(() => {
      postAuth.authenticated(connection.request);
      postAuthSlots.release(connection.request);
      const ws = connection.webSocket;
      if (ws.readyState === ws.OPEN) preAuth.watch(ws, connection.request);
    });
    const exp = typeof context?.user?.exp === 'number' ? context.user.exp : null;
    if (authSecret && exp !== null) {
      let expiryTimer = null;
      let closed = false;
      const scheduleExpiry = () => {
        if (closed) return;
        const remainingMs = exp * 1000 - Date.now();
        if (remainingMs <= 0) {
          console.warn('[hocuspocus] closing collaboration connection: token expired');
          connection.close({ code: 4401, reason: 'token-expired' });
          return;
        }
        const delayMs = Math.min(remainingMs, MAX_TIMER_DELAY_MS);
        expiryTimer = setTimeout(scheduleExpiry, delayMs);
        expiryTimer.unref();
      };
      scheduleExpiry();
      connection.onClose(() => {
        closed = true;
        if (expiryTimer) clearTimeout(expiryTimer);
      });
    }
    const sub = context?.user?.id;
    if (!authz || !sub) return;
    const gth = context?.user?.gth || '';
    const ro = context?.user?.ro === true;
    const entry = { connection, documentName, sub, gth, ro, exp };
    const untrack = liveConnections.track(entry);
    connection.onClose(() => {
      untrack();
      // The retry streak is per document, user and guest token; without this, a
      // connection that closed mid-outage left its entry behind for the life of the process.
      if (!liveConnections.has(documentName, sub, gth)) authz.forget(documentName, sub, gth);
    });
    // A /revoke re-check that ran between this socket's admission and now did
    // not see it; ask again before finishing connected so a revoked peer is cut off.
    const seen = context?.recheckSeen;
    if (typeof seen === 'number' && (documentRechecks.get(documentName) ?? -1) >= seen) {
      await recheckEntry(entry);
      if (!admittingDocs.has(documentName) && !pendingDocSockets.has(documentName)) {
        documentRechecks.delete(documentName);
      }
    }
  },
};

// maxPayload is a `ws` option, which the library takes as its second argument.
const server = new Server(serverConfiguration, { maxPayload: maxPayloadBytes });
const originalLoadDocument = server.hocuspocus.loadDocument.bind(server.hocuspocus);
server.hocuspocus.loadDocument = async (documentName, ...rest) => {
  try {
    const document = await originalLoadDocument(documentName, ...rest);
    loadingDocs.delete(documentName);
    if (evictedDocs.has(documentName)) {
      server.hocuspocus.documents.delete(documentName);
      storeScheduler.evict(documentName);
      persistence?.forget(documentName);
      if (document && !document.isDestroyed) {
        try {
          document.destroy();
        } catch {
          /* already destroyed */
        }
      }
      throw Object.assign(new Error('document-deleted'), { evicted: true });
    }
    return document;
  } catch (err) {
    const wasEvicted = Boolean(err?.evicted) || evictedDocs.has(documentName);
    const orphan = loadingDocs.get(documentName);
    loadingDocs.delete(documentName);
    server.hocuspocus.documents.delete(documentName);
    if (orphan && !orphan.isDestroyed) {
      try {
        orphan.destroy();
      } catch {
        /* already destroyed */
      }
    }
    if (wasEvicted) {
      closePendingDocSockets(documentName, 4404, 'document-deleted', 0);
    } else {
      closePendingDocSockets(documentName, 4500, 'document-load-failed', 20);
    }
    await serverConfiguration.afterUnloadDocument({ documentName });
    throw err;
  }
};
// Every socket is on the pre-auth clock from the moment it is upgraded;
// onAuthenticate takes it off.
server.webSocketServer.on('connection', (ws, request) => {
  requestSockets.set(request, ws);
  preAuth.watch(ws, request);
  // Off the clock, the library still queues every frame for a document that
  // has not authenticated on this socket, with no bound, and a socket bound to
  // one document can never authenticate another: one authenticated peer
  // streaming frames under a second name grew the relay until it was killed.
  ws.on('message', (data) => {
    const bound = socketDocuments.get(request);
    if (bound !== undefined && !frameMatchesDocumentBytes(data, bound.bytes)) ws.terminate();
  });
});

/**
 * Cut off connections the pad API no longer authorizes.
 *
 * The collab token is a bearer capability with a 30-minute TTL that is only
 * checked at connect time, so without this a guest keeps writing after the host
 * locks the canvas or ends the interview — the revocation never reaches them.
 * An allowed verdict also carries the connection's current read-only state.
 */
let lastAuthzWarning = null;

/** Sends a sync step 1, which the client answers with every update the document lacks. */
function requestResync(connection) {
  const { document } = connection;
  connection.send(
    new OutgoingMessage(document.name)
      .createSyncMessage()
      .writeFirstSyncStepFor(document)
      .toUint8Array(),
  );
}

/** Applies one authorization verdict to a live connection. */
function applyVerdict(entry, verdict) {
  if (!verdict.allowed) {
    console.warn('[hocuspocus] closing collaboration connection: authorization revoked');
    entry.connection.close({ code: 4403, reason: 'authorization-revoked' });
    return;
  }
  // The answer's deny list first: lifting a read-only hold resyncs, and the
  // client's reply is judged against what the user may write now.
  const deny = connectionDeny(verdict);
  if (deny && entry.connection.context?.user) entry.connection.context.user.deny = deny;
  const activeDeny = deny ?? entry.connection.context?.user?.deny;
  // Hocuspocus reads connection.readOnly on every message, so a lock (or an
  // unlock) reaches a live connection here; an indeterminate verdict leaves
  // it as it is.
  applyConnectionAccess(entry.connection, connectionReadOnly(verdict), requestResync, activeDeny);
}

async function revokeStaleConnections() {
  let checked = 0;
  let unknown = 0;
  let unknownReason = null;
  const revoked = await sweepRevocations(
    liveConnections,
    authz,
    (entry, verdict) => {
      checked += 1;
      // Counted before the close: the retry-exhausted denial is still an unknown,
      // and skipping it reset the health streak on exactly the sweep it should trip.
      if (verdict.indeterminate) {
        unknown += 1;
        unknownReason ??= verdict.reason;
      }
      applyVerdict(entry, verdict);
    },
    { concurrency: authzConcurrency },
  );

  if (unknownReason && unknownReason !== lastAuthzWarning) {
    lastAuthzWarning = unknownReason;
    console.warn(`[hocuspocus] authorization re-check indeterminate: ${unknownReason}`);
  }
  if (unknown === 0 && checked > 0) lastAuthzWarning = null;

  // /healthz turns red only after consecutive indeterminate sweeps (see
  // createAuthzHealthTracker), not on the first blip of the pad API.
  authzHealth.record({ checked, unknown });
  for (const doc of server.hocuspocus?.documents?.values?.() ?? []) {
    pruneAwarenessMeta(doc);
  }
  return revoked;
}

/** Only an authoritative admission answer acts on a live connection. */
function applyAdmission(entry, admission) {
  if (admission.indeterminate) return;
  if (!admission.allowed || admission.readOnly !== undefined) applyVerdict(entry, admission);
}

/**
 * Re-check one document's live connections now: the pad API calls this when a
 * session ends, a guest is kicked or removed, a board is locked or closed, so
 * the change does not wait for the next sweep. Only an authoritative answer
 * acts (`admission`); an unanswered one leaves the connection to the sweep and
 * its retry rule.
 */
async function recheckDocument(documentName) {
  const seq = recheckSequence++;
  if (admittingDocs.has(documentName) || pendingDocSockets.has(documentName)) {
    documentRechecks.set(documentName, seq);
  }
  await sweepRevocations(liveConnections, { check: authz.admission }, applyAdmission, {
    concurrency: authzConcurrency,
    documentName,
  });
  if (!admittingDocs.has(documentName) && !pendingDocSockets.has(documentName)) {
    documentRechecks.delete(documentName);
  }
}

/** One connection's re-check, for a socket that went live after a document re-check began. */
async function recheckEntry(entry) {
  try {
    applyAdmission(entry, await authz.admission(entry.documentName, entry.sub, entry.gth));
  } catch (err) {
    console.error('[hocuspocus] authorization re-check failed:', err);
  }
}

/** The relay's own HTTP routes; true once the request has been answered. */
async function routeRequest(request, response) {
  const path = request.url?.split('?')[0] ?? '';
  if (path === '/healthz') {
    // Railway routes to any instance that answers 200 here, so a broken
    // persistence layer must take this replica out of rotation.
    const health = await checkPersistence();
    response.writeHead(health.ok ? 200 : 503, { 'Content-Type': 'text/plain' });
    response.end(health.ok ? 'ok' : `unhealthy: ${health.detail}`);
    return true;
  }
  if (path === '/') {
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('ok');
    return true;
  }
  if (path === '/revoke' && request.method === 'POST') {
    await handleRevoke(request, response);
    return true;
  }
  return false;
}

const REVOKE_BODY_LIMIT = 4 * 1024;
const REVOKE_BODY_TIMEOUT_MS = 5_000;
/** How long a refused body may keep arriving before its connection is cut. */
const REFUSED_BODY_DRAIN_MS = 1_000;

function sameSecret(presented) {
  const digest = (value) => createHash('sha256').update(String(value)).digest();
  return timingSafeEqual(digest(presented), digest(authSecret));
}

/** Resolves with the request body, or with null once it runs past `limit` bytes. */
function readBody(request, limit, timeoutMs = REVOKE_BODY_TIMEOUT_MS) {
  if (Number(request.headers['content-length']) > limit) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      request.off('data', onData).off('end', onEnd).off('error', onError);
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      request.destroy();
      reject(Object.assign(new Error('request body timeout'), { code: 'ETIMEDOUT' }));
    }, timeoutMs);
    timer.unref?.();
    const onData = (chunk) => {
      bytes += chunk.length;
      if (bytes > limit) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks).toString('utf8'));
    };
    const onError = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    request.on('data', onData).on('end', onEnd).on('error', onError);
  });
}

/**
 * Answers 413 and closes the connection. Closing while the caller is still
 * sending resets it, and a reset can discard the 413 before the caller reads
 * it, so the rest of the body is read and dropped first, for a bounded time.
 */
function refuseBody(request, response) {
  const text = 'too large';
  response.writeHead(413, {
    'Content-Type': 'text/plain',
    'Content-Length': Buffer.byteLength(text),
    Connection: 'close',
  });
  response.write(text);
  if (request.readableEnded) {
    response.end();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(cutOff);
    if (!response.writableEnded) response.end();
  };
  const cutOff = setTimeout(() => {
    request.destroy();
    finish();
  }, REFUSED_BODY_DRAIN_MS);
  cutOff.unref();
  request.once('close', finish);
  request.once('end', finish);
  request.once('error', finish);
  request.resume();
}

/**
 * Evicts a deleted/erased document: cancels any pending debounced store, drops
 * cached persistence state, and disconnects every open socket so a flush cannot
 * resurrect the deleted row in Postgres.
 */
function evictDocument(documentName) {
  bumpEvictionEpoch(documentName);
  evictedDocs.add(documentName);
  documentRechecks.set(documentName, ++recheckSequence);
  storeScheduler.evict(documentName);
  oversizedDocuments.delete(documentName);
  if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
  persistence?.forget(documentName);
  closePendingDocSockets(documentName, 4404, 'document-deleted', 0);
  const loaded = server.hocuspocus.documents.get(documentName);
  if (loaded) {
    for (const { connection } of loaded.connections.values()) {
      connection.close({ code: 4404, reason: 'document-deleted' });
    }
  }
  for (const entry of liveConnections.entries(documentName)) {
    entry.connection.close({ code: 4404, reason: 'document-deleted' });
  }
  cleanupEvictedIfIdle(documentName);
}

/** POST /revoke from the pad API, authenticated with the shared secret. */
async function handleRevoke(request, response) {
  const reply = (status, text) => {
    response.writeHead(status, { 'Content-Type': 'text/plain' });
    response.end(text);
  };
  if (!authSecret) return reply(404, 'not found');
  if (!sameSecret(request.headers['x-collab-secret'] ?? '')) return reply(401, 'unauthorized');
  const body = await readBody(request, REVOKE_BODY_LIMIT);
  if (body === null) return refuseBody(request, response);
  let documentName;
  let evict = false;
  try {
    const parsed = JSON.parse(body);
    documentName = parsed?.document;
    evict = parsed?.evict === true;
  } catch {
    documentName = undefined;
  }
  if (typeof documentName !== 'string' || !documentName) return reply(400, 'document required');
  if (evict) {
    reply(202, 'accepted');
    evictDocument(documentName);
    return;
  }
  if (!authz) return reply(404, 'not found');
  reply(202, 'accepted');
  void recheckDocument(documentName).catch((err) => {
    console.error('[hocuspocus] document re-check failed:', err);
  });
}

const runRevocationSweep = createNonOverlappingSweep(revokeStaleConnections);

const revocationTimer = authz
  ? setInterval(() => {
      void runRevocationSweep().catch((err) => {
        console.error('[hocuspocus] revocation sweep failed:', err);
      });
    }, authzIntervalMs)
  : null;
revocationTimer?.unref();

let shuttingDown = false;

async function shutdown(signal) {
  // SIGINT after SIGTERM (an operator's Ctrl-C during a slow drain) started a
  // second shutdown: a second server destroy, and a second pool.end() that
  // throws and turned a clean flush into exit code 1.
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[hocuspocus] ${signal} — stopping server and flushing pending stores`);
  if (revocationTimer) clearInterval(revocationTimer);
  const exitCode = await completeShutdown({
    flushPending: () => storeScheduler.flush(),
    destroyServer: () => server.destroy(),
    closeConnections: () => server.httpServer?.closeAllConnections?.(),
    closePool: pool ? () => pool.end() : null,
    onError: console.error,
  });
  process.exit(exitCode);
}

installShutdownSignals(shutdown);

await server.listen();
console.log(`[hocuspocus] listening on ${bindAddress}:${port}`);
console.log(
  `[hocuspocus] websocket frames capped at ${maxPayloadBytes} bytes; sockets that have not authenticated within ${authTimeoutMs}ms are closed`,
);
console.log(
  `[hocuspocus] before authenticating: ${preAuthBudgetBytes} bytes per socket, ${maxPreAuthSockets} sockets (${maxPreAuthSocketsPerIp} per address); after: ${messageBytesPerSec} bytes/s, ${messagesPerSec} frames/s, ${awarenessBytesPerSec} awareness bytes/s per socket; ${authsPerSecPerIp} authentications/s per address`,
);
if (authSecret) console.log('[hocuspocus] document token auth enabled (fail-closed)');
else console.warn('[hocuspocus] INSECURE MODE — HOCUSPOCUS_ALLOW_INSECURE=true, no token auth');
if (authz) {
  console.log(
    `[hocuspocus] live authorization re-check every ${authzIntervalMs}ms (concurrency ${authzConcurrency})`,
  );
} else if (authSecret) {
  console.warn(
    '[hocuspocus] HOCUSPOCUS_AUTHZ_URL unset — collab tokens cannot be revoked, so locking a canvas or ending an interview will not disconnect an already-connected guest until their token expires.',
  );
}
// No cross-replica sync extension is configured (no Redis/Postgres pub-sub), so
// each replica keeps its own in-memory copy of a document and peers that land on
// different replicas never see each other's edits — the room silently splits in
// two. Keep one replica (see linear-private/linear-bits/.railway/railway.ts) until a sync extension is added.
console.warn(
  '[hocuspocus] SINGLE INSTANCE ONLY — no cross-replica sync extension is configured; scaling past 1 replica splits every open document.',
);
