/**
 * The relay's configuration: the one module of linear-services/hocuspocus that
 * reads process.env (config.test.mjs holds the others to that). server.mjs
 * calls loadRelayConfig() once, before it opens a pool or a socket; every
 * refusal is reported together, naming variables and never their values.
 */
import {
  PREAUTH_BUDGET,
  isHostedDeploy,
  normalizeOrigin,
  resolveAuthTimeoutMs,
  resolveIntSetting,
  resolveListenPort,
  resolveMaxPayloadBytes,
} from './policy.mjs';

export const DEFAULT_PORT = 1234;
/** Debounce Postgres writes per document (ms). Coalesces rapid collab edits. */
const STORE_DEBOUNCE = { fallback: 2000, min: 500, max: 2000 };
const DEFAULT_MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;
/** How often every live connection is re-authorized against the pad API.
 *  60s default reduces pad-API chatter under concurrent interview rooms. */
const AUTHZ_INTERVAL = { fallback: 60_000, min: 5_000, max: 300_000 };
const AUTHZ_CONCURRENCY = { fallback: 8, min: 1, max: 32 };
// Keep well under a shared Postgres max_connections budget (pad API + session
// pool + this relay). Ops can raise HOCUSPOCUS_PG_POOL_MAX deliberately.
const PG_POOL_MAX = { fallback: 10, min: 2, max: 40 };
// Sockets that have not authenticated yet, each holding up to the pre-auth budget.
const PREAUTH_SOCKETS = { fallback: 512, min: 16, max: 65_536 };
const PREAUTH_SOCKETS_PER_IP = { fallback: 32, min: 1, max: 65_536 };
// What one authenticated socket may send; bursts are a few seconds' worth.
const MESSAGE_BYTES_PER_SEC = { fallback: 1024 * 1024, min: 64 * 1024, max: 64 * 1024 * 1024 };
const MESSAGES_PER_SEC = { fallback: 200, min: 20, max: 10_000 };
const AWARENESS_BYTES_PER_SEC = { fallback: 8 * 1024, min: 1024, max: 1024 * 1024 };
// Authentications per client address; each costs a live authz call to the pad API.
const AUTHS_PER_SEC_PER_IP = { fallback: 10, min: 1, max: 10_000 };

/** Every variable the relay reads; docs/DEPLOYMENT.md explains them. */
export const RELAY_SETTINGS = Object.freeze([
  'PORT',
  'HOCUSPOCUS_PORT',
  'HOCUSPOCUS_BIND',
  'DATABASE_URL',
  'REDIS_URL',
  'HOCUSPOCUS_PG_POOL_MAX',
  'HOCUSPOCUS_AUTH_SECRET',
  'HOCUSPOCUS_ALLOW_INSECURE',
  'HOCUSPOCUS_ALLOWED_ORIGINS',
  'HOCUSPOCUS_HOSTED',
  'HOCUSPOCUS_AUTHZ_URL',
  'HOCUSPOCUS_AUTHZ_INTERVAL_MS',
  'HOCUSPOCUS_AUTHZ_CONCURRENCY',
  'HOCUSPOCUS_MAX_DOCUMENT_BYTES',
  'HOCUSPOCUS_MAX_PAYLOAD_BYTES',
  'HOCUSPOCUS_AUTH_TIMEOUT_MS',
  'HOCUSPOCUS_POST_AUTH_TIMEOUT_MS',
  'HOCUSPOCUS_PREAUTH_BUDGET_BYTES',
  'HOCUSPOCUS_MAX_PREAUTH_SOCKETS',
  'HOCUSPOCUS_MAX_PREAUTH_SOCKETS_PER_IP',
  'HOCUSPOCUS_TRUST_PROXY_HEADERS',
  'HOCUSPOCUS_LOG_FORMAT',
  'HOCUSPOCUS_MESSAGE_BYTES_PER_SEC',
  'HOCUSPOCUS_MESSAGES_PER_SEC',
  'HOCUSPOCUS_AWARENESS_BYTES_PER_SEC',
  'HOCUSPOCUS_AUTHS_PER_SEC_PER_IP',
  'HOCUSPOCUS_STORE_DEBOUNCE_MS',
  // isHostedDeploy's markers.
  'RAILWAY_ENVIRONMENT',
  'RAILWAY_ENVIRONMENT_ID',
  'NODE_ENV',
  'APP_ENV',
  'GO_ENV',
  'ENVIRONMENT',
]);

/** HOCUSPOCUS_MAX_DOCUMENT_BYTES, clamped to [64 KiB, 64 MiB]. */
function parseMaxDocumentBytes(value) {
  const parsed = Number(value ?? DEFAULT_MAX_DOCUMENT_BYTES);
  if (!Number.isFinite(parsed) || parsed < 64 * 1024) return DEFAULT_MAX_DOCUMENT_BYTES;
  return Math.min(Math.floor(parsed), 64 * 1024 * 1024);
}

const trimmed = (value) => String(value ?? '').trim();

/**
 * Why this relay must not start, one entry per problem. Without a secret every
 * peer can read and write every document, so that needs an explicit
 * HOCUSPOCUS_ALLOW_INSECURE=true, which a hosted deploy may not use. A relay
 * with an origin allowlist or on a hosted deploy is a deployed one: it needs
 * the allowlist, live re-authorization and a durable store.
 */
export function relayConfigProblems(config) {
  const problems = [];
  if (config.port === null) {
    problems.push(`invalid port: ${config.rawPort}`);
  }
  if (!config.authSecret && !config.allowInsecure) {
    problems.push(
      'HOCUSPOCUS_AUTH_SECRET is not set — every peer could read and write every document. ' +
        'Set HOCUSPOCUS_AUTH_SECRET (same value as the pad API), or set HOCUSPOCUS_ALLOW_INSECURE=true for local-only development.',
    );
  }
  if (!config.authSecret && config.allowInsecure && config.hostedDeploy) {
    problems.push(
      'HOCUSPOCUS_ALLOW_INSECURE is for local development only: a hosted relay requires HOCUSPOCUS_AUTH_SECRET.',
    );
  }
  if (config.requireDurableStore && config.allowedOrigins.length === 0) {
    problems.push(
      'HOCUSPOCUS_ALLOWED_ORIGINS is required in production/Railway (comma-separated browser origins)',
    );
  }
  if (config.requireDurableStore && config.authSecret && !config.authzUrl) {
    problems.push(
      'HOCUSPOCUS_AUTHZ_URL is required in production so live connections can be revoked (lock canvas, end interview).',
    );
  }
  if (config.requireDurableStore && !config.databaseUrl) {
    problems.push(
      'DATABASE_URL is required for durable collaboration when deployed (set HOCUSPOCUS_ALLOWED_ORIGINS or run on Railway)',
    );
  }
  return problems;
}

/** The relay's settings parsed from `env`, without refusing anything. */
export function readRelayConfig(env) {
  const allowInsecure = env.HOCUSPOCUS_ALLOW_INSECURE === 'true';
  const allowedOrigins = trimmed(env.HOCUSPOCUS_ALLOWED_ORIGINS)
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => Boolean(origin) && origin !== 'null');
  // Hosted deploys stay on the allowlist only; the same rule the pad API applies
  // to its own CORS and websocket checks (localLoopbackOrigin in transport/http).
  // The API forwards its own verdict as HOCUSPOCUS_HOSTED when it spawns the relay.
  const hostedDeploy = isHostedDeploy(env);
  const maxDocumentBytes = parseMaxDocumentBytes(env.HOCUSPOCUS_MAX_DOCUMENT_BYTES);
  const authTimeoutMs = resolveAuthTimeoutMs(env.HOCUSPOCUS_AUTH_TIMEOUT_MS);
  return {
    port: resolveListenPort(env, DEFAULT_PORT),
    rawPort: trimmed(env.PORT) || trimmed(env.HOCUSPOCUS_PORT),
    bindAddress: trimmed(env.HOCUSPOCUS_BIND) || (allowInsecure ? '127.0.0.1' : '0.0.0.0'),
    databaseUrl: env.DATABASE_URL || '',
    pgPoolMax: resolveIntSetting(env.HOCUSPOCUS_PG_POOL_MAX, PG_POOL_MAX),
    authSecret: trimmed(env.HOCUSPOCUS_AUTH_SECRET),
    allowInsecure,
    allowedOrigins,
    hostedDeploy,
    requireDurableStore: hostedDeploy || allowedOrigins.length > 0,
    authzUrl: trimmed(env.HOCUSPOCUS_AUTHZ_URL),
    authzIntervalMs: resolveIntSetting(env.HOCUSPOCUS_AUTHZ_INTERVAL_MS, AUTHZ_INTERVAL),
    authzConcurrency: resolveIntSetting(env.HOCUSPOCUS_AUTHZ_CONCURRENCY, AUTHZ_CONCURRENCY),
    maxDocumentBytes,
    // Largest websocket frame read, which also sizes what a socket may send
    // before it has authenticated. Follows the document ceiling because no
    // update outgrows its document.
    maxPayloadBytes: resolveMaxPayloadBytes(env.HOCUSPOCUS_MAX_PAYLOAD_BYTES, maxDocumentBytes),
    authTimeoutMs,
    postAuthTimeoutMs: resolveIntSetting(env.HOCUSPOCUS_POST_AUTH_TIMEOUT_MS, {
      fallback: Math.max(authTimeoutMs, 15_000),
      min: 500,
      max: 120_000,
    }),
    preAuthBudgetBytes: resolveIntSetting(env.HOCUSPOCUS_PREAUTH_BUDGET_BYTES, PREAUTH_BUDGET),
    maxPreAuthSockets: resolveIntSetting(env.HOCUSPOCUS_MAX_PREAUTH_SOCKETS, PREAUTH_SOCKETS),
    maxPreAuthSocketsPerIp: resolveIntSetting(
      env.HOCUSPOCUS_MAX_PREAUTH_SOCKETS_PER_IP,
      PREAUTH_SOCKETS_PER_IP,
    ),
    trustProxyHeaders: /^(true|1|yes)$/i.test(trimmed(env.HOCUSPOCUS_TRUST_PROXY_HEADERS)),
    logFormat: trimmed(env.HOCUSPOCUS_LOG_FORMAT).toLowerCase() === 'text' ? 'text' : 'json',
    messageBytesPerSec: resolveIntSetting(
      env.HOCUSPOCUS_MESSAGE_BYTES_PER_SEC,
      MESSAGE_BYTES_PER_SEC,
    ),
    messagesPerSec: resolveIntSetting(env.HOCUSPOCUS_MESSAGES_PER_SEC, MESSAGES_PER_SEC),
    awarenessBytesPerSec: resolveIntSetting(
      env.HOCUSPOCUS_AWARENESS_BYTES_PER_SEC,
      AWARENESS_BYTES_PER_SEC,
    ),
    authsPerSecPerIp: resolveIntSetting(env.HOCUSPOCUS_AUTHS_PER_SEC_PER_IP, AUTHS_PER_SEC_PER_IP),
    storeDebounceMs: resolveIntSetting(env.HOCUSPOCUS_STORE_DEBOUNCE_MS, STORE_DEBOUNCE),
    redisUrl: trimmed(env.REDIS_URL),
  };
}

/**
 * The relay's validated settings. Throws when relayConfigProblems finds
 * anything, with one `[hocuspocus] ` line per problem.
 */
export function loadRelayConfig(env = process.env) {
  const config = readRelayConfig(env);
  const problems = relayConfigProblems(config);
  if (problems.length > 0) {
    throw new Error(problems.map((problem) => `[hocuspocus] ${problem}`).join('\n'));
  }
  return Object.freeze(config);
}
