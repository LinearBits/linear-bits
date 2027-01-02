/**
 * Production Hocuspocus server — persists Yjs binary state to Postgres.
 *
 * Railway: binds to $PORT. Local dev: HOCUSPOCUS_PORT (default 1234).
 */
import { Database } from '@hocuspocus/extension-database';
import { Logger } from '@hocuspocus/extension-logger';
import { Server } from '@hocuspocus/server';
import pg from 'pg';
import * as Y from 'yjs';
import { loadRelayConfig } from './config.mjs';
import { createRelayLogger } from './logger.mjs';
import { createPersistenceHealthCheck } from './persistence-health.mjs';
import { createDocumentPersistence, isDocumentTooLarge } from './persistence.mjs';
import {
  clientAddress,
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
  frameMatchesDocumentBytes,
} from './policy.mjs';
import { createDocumentLifecycle, createRevocationController } from './server-authz.mjs';
import { createRelayHooks, wrapLoadDocument } from './server-hooks.mjs';
import {
  PG_CONNECT_TIMEOUT_MS,
  PG_PROBE_TIMEOUT_MS,
  PG_QUERY_TIMEOUT_MS,
  createRelayHttpRouter,
  docTag,
  pgPoolOptions,
} from './server-http.mjs';
import { completeShutdown, installShutdownSignals } from './shutdown.mjs';
import { createStoreScheduler } from './store-scheduler.mjs';
import { RedisSyncExtension } from './redis-sync.mjs';

let log = createRelayLogger({ service: 'hocuspocus' });

let config;
try {
  config = loadRelayConfig();
} catch (err) {
  log.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
log = createRelayLogger({ service: 'hocuspocus', format: config.logFormat });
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
  redisUrl,
} = config;

const originGuard = createOriginGuard(allowedOrigins, {
  allowAny: allowInsecure && allowedOrigins.length === 0,
  allowLoopback: !hostedDeploy,
});

if (!databaseUrl) {
  log.warn('DATABASE_URL unset — documents will not persist across restarts');
}

const pool = databaseUrl ? new pg.Pool(pgPoolOptions(databaseUrl, { max: config.pgPoolMax })) : null;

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
// network blips. EventEmitter throws on an unhandled 'error', so handle it here.
pool?.on('error', (err) => {
  const detail = err instanceof Error ? err.message : String(err);
  health.recordError(detail);
  log.error('idle Postgres client error', err);
});

const persistence = pool
  ? createDocumentPersistence({
      pool,
      connectTimeoutMs: PG_CONNECT_TIMEOUT_MS,
      queryTimeoutMs: PG_QUERY_TIMEOUT_MS,
      maxDocumentBytes,
    })
  : null;

const evictionEpochs = new Map();
const evictedDocs = new Set();
const loadingDocs = new Map();
const admittingDocs = new Map();
const pendingDocSockets = new Map();
const documentRechecks = new Map();
const socketDocuments = new WeakMap();
const connectionMessageQueues = new WeakMap();
const requestSockets = new WeakMap();
let recheckSequence = 0;
let server;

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

function signalRoom(documentName, payload) {
  try {
    server.hocuspocus?.documents?.get(documentName)?.broadcastStateless(JSON.stringify(payload));
  } catch (err) {
    log.error('failed to signal document room', err, { doc: docTag(documentName) });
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
      oversizedDocuments.add(documentName);
      if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
      signalRoom(documentName, { type: 'persistence-error', reason: 'document-too-large', detail });
      log.error('store refused: document too large', { doc: docTag(documentName), detail });
      return;
    }
    failedStores.set(documentName, detail);
    health.recordError(detail);
    signalRoom(documentName, { type: 'persistence-error', reason: 'store-failed' });
    log.error('store failed', error, { doc: docTag(documentName) });
  },
  onRecovered(documentName) {
    const recovered = failedStores.delete(documentName);
    const shrunk = oversizedDocuments.delete(documentName);
    if (failedStores.size === 0) health.clearError();
    if (recovered || shrunk) signalRoom(documentName, { type: 'persistence-recovered' });
  },
  onDiscard(documentName, state, error) {
    oversizedDocuments.delete(documentName);
    if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
    const detail = error instanceof Error ? error.message : String(error);
    log.error('dropping unsaved bytes after unload', {
      doc: docTag(documentName),
      bytes: state.byteLength,
      detail,
    });
  },
});

const documentSize = createDocumentSizeGuard({
  maxDocumentBytes,
  measure: (document) => Y.encodeStateAsUpdate(document).byteLength,
});

function scheduleStore(documentName, state) {
  documentSize.measured(documentName, state.byteLength);
  if (state.byteLength > maxDocumentBytes) {
    const detail = `doc:${docTag(documentName)} is ${state.byteLength} bytes, over the ${maxDocumentBytes}-byte limit (HOCUSPOCUS_MAX_DOCUMENT_BYTES)`;
    log.error('refusing to store oversized document', { doc: docTag(documentName), detail });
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

const warnRefused = createLogThrottle((message) => log.warn(message));
const warnExpired = createLogThrottle((message) => log.warn(message));
const warnScope = createLogThrottle((message) => log.warn(message));
const preAuthSlots = createPreAuthSlots({
  maxSockets: maxPreAuthSockets,
  maxPerAddress: maxPreAuthSocketsPerIp,
  addressOf: (request) => clientAddress(request, { trustProxyHeaders }),
});
const upgradeAdmission = createUpgradeAdmission({
  originGuard,
  slots: preAuthSlots,
  onRefused: (err) => warnRefused(`refusing websocket upgrade: ${err.message}`),
});
const preAuth = createPreAuthGuard({
  deadlineMs: authTimeoutMs,
  budgetBytes: preAuthBudgetBytes,
  onExpire: ({ reason, bytes, frames, limit }) =>
    warnExpired(
      reason === 'budget'
        ? `closing unauthenticated socket: ${frames} frames (${bytes} bytes) sent before authenticating, budget ${limit}`
        : `closing unauthenticated socket: not authenticated within ${authTimeoutMs}ms`,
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
        ? `closing stalled post-auth socket: ${frames} frames (${bytes} bytes) queued during load, budget ${limit}`
        : `closing stalled post-auth socket: document load did not complete within ${postAuthTimeoutMs}ms`,
    ),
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

const lifecycle = createDocumentLifecycle({
  getServer: () => server,
  loadingDocs,
  admittingDocs,
  pendingDocSockets,
  pendingStores,
  evictedDocs,
  documentRechecks,
  evictionEpochs,
  postAuth,
  postAuthSlots,
});
const revocation = createRevocationController({
  liveConnections,
  authz,
  authzHealth,
  authzConcurrency,
  getDocuments: () => server?.hocuspocus?.documents?.values?.() ?? [],
  documentRechecks,
  admittingDocs,
  pendingDocSockets,
  bumpRecheckSeq: () => recheckSequence++,
  log,
});
const hooks = createRelayHooks({
  authSecret,
  authz,
  originGuard,
  authRateLimit,
  messageRateLimit,
  clientOwnership,
  documentSize,
  preAuth,
  preAuthSlots,
  postAuth,
  postAuthSlots,
  socketDocuments,
  requestSockets,
  connectionMessageQueues,
  admittingDocs,
  pendingDocSockets,
  evictedDocs,
  documentRechecks,
  liveConnections,
  lifecycle,
  revocation,
  getRecheckSequence: () => recheckSequence,
  warnScope,
  log,
});

function evictDocument(documentName) {
  lifecycle.bumpEvictionEpoch(documentName);
  evictedDocs.add(documentName);
  documentRechecks.set(documentName, ++recheckSequence);
  storeScheduler.evict(documentName);
  oversizedDocuments.delete(documentName);
  if (failedStores.delete(documentName) && failedStores.size === 0) health.clearError();
  persistence?.forget(documentName);
  lifecycle.closePendingDocSockets(documentName, 4404, 'document-deleted', 0);
  const loaded = server?.hocuspocus?.documents?.get(documentName);
  if (loaded) {
    for (const { connection } of loaded.connections.values()) {
      connection.close({ code: 4404, reason: 'document-deleted' });
    }
  }
  for (const entry of liveConnections.entries(documentName)) {
    entry.connection.close({ code: 4404, reason: 'document-deleted' });
  }
  lifecycle.cleanupEvictedIfIdle(documentName);
}

const redisSync = redisUrl
  ? new RedisSyncExtension({
      redisUrl,
      documentSize,
      onEvict: (documentName) => evictDocument(documentName, { remote: true }),
      onRecheck: (documentName) => revocation.recheckDocument(documentName, { remote: true }),
      log,
    })
  : null;

const routeRequest = createRelayHttpRouter({
  checkPersistence,
  authSecret,
  authz,
  onEvict: (documentName) => {
    evictDocument(documentName);
    void redisSync?.publishControl('evict', documentName);
  },
  onRecheck: (documentName) => {
    const res = revocation.recheckDocument(documentName);
    void redisSync?.publishControl('recheck', documentName);
    return res;
  },
  log,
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
    {
      async onLoadDocument({ documentName, document }) {
        loadingDocs.set(documentName, document);
        if (evictedDocs.has(documentName)) {
          throw Object.assign(new Error('document-deleted'), { evicted: true });
        }
      },
    },
    new Logger({ onChange: false, onStoreDocument: false, onRequest: false, onUpgrade: false }),
    ...(redisSync ? [redisSync] : []),
    ...(pool
      ? [
          new Database({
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
      log.error('HTTP request failed', err);
      if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain' });
      response.end();
      handled = true;
    }
    if (handled) return Promise.reject();
  },
  onUpgrade: upgradeAdmission,
  onConnect: hooks.onConnect,
  onAuthenticate: hooks.onAuthenticate,
  beforeHandleMessage: hooks.beforeHandleMessage,
  async afterUnloadDocument({ documentName }) {
    persistence?.forget(documentName);
    storeScheduler.documentUnloaded(documentName);
    if (!pendingStores.has(documentName) && failedStores.delete(documentName) && failedStores.size === 0) {
      health.clearError();
    }
    documentSize.forget(documentName);
    oversizedDocuments.delete(documentName);
    clientOwnership.unloaded(documentName);
    lifecycle.cleanupEvictedIfIdle(documentName);
  },
  connected: hooks.connected,
};

// maxPayload is a `ws` option, which the library takes as its second argument.
server = new Server(serverConfiguration, { maxPayload: maxPayloadBytes });
wrapLoadDocument({
  server,
  loadingDocs,
  evictedDocs,
  storeScheduler,
  persistence,
  closePendingDocSockets: lifecycle.closePendingDocSockets,
  onAfterUnload: serverConfiguration.afterUnloadDocument,
});
server.webSocketServer.on('connection', (ws, request) => {
  requestSockets.set(request, ws);
  preAuth.watch(ws, request);
  ws.on('message', (data) => {
    const bound = socketDocuments.get(request);
    if (bound !== undefined && !frameMatchesDocumentBytes(data, bound.bytes)) ws.terminate();
  });
});

const runRevocationSweep = createNonOverlappingSweep(revocation.revokeStaleConnections);
const revocationTimer = authz
  ? setInterval(() => {
      void runRevocationSweep().catch((err) => {
        log.error('revocation sweep failed', err);
      });
    }, authzIntervalMs)
  : null;
revocationTimer?.unref();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info(`${signal} — stopping server and flushing pending stores`, { signal });
  if (revocationTimer) clearInterval(revocationTimer);
  const exitCode = await completeShutdown({
    flushPending: () => storeScheduler.flush({ onError: log.errorCallback }),
    destroyServer: () => server.destroy(),
    closeConnections: () => server.httpServer?.closeAllConnections?.(),
    closePool: pool ? () => pool.end() : null,
    onError: log.errorCallback,
  });
  process.exit(exitCode);
}

installShutdownSignals(shutdown);

await server.listen();
log.info(`listening on ${bindAddress}:${port}`, { bind: bindAddress, port });
log.info('relay limits configured', {
  max_payload_bytes: maxPayloadBytes,
  auth_timeout_ms: authTimeoutMs,
  pre_auth_budget_bytes: preAuthBudgetBytes,
  max_pre_auth_sockets: maxPreAuthSockets,
  max_pre_auth_sockets_per_ip: maxPreAuthSocketsPerIp,
  message_bytes_per_sec: messageBytesPerSec,
  messages_per_sec: messagesPerSec,
  awareness_bytes_per_sec: awarenessBytesPerSec,
  auths_per_sec_per_ip: authsPerSecPerIp,
});
if (authSecret) log.info('document token auth enabled (fail-closed)');
else log.warn('INSECURE MODE — HOCUSPOCUS_ALLOW_INSECURE=true, no token auth');
if (authz) {
  log.info('live authorization re-check enabled', {
    interval_ms: authzIntervalMs,
    concurrency: authzConcurrency,
  });
} else if (authSecret) {
  log.warn(
    'HOCUSPOCUS_AUTHZ_URL unset — collab tokens cannot be revoked until expiry',
  );
}
// No cross-replica sync extension is configured; keep 1 replica until added.
log.warn(
  'SINGLE INSTANCE ONLY — no cross-replica sync extension is configured; scaling past 1 replica splits every open document',
);
