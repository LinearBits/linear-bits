/**
 * The Learn production server: one public listener that composes the routes
 * and proxies in ./production-server/ in front of a loopback `serve` child.
 * This file is the public entry point (and the `.d.mts` contract); the pieces
 * live beside it:
 *
 *   runner.mjs           code runner proxy, run tokens, runner status
 *   padApiProxy.mjs      same-origin Pad API proxy and WebSocket bridge
 *   catalogProxy.mjs     /catalog/* art from the assets Worker
 *   redirects.mjs        canonical origin, /login, and moved-path (301) redirects
 *   securityHeaders.mjs  CSP and the static security header set
 *   spaShell.mjs         SPA routes, fallback status, SEO shell rewriting
 *   staticServing.mjs    the static proxy, cache policy, shell delivery
 *   http.mjs, shared.mjs, clientIp.mjs  plumbing (shared.mjs also serves the judge)
 *
 * The Docker image copies the whole directory, so a new module needs no
 * Dockerfile change (scripts/productionServerImage.test.mjs holds that).
 */
import { spawn } from 'node:child_process';
import { handleBuildErrorMaps } from './production-server/errorMaps.mjs';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Server as NetServer } from 'node:net';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JUDGE_ROUTE, createJudgeHandler, createSandboxConcurrencyGate } from './judgeServer.mjs';
import { sandboxConcurrency as sandboxSlots } from './production-server/sandboxPolicy.mjs';
import { proxyCatalogRequest, relayShippedCatalog } from './production-server/catalogProxy.mjs';
import { forwardableEdgeSecret, proxyHeadersTrusted } from './production-server/clientIp.mjs';
import {
  boundedInteger,
  codeRunnerDisabled,
  loadEdgeConfig,
  productionRuntime,
  runtimeEnv,
} from './production-server/config.mjs';
import { hasSuspiciousProxyPath, sendText } from './production-server/http.mjs';
import {
  createPadApiUpgradeAdmission,
  isPadApiProxyPath,
  isWebSocketUpgrade,
  padApiUpstreamOrigin,
  padApiUpstreamRejection,
  proxyPadApiRequest,
  proxyPadApiUpgrade,
} from './production-server/padApiProxy.mjs';
import {
  sendCanonicalRedirect,
  sendLoginEntryRedirect,
  sendPathRedirect,
} from './production-server/redirects.mjs';
import {
  RUNNER_ROUTE,
  RUNNER_STATUS_ROUTE,
  RUNNER_TOKEN_ROUTE,
  codeRunnerConfigStatus,
  createCodeRunnerHandler,
  createRunnerTokenHandler,
  probePistonRuntimes,
} from './production-server/runner.mjs';
import { staticSecurityHeaders } from './production-server/securityHeaders.mjs';
import {
  findServerBinary,
  isSingleUnitMode,
  prepareSingleUnitEnv,
  probePadApiReadyz,
} from './production-server/singleUnit.mjs';
import {
  fetchSpaShell,
  isServeDirectoryListing,
  proxyStaticRequest,
} from './production-server/staticServing.mjs';

export {
  proxyCatalogRequest,
  relayShippedCatalog,
  catalogResponseNeedsSandbox,
  catalogUpstreamOrigin,
  isCatalogProxyPath,
} from './production-server/catalogProxy.mjs';
export {
  PAD_API_UPGRADE_LIMITS,
  PAD_API_UPSTREAM_CONNECT_MS,
  PAD_API_UPSTREAM_IDLE_MS,
  createPadApiUpgradeAdmission,
  isPadApiProxyPath,
  isPadApiUpgradePath,
  padApiUpstreamOrigin,
  padApiUpstreamPath,
  padApiUpstreamRejection,
  proxyPadApiRequest,
  proxyPadApiUpgrade,
} from './production-server/padApiProxy.mjs';
export {
  canonicalRedirect,
  loginEntryRedirect,
  pathRedirect,
} from './production-server/redirects.mjs';
export {
  RUNNER_POLICY,
  RUNNER_ROUTE,
  RUNNER_STATUS_ROUTE,
  RUNNER_TOKEN_ROUTE,
  clientIp,
  codeRunnerConfigStatus,
  codeRunnerEndpoint,
  createCodeRunnerHandler,
  createRunTokenConsumer,
  createRunnerTokenHandler,
  isSameOriginRunnerRequest,
  localRunnerMintAllowed,
  mintRunnerToken,
  normalizeExecutionRequest,
  readLimitedResponse,
  runnerAllowedOrigins,
  runnerSessionSecret,
  runnerTokenParts,
  verifyRunnerToken,
} from './production-server/runner.mjs';
export {
  contentSecurityPolicy,
  staticSecurityHeaders,
} from './production-server/securityHeaders.mjs';
export { createRateLimiter } from './production-server/shared.mjs';
export {
  applySeoRouteShell,
  isSpaShellCleanUrlPath,
  shouldSpaFallback,
  spaFallbackStatus,
  spaRouteAllowlist,
} from './production-server/spaShell.mjs';
export {
  HASHED_ASSET,
  cacheControlFor,
  injectOriginHints,
  isEmailArt,
  isServeDirectoryListing,
  isServiceWorkerScript,
  negotiateShellEncoding,
  originHints,
  proxyStaticRequest,
} from './production-server/staticServing.mjs';

const SERVE_STATIC_CONFIG = fileURLToPath(new URL('./serve.static.json', import.meta.url));
const RELEASE_ID_FILE = fileURLToPath(new URL('./release-id', import.meta.url));
const RELEASE_SOURCE_FILE = fileURLToPath(new URL('./release-source', import.meta.url));
const RELEASE_ID_PATTERN = /^[0-9a-f]{7,40}(?:-dirty)?$/;
export { codeRunnerDisabled };
let cachedReleaseIdentityFile;
let cachedReleaseIdentity = null;

export function productionHealthState(spaReady, judgeStatus, release) {
  const judge = {
    configured: judgeStatus?.configured === true,
    status: typeof judgeStatus?.status === 'string' ? judgeStatus.status : 'unavailable',
    problemCount: Number.isInteger(judgeStatus?.problemCount) ? judgeStatus.problemCount : 0,
  };
  return {
    ok: Boolean(spaReady),
    release: release || null,
    judge,
  };
}

function validReleaseIdentity(value) {
  const release = typeof value === 'string' ? value.trim() : '';
  return RELEASE_ID_PATTERN.test(release) ? release : null;
}

function bakedProductionReleaseIdentity(releaseIdentityFile) {
  if (cachedReleaseIdentityFile === releaseIdentityFile) return cachedReleaseIdentity;
  try {
    const release = validReleaseIdentity(readFileSync(releaseIdentityFile, 'utf8'));
    if (!release) throw new Error('Baked production release identity is invalid.');
    cachedReleaseIdentityFile = releaseIdentityFile;
    cachedReleaseIdentity = release;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    cachedReleaseIdentityFile = releaseIdentityFile;
    cachedReleaseIdentity = null;
  }
  return cachedReleaseIdentity;
}

export function productionReleaseIdentity(
  env = runtimeEnv(),
  releaseIdentityFile = RELEASE_ID_FILE,
) {
  return (
    bakedProductionReleaseIdentity(releaseIdentityFile) ??
    validReleaseIdentity(env.RAILWAY_GIT_COMMIT_SHA) ??
    validReleaseIdentity(env.SHIP_BUILD_ID) ??
    validReleaseIdentity(env.VITE_BUILD_ID) ??
    null
  );
}

export function productionDeploymentSourceAllowed(
  env = runtimeEnv(),
  sourceFile = RELEASE_SOURCE_FILE,
) {
  const environment = String(env.RAILWAY_ENVIRONMENT_NAME ?? env.RAILWAY_ENVIRONMENT ?? '')
    .trim()
    .toLowerCase();
  const branch = String(env.RAILWAY_GIT_BRANCH ?? '')
    .trim()
    .toLowerCase()
    .replace(/^refs\/heads\//, '');
  if (environment !== 'production') return true;
  let source;
  try {
    source = readFileSync(sourceFile, 'utf8').trim();
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return false;
  }
  return branch === '' && source === 'upload';
}

export function assertProductionDeploymentSource(env = runtimeEnv()) {
  if (!productionDeploymentSourceAllowed(env)) {
    throw new Error(
      'Refusing to start a Git-triggered production deployment. Promote with the explicit production release workflow.',
    );
  }
}

export function productionReadinessState(
  spaReady,
  judgeStatus,
  release,
  sourceAllowed = true,
  runnerStatus,
  padApiStatus,
  requiresRunner = true,
) {
  const health = productionHealthState(spaReady, judgeStatus, release);
  const runner = {
    configured: runnerStatus?.configured === true,
    status: typeof runnerStatus?.status === 'string' ? runnerStatus.status : 'unavailable',
    hasAuthToken: runnerStatus?.hasAuthToken === true,
    hasSessionSecret: runnerStatus?.hasSessionSecret === true,
  };
  // What the sandbox itself said (GET /api/v2/runtimes). Reported, not gated:
  // Railway's deploy health check is /readyz, and an outage of the external
  // sandbox must not roll back an app deploy. learn-doctor fails on it.
  if (runnerStatus?.sandbox && typeof runnerStatus.sandbox.status === 'string') {
    runner.sandbox = {
      reachable: runnerStatus.sandbox.reachable === true,
      status: runnerStatus.sandbox.status,
      ...(Array.isArray(runnerStatus.sandbox.missing)
        ? { missing: runnerStatus.sandbox.missing }
        : {}),
    };
  }
  // Without the proxy upstream every /api call 404s at the static server while
  // the shell still renders, which is exactly the outage /readyz exists to catch.
  const padApi = { configured: padApiStatus?.configured === true };
  if (typeof padApiStatus?.healthy === 'boolean') {
    padApi.healthy = padApiStatus.healthy;
  }
  const padApiReady =
    padApi.configured && (padApi.healthy === undefined || padApi.healthy === true);
  return {
    ...health,
    runner,
    padApi,
    ok:
      health.ok &&
      (!requiresRunner || (health.judge.configured && runner.configured)) &&
      padApiReady &&
      sourceAllowed,
  };
}

export function padApiConfigStatus(env = runtimeEnv()) {
  return { configured: padApiUpstreamOrigin(env) !== null };
}

// Spelled as `pathname === '…'` on purpose: memoryLanguageBookPrivacy.test.ts
// checks every generated download path appears here in exactly this form.
function isPrivateAuthoringPath(requestPath) {
  const pathname = requestPath.toLowerCase();
  return (
    pathname === '/downloads/memory-language-book.pdf' ||
    pathname === '/downloads/memory-language-book.json' ||
    pathname === '/downloads/memory-language-book-cover.webp' ||
    pathname === '/downloads/memory-language-diagrams' ||
    pathname.startsWith('/downloads/memory-language-diagrams/') ||
    pathname === '/assets/memory-scene-previews' ||
    pathname.startsWith('/assets/memory-scene-previews/') ||
    pathname === '/assets/memory-language/cipher-sources' ||
    pathname.startsWith('/assets/memory-language/cipher-sources/') ||
    pathname === '/assets/memory-language/book-problems' ||
    pathname.startsWith('/assets/memory-language/book-problems/')
  );
}

/**
 * The file `serve` opens for a raw request target. It does not parse the
 * target as a WHATWG URL: it percent-decodes the path and `path.join`s it onto
 * dist/, so `//downloads/x` (WHATWG: host `downloads`, path `/x`) and
 * `/downloads/x%2Epdf` (WHATWG keeps `%2E`) both open `dist/downloads/x.pdf`.
 */
function staticFilePath(target) {
  const raw = String(target ?? '/')
    .split(/[?#]/, 1)[0]
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '');
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // serve answers 400 for a malformed escape; nothing is opened.
  }
  return posix.normalize(`/${decoded}`);
}

function cacheProbe(check, healthyMs, unhealthyMs = healthyMs) {
  let cached;
  let pending;
  return () => {
    if (cached && Date.now() - cached.at < (cached.ok ? healthyMs : unhealthyMs)) {
      return Promise.resolve(cached.ok);
    }
    if (pending) return pending;
    pending = Promise.resolve()
      .then(check)
      .catch(() => false)
      .then((ok) => {
        cached = { at: Date.now(), ok };
        return ok;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}

/**
 * The composed public request pipeline, in the order production runs it:
 * canonical/www redirect, the /login entry redirect, moved-path 301s, health
 * probes, the runner and judge routes, then the static proxy. Exported so tests
 * can drive real HTTP requests through the same chain the server mounts —
 * anything that intercepts or redirects a route lives HERE, not in
 * `proxyStaticRequest`, so a test that only exercises the proxy cannot see it.
 * (A hardcoded /learn/tech* → /learn/map redirect once sat in this chain; the
 * guard that was supposed to keep it out only grepped for its name.)
 */
export function createPublicRequestHandler({
  env,
  staticPort,
  codeRunner,
  runnerToken,
  trustedJudge,
  probeSandbox,
}) {
  const singleUnit = isSingleUnitMode(env);
  const disabled = codeRunnerDisabled(env);
  const runnerOptionalInSingleUnit = singleUnit && !env.CODE_RUNNER_URL?.trim();
  const runnerStatus = () =>
    disabled
      ? {
          configured: false,
          status: 'disabled',
          detail: 'Code runner is disabled by deployment configuration.',
          hasAuthToken: false,
          hasSessionSecret: false,
        }
      : codeRunnerConfigStatus(env);
  const judgeStatus = () =>
    disabled ? { status: 'disabled' } : trustedJudge.configurationStatus();
  const runnerRoute = (handler) =>
    disabled
      ? (_request, response) => sendText(response, 503, 'Code runner is disabled.', env)
      : handler;
  // Railway executes only healthcheckPath — Dockerfile HEALTHCHECK is ignored
  // there — so this probe asserts that the app serves a usable shell.
  const checkShell = cacheProbe(
    () =>
      new Promise((resolve) => {
        fetchSpaShell(staticPort, (status, _headers, body) => {
          resolve(
            status >= 200 &&
              status < 300 &&
              Buffer.isBuffer(body) &&
              /id=["']root["']/.test(body.toString('utf8')) &&
              !isServeDirectoryListing(body),
          );
        });
      }),
    10_000,
  );
  let sandboxProbe = { at: 0, value: null, pending: null };
  const checkSandbox = () => {
    if (!probeSandbox || disabled || !env.CODE_RUNNER_URL?.trim()) return Promise.resolve(null);
    const ttl = sandboxProbe.value?.status === 'ok' ? 30_000 : 5_000;
    if (sandboxProbe.value && Date.now() - sandboxProbe.at < ttl) {
      return Promise.resolve(sandboxProbe.value);
    }
    sandboxProbe.pending ??= Promise.resolve()
      .then(() => probeSandbox(env))
      .then((value) => {
        sandboxProbe = { at: Date.now(), value, pending: null };
        return value;
      })
      .catch(() => {
        sandboxProbe.pending = null;
        return null;
      });
    return sandboxProbe.pending;
  };
  const checkPad = cacheProbe(
    () => new Promise((resolve) => probePadApiReadyz(padApiUpstreamOrigin(env), resolve)),
    3_000,
    1_000,
  );
  const sendProbe = (response, spaReady, readiness, padHealthy, sandbox) => {
    const release = productionReleaseIdentity(env);
    const basePadStatus = padApiConfigStatus(env);
    const padStatus =
      readiness && singleUnit && basePadStatus.configured
        ? { ...basePadStatus, healthy: Boolean(padHealthy) }
        : basePadStatus;
    const state = readiness
      ? productionReadinessState(
          spaReady,
          judgeStatus(),
          release,
          productionDeploymentSourceAllowed(env),
          sandbox ? { ...runnerStatus(), sandbox } : runnerStatus(),
          padStatus,
          !disabled && !runnerOptionalInSingleUnit,
        )
      : productionHealthState(spaReady, judgeStatus(), release);
    response.writeHead(state.ok ? 200 : 503, {
      ...staticSecurityHeaders(env),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(JSON.stringify(state));
  };
  const sendRunnerStatus = (response) => {
    const status = runnerStatus();
    response.writeHead(status.configured ? 200 : 503, {
      ...staticSecurityHeaders(env),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Runner-Status': status.status,
    });
    // The upstream host stays private; only the misconfiguration reason ships.
    response.end(
      JSON.stringify({
        configured: status.configured,
        status: status.status,
        hasAuthToken: status.hasAuthToken,
        hasSessionSecret: status.hasSessionSecret,
        detail: status.configured ? 'Code runner is configured.' : status.detail,
      }),
    );
  };
  const sendHealth = (response, readiness) => {
    const pad = readiness && singleUnit ? checkPad() : undefined;
    const sandbox = readiness ? checkSandbox() : undefined;
    void Promise.all([checkShell(), pad, sandbox]).then(([spaOk, padOk, sandboxState]) => {
      if (!response.destroyed) sendProbe(response, spaOk, readiness, padOk, sandboxState);
    });
  };
  /** Exact-path routes this process answers itself; one row per route. */
  const ownRoutes = new Map([
    ['/healthz', (_request, response) => sendHealth(response, false)],
    ['/readyz', (_request, response) => sendHealth(response, true)],
    [RUNNER_ROUTE, runnerRoute((request, response) => void codeRunner(request, response))],
    [
      RUNNER_TOKEN_ROUTE,
      runnerRoute((request, response) => {
        if (runnerToken) runnerToken(request, response);
        else sendText(response, 503, 'Run tokens are not configured.', env);
      }),
    ],
    [JUDGE_ROUTE, runnerRoute((request, response) => void trustedJudge(request, response))],
    [RUNNER_STATUS_ROUTE, (_request, response) => sendRunnerStatus(response)],
  ]);
  return (request, response) => {
    let pathname;
    try {
      pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    } catch {
      // An absolute-form target Node accepted but WHATWG cannot parse. A throw
      // here would escape the request listener and take the process down.
      sendText(response, 400, 'Bad request.', env);
      return;
    }
    if (isPrivateAuthoringPath(pathname) || isPrivateAuthoringPath(staticFilePath(request.url))) {
      sendText(response, 404, 'Not found.', env);
      return;
    }
    if (sendCanonicalRedirect(request, response, env)) return;
    if (sendLoginEntryRedirect(request, response, env)) return;
    if (sendPathRedirect(request, response, env)) return;
    if (handleBuildErrorMaps(request, response, env)) return;
    if (proxyPadApiRequest(request, response, env)) return;
    if (
      proxyCatalogRequest(request, response, env, {
        onUpstreamMiss: () => relayShippedCatalog(request, response, staticPort, env),
      })
    )
      return;
    const route = ownRoutes.get(pathname);
    if (route) {
      route(request, response);
      return;
    }
    proxyStaticRequest(request, response, staticPort, env);
  };
}

/**
 * Production settings that decide whose address the per-IP limits see. Each
 * entry is one problem. They warn and nothing more: Railway's deploy health
 * check is /readyz, and failing it here would stall or roll back every deploy
 * over a setting the app can still serve without.
 */
export function clientIpTrustWarnings(env = runtimeEnv()) {
  if (!productionRuntime(env)) return [];
  const warnings = [];
  if (!proxyHeadersTrusted(env)) {
    warnings.push(
      'TRUST_PROXY_HEADERS is not "true" (or "1"), so every visitor looks like the ' +
        "platform proxy's address: the code runner and trusted judge per-IP limits become " +
        'one site-wide quota.',
    );
  }
  if (padApiUpstreamOrigin(env) && !forwardableEdgeSecret(env)) {
    const reason = String(env.EDGE_PROXY_SECRET ?? '').trim()
      ? 'EDGE_PROXY_SECRET holds a character that cannot travel in an HTTP header ' +
        '(a pasted newline or non-ASCII quote?) and is not sent'
      : 'EDGE_PROXY_SECRET is not set';
    warnings.push(
      `${reason}, so the Pad API cannot believe the client address this hub forwards and ` +
        "keys every per-IP limit (login, signup, password reset, writes) on this hub's own " +
        'address: a handful of requests a minute from one visitor can lock everyone out.',
    );
  }
  return warnings;
}

/**
 * Arguments for the `serve` child. `proxyStaticRequest` hands it the raw request
 * target (path and query), and serve@14 logs `METHOD target` for every request
 * by default, with stdio inherited into the container log. That would write the
 * token of an emailed /reset-password, /activate or /redeem link to Railway logs
 * and any drain. Request logging therefore stays off (`--no-request-logging`;
 * the hub itself logs no requests), and nothing here needs a clipboard.
 */
export function staticServerArgs(staticPort, configPath = null) {
  const args = [
    'dist',
    '-l',
    `tcp://127.0.0.1:${staticPort}`,
    '--no-request-logging',
    '--no-clipboard',
  ];
  if (configPath) args.push('-c', configPath);
  return args;
}

/**
 * Public listener timeouts. Node's `requestTimeout` is one number for every
 * route and covers the whole request body, so the 20s that suits a static GET
 * or a few-KB run request also cut off a learner uploading a 4.5 MB feedback
 * screenshot on a slow phone — an upload the API itself gives five minutes
 * (`ReadTimeout` in backend/cmd/server/main.go). So the server-wide number
 * is the API's allowance, and every route that is not a Pad API proxy path
 * keeps the short one through its own timer (see withRequestBodyDeadline).
 * `headersMs` is what bounds a slowloris and it does not move.
 *
 * `keepAliveMs` must outlast the idle timeout of the proxy in front (Railway's
 * edge holds pooled origin connections for about a minute): a 5s value had the
 * hub closing sockets the edge was about to reuse, and every such race was a
 * visitor's 502. Node 24 measures headersTimeout from the first request byte,
 * not from the socket going idle, so the short slowloris bound and the long
 * keep-alive coexist (pinned in productionServer.test.mjs).
 */
export const PUBLIC_SERVER_TIMEOUTS = Object.freeze({
  headersMs: 10_000,
  bodyMs: 20_000,
  padApiBodyMs: 300_000,
  keepAliveMs: 65_000,
});

/**
 * Give every request that is not streamed to the Pad API `bodyMs` to finish
 * arriving. The answer on expiry is the one Node gives for its own
 * requestTimeout — a bare 408 on the socket, then close — so handlers see the
 * same aborted request they always did.
 */
export function withRequestBodyDeadline(handler, { env = runtimeEnv(), bodyMs } = {}) {
  const deadlineMs = bodyMs ?? PUBLIC_SERVER_TIMEOUTS.bodyMs;
  return (request, response) => {
    let padApiRequest = false;
    if (padApiUpstreamOrigin(env)) {
      try {
        padApiRequest = isPadApiProxyPath(new URL(request.url ?? '/', 'http://localhost').pathname);
      } catch {
        padApiRequest = false;
      }
    }
    if (!padApiRequest && !request.complete) {
      const timer = setTimeout(() => {
        if (request.complete) return;
        const socket = request.socket;
        if (!socket || socket.destroyed) return;
        if (socket.writable && !response.headersSent) {
          socket.write('HTTP/1.1 408 Request Timeout\r\nConnection: close\r\n\r\n');
        }
        socket.destroy();
      }, deadlineMs);
      const clear = () => clearTimeout(timer);
      // An `end` listener does not start the stream flowing; only the handler
      // that reads the body does. The response finishing is deliberately not a
      // reason to stop: a body still trickling in behind an early 4xx holds the
      // socket just the same.
      request.once('end', clear);
      request.once('close', clear);
    }
    return handler(request, response);
  };
}

/** Per public server, the sockets handed to the WebSocket bridge. */
const upgradedSockets = new WeakMap();

/** Per public server: whether a shutdown has started, and the responses not yet closed. */
const serverLifecycles = new WeakMap();

/**
 * The public HTTP server: the request pipeline behind its body deadline, the
 * listener timeouts, and the WebSocket bridge to the Pad API. Exported so tests
 * exercise the listener production runs rather than a bare `createServer`.
 */
export function createPublicServer(handler, env = runtimeEnv(), timeouts = {}, serverOptions = {}) {
  const limits = { ...PUBLIC_SERVER_TIMEOUTS, ...timeouts };
  const server = createServer(
    {
      // Registering an `upgrade` listener makes Node route EVERY request that
      // carries an Upgrade header to it. Only WebSocket handshakes belong
      // there; anything else (h2c probes) stays an ordinary request.
      shouldUpgradeCallback: isWebSocketUpgrade,
      ...serverOptions,
    },
    withRequestBodyDeadline(handler, { env, bodyMs: limits.bodyMs }),
  );
  server.headersTimeout = limits.headersMs;
  server.requestTimeout = Math.max(limits.padApiBodyMs, limits.headersMs);
  server.keepAliveTimeout = limits.keepAliveMs;
  // Bridged WebSockets leave the HTTP server's connection tracking at the 101,
  // so closePublicServer needs its own list of them.
  const tunnels = new Set();
  upgradedSockets.set(server, tunnels);
  const lifecycle = { closing: false, responses: new Set() };
  serverLifecycles.set(server, lifecycle);
  // Ahead of the handler, so the keep-alive decision is made before it writes
  // the head: once a shutdown starts, Node closes each new response's
  // connection itself after the last byte is flushed.
  server.prependListener('request', (_request, response) => {
    if (lifecycle.closing) response.shouldKeepAlive = false;
    lifecycle.responses.add(response);
    response.once('close', () => lifecycle.responses.delete(response));
  });
  const admitUpgrade = createPadApiUpgradeAdmission({ env, openTunnels: () => tunnels.size });
  server.on('upgrade', (request, socket, head) => {
    const host = typeof request.headers.host === 'string' ? request.headers.host.toLowerCase() : '';
    const legacyHosts = (env.LEGACY_HOCUSPOCUS_HOSTS ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    if (
      host &&
      legacyHosts.includes(host) &&
      request.url?.startsWith('/') &&
      !request.url.startsWith('//')
    ) {
      if (hasSuspiciousProxyPath(request.url)) {
        socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      let target;
      try {
        target = new URL(request.url, 'http://localhost');
      } catch {
        socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      if (target.pathname !== '/collab' && !target.pathname.startsWith('/collab/')) {
        request.url = `/collab${target.pathname === '/' ? '' : target.pathname}${target.search}`;
      }
    }
    if (!admitUpgrade(request, socket)) return;
    tunnels.add(socket);
    socket.once('close', () => tunnels.delete(socket));
    proxyPadApiUpgrade(request, socket, head, env);
  });
  return server;
}

/**
 * How long in-flight requests get to finish once a deploy asks this process to
 * stop. Every browser call to the Pad API passes through this hub, so the grace
 * has to cover the longest budget the API gives a route it proxies: 75 s for
 * uploads, account export and closure and the Jobs notification stream (60 s for
 * the guest import, 55 s for AI). The 10 s that used to sit here cut those off
 * on every Learn deploy, and the API cancelled the work with them. The
 * platform's draining window for this service (`drainingSeconds`) must outlast
 * it, or the process is killed before the grace runs out.
 */
export const SHUTDOWN_GRACE_MS = 80_000;

/**
 * Stop accepting, let in-flight requests finish for `graceMs`, then cut what is
 * left. `server.close()` alone waits on every open connection, and neither a
 * bridged WebSocket nor a slow API upload finishes on its own, so a deploy's
 * SIGTERM used to sit until the platform's SIGKILL. WebSockets are cut at once,
 * however long the grace: there is no request in them to finish, and the client
 * reconnects to the new instance. A keep-alive connection whose request finishes
 * during the grace is closed as soon as it goes idle, rather than holding the
 * shutdown open for the keep-alive timeout.
 *
 * "Idle" to Node means the response called end(), not that its bytes left the
 * process, so closing idle connections while a large response (an account
 * export) still drains to a slow reader would truncate it. The sweep waits
 * until no ended response is still flushing; new responses carry
 * `Connection: close`, which Node honours only after the last byte is out.
 */
export function closePublicServer(server, { graceMs = SHUTDOWN_GRACE_MS } = {}) {
  return new Promise((resolve) => {
    const tunnels = upgradedSockets.get(server) ?? new Set();
    const lifecycle = serverLifecycles.get(server);
    if (lifecycle) lifecycle.closing = true;
    const closeIdle = () => {
      if (lifecycle && [...lifecycle.responses].some(stillFlushing)) return;
      server.closeIdleConnections();
    };
    const deadline = setTimeout(() => {
      server.closeAllConnections();
      for (const socket of tunnels) socket.destroy();
    }, graceMs);
    deadline.unref();
    const idleSweep = setInterval(closeIdle, SHUTDOWN_IDLE_SWEEP_MS);
    idleSweep.unref();
    // net.Server's close stops accepting and resolves once every connection has
    // ended. http.Server's own close() first closes the "idle" connections
    // unconditionally, which is the truncation `closeIdle` exists to avoid.
    netServerClose.call(server, () => {
      clearTimeout(deadline);
      clearInterval(idleSweep);
      resolve();
    });
    closeIdle();
    for (const socket of tunnels) socket.destroy();
  });
}

const netServerClose = NetServer.prototype.close;

/** The response called end() but has not handed every byte to the socket yet. */
function stillFlushing(response) {
  return response.writableEnded && !response.writableFinished;
}

/** How often a shutdown closes connections whose last request has finished. */
const SHUTDOWN_IDLE_SWEEP_MS = 100;

/**
 * The grace for a stop nobody asked for: an uncaught error, or the static
 * `serve` child dying. This service runs one replica, so until the platform
 * restarts the container every new visitor is refused; draining the full
 * deploy grace for a Jobs stream or an export would hold that outage open for
 * over a minute.
 */
export const FAILURE_SHUTDOWN_GRACE_MS = 10_000;

/**
 * One shutdown per process. A deploy's signal drains for SHUTDOWN_GRACE_MS and
 * leaves the kill to the platform. A failure drains for
 * FAILURE_SHUTDOWN_GRACE_MS and then exits even if something still holds the
 * event loop; a failure during a deploy's drain cuts that drain short the same
 * way. The static child stops last: in-flight shell and asset requests need it.
 */
export function createShutdown({
  server,
  stopStatic,
  close = closePublicServer,
  schedule = setTimeout,
  exit = () => process.exit(process.exitCode || 1),
}) {
  let draining = false;
  let forcedExit = false;
  return (kind = 'signal') => {
    const failure = kind === 'failure';
    if (failure && !forcedExit) {
      forcedExit = true;
      schedule(exit, FAILURE_SHUTDOWN_GRACE_MS + 1_000).unref?.();
    }
    if (draining) return;
    draining = true;
    const graceMs = failure ? FAILURE_SHUTDOWN_GRACE_MS : SHUTDOWN_GRACE_MS;
    void close(server, { graceMs }).then(stopStatic);
  };
}

export function startProductionServer(rawEnv = runtimeEnv()) {
  assertProductionDeploymentSource(rawEnv);
  // Refuses a production start without its required values before anything
  // is spawned (single-unit secrets first, then config.mjs edgeConfigProblems).
  const config = loadEdgeConfig(prepareSingleUnitEnv(rawEnv));
  const { env, singleUnit, publicPort, staticPort } = config;

  // No `-s`: missing /assets/* must stay 404. SPA fallback is handled in proxyStaticRequest.
  // cleanUrls off so upstream /index.html is a real 200 (Workbox precaches that URL).
  // directoryListing must stay off + `/` rewritten to index.html: cleanUrls:false
  // alone makes serve return a file listing for `/` (vercel/serve#431).
  // The Docker image must COPY serve.static.json next to this module; the proxy
  // still resolves /index.html itself if that config is ever missing.
  let staticConfig = null;
  try {
    readFileSync(SERVE_STATIC_CONFIG);
    staticConfig = SERVE_STATIC_CONFIG;
  } catch (error) {
    if (!error || typeof error !== 'object' || error.code !== 'ENOENT') throw error;
    console.warn(
      `[static] ${SERVE_STATIC_CONFIG} missing; starting serve with default cleanUrls. ` +
        'proxyStaticRequest still serves /index.html as a non-redirected 200.',
    );
  }
  const staticServer = spawn('serve', staticServerArgs(staticPort, staticConfig), {
    stdio: 'inherit',
  });
  let backendProcess = null;
  const backendBin = singleUnit && config.startBackend ? findServerBinary(env) : null;
  if (backendBin) {
    const backendPort = boundedInteger(env.BACKEND_PORT ?? env.GAMESERVER_PORT, 8070, 1, 65_535);
    const backendEnv = {
      ...env,
      PORT: String(backendPort),
      RUN_MIGRATIONS: env.RUN_MIGRATIONS ?? 'true',
    };
    backendProcess = spawn(backendBin, ['-addr', `127.0.0.1:${backendPort}`], {
      env: backendEnv,
      stdio: 'inherit',
    });
  } else if (singleUnit && config.startBackend && !rawEnv.PAD_API_UPSTREAM) {
    console.warn('[single-unit] backend binary not found; waiting for external PAD_API_UPSTREAM.');
  }
  const sandboxConcurrency = createSandboxConcurrencyGate(env.CODE_RUNNER_MAX_CONCURRENT, {
    defaultMaximum: sandboxSlots(env),
  });
  const disabled = config.codeRunnerDisabled;
  const codeRunner = disabled
    ? null
    : createCodeRunnerHandler({ env, concurrencyGate: sandboxConcurrency });
  const runnerToken = disabled ? null : createRunnerTokenHandler({ env });
  const trustedJudge = disabled
    ? null
    : createJudgeHandler({ env, concurrencyGate: sandboxConcurrency });
  const trustWarnings = clientIpTrustWarnings(env);
  if (trustWarnings.length > 0) {
    console.warn(
      '[client-ip] WARNING: client address trust is not configured for production.\n' +
        trustWarnings.map((warning) => `  - ${warning}`).join('\n') +
        '\n  Set TRUST_PROXY_HEADERS=true on this service and on the backend, and the same ' +
        'EDGE_PROXY_SECRET on both (see linear-private/linear-bits/.railway/VARIABLES.md). /readyz is unaffected.',
    );
  }
  const padApiRejection = padApiUpstreamRejection(env);
  if (padApiRejection) {
    console.warn(
      padApiRejection === 'unset'
        ? '[pad-api] PAD_API_UPSTREAM is not set: /api, /ws and /collab are not proxied and /readyz answers 503.'
        : `[pad-api] PAD_API_UPSTREAM is set but rejected (${padApiRejection}): use an http(s) ` +
            'origin for the private Pad API. ' +
            '/readyz answers 503 until it is fixed.',
    );
  }
  const runnerConfig = codeRunnerConfigStatus(env);
  if (!disabled && !runnerConfig.configured && !singleUnit) {
    console.warn(
      `[runner] code runner disabled (${runnerConfig.status}): ${runnerConfig.detail} ` +
        `Requests to ${RUNNER_ROUTE} will answer 503; check ${RUNNER_STATUS_ROUTE}.`,
    );
  }
  const server = createPublicServer(
    createPublicRequestHandler({
      env,
      staticPort,
      codeRunner,
      runnerToken,
      trustedJudge,
      probeSandbox: probePistonRuntimes,
    }),
    env,
  );

  let shuttingDown = false;
  const stopChildren = () => {
    staticServer.kill('SIGTERM');
    if (backendProcess && backendProcess.exitCode === null && !backendProcess.killed) {
      backendProcess.kill('SIGTERM');
    }
  };
  const stop = createShutdown({ server, stopStatic: stopChildren });
  /** `signal` for a deploy or Ctrl+C; `failure` for a crash or a dead child. */
  const shutdown = (kind = 'signal') => {
    shuttingDown = true;
    stop(kind);
  };
  process.once('SIGINT', () => shutdown('signal'));
  process.once('SIGTERM', () => shutdown('signal'));
  // Without a listener a missing `serve` binary is an uncaught 'error' event.
  staticServer.once('error', (error) => {
    console.error(`[static] serve failed to start: ${error.message}`);
    process.exitCode = 1;
    shutdown('failure');
  });
  staticServer.once('exit', (code) => {
    // Our own SIGTERM at the end of a shutdown is a clean stop, not a crash.
    if (shuttingDown) return;
    if (code !== 0) process.exitCode = code ?? 1;
    shutdown('failure');
  });
  if (backendProcess) {
    backendProcess.once('error', (error) => {
      console.error(`[backend] failed to start: ${error.message}`);
      process.exitCode = 1;
      shutdown('failure');
    });
    backendProcess.once('exit', (code) => {
      if (shuttingDown) return;
      console.error(`[backend] exited unexpectedly with code ${code ?? 'null'}`);
      if (code !== 0) process.exitCode = code ?? 1;
      shutdown('failure');
    });
  }
  server.listen(publicPort, config.bindAddress);
  return { server, staticServer, backend: backendProcess, shutdown };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { shutdown } = startProductionServer();
  // A crash must end the container non-zero so the platform restarts it, not
  // leave a half-working process serving 502s. Only the error itself is logged.
  // The failure shutdown drains briefly and then forces the exit.
  const crash = (kind) => (error) => {
    const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
    console.error(`[process] ${kind}: ${detail}`);
    process.exitCode = 1;
    shutdown('failure');
  };
  process.once('uncaughtException', crash('uncaughtException'));
  process.once('unhandledRejection', crash('unhandledRejection'));
}
