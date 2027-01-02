/**
 * HTTP helpers, Postgres pool options, and internal HTTP routes for Hocuspocus.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

export const PG_CONNECT_TIMEOUT_MS = 2_000;
export const PG_QUERY_TIMEOUT_MS = 5_000;
const PG_IDLE_IN_TX_TIMEOUT_MS = 60_000;
export const PG_PROBE_TIMEOUT_MS = 2_000;

const REVOKE_BODY_LIMIT = 4 * 1024;
const REVOKE_BODY_TIMEOUT_MS = 5_000;
/** How long a refused body may keep arriving before its connection is cut. */
const REFUSED_BODY_DRAIN_MS = 1_000;

export function docTag(documentName) {
  return createHash('sha256').update(String(documentName)).digest('hex').slice(0, 10);
}

export function pgPoolOptions(connectionString, { max } = {}) {
  const opts = {
    connectionString,
    max,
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

function sameSecret(presented, expected) {
  const digest = (value) => createHash('sha256').update(String(value)).digest();
  return timingSafeEqual(digest(presented), digest(expected));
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

export function createRelayHttpRouter({
  checkPersistence,
  authSecret,
  authz,
  onEvict,
  onRecheck,
  log,
}) {
  async function handleRevoke(request, response) {
    const reply = (status, text) => {
      response.writeHead(status, { 'Content-Type': 'text/plain' });
      response.end(text);
    };
    if (!authSecret) return reply(404, 'not found');
    if (!sameSecret(request.headers['x-collab-secret'] ?? '', authSecret)) {
      return reply(401, 'unauthorized');
    }
    let body;
    try {
      body = await readBody(request, REVOKE_BODY_LIMIT);
    } catch (err) {
      if (err?.code === 'ETIMEDOUT') {
        if (!response.headersSent && !response.destroyed) return reply(408, 'request timeout');
        return;
      }
      return;
    }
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
      onEvict(documentName);
      return;
    }
    if (!authz) return reply(404, 'not found');
    reply(202, 'accepted');
    void onRecheck(documentName).catch((err) => {
      log.error('document re-check failed', err, { doc: docTag(documentName) });
    });
  }

  /** The relay's own HTTP routes; true once the request has been answered. */
  return async function routeRequest(request, response) {
    const path = request.url?.split('?')[0] ?? '';
    if (path === '/healthz') {
      // Railway routes to any instance that answers 200 here, so a broken
      // persistence layer must take this replica out of rotation.
      const status = await checkPersistence();
      response.writeHead(status.ok ? 200 : 503, { 'Content-Type': 'text/plain' });
      response.end(status.ok ? 'ok' : `unhealthy: ${status.detail}`);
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
  };
}
