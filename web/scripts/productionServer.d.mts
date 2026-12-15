import type { IncomingMessage, Server, ServerOptions, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import type { ChildProcess } from 'node:child_process';

export interface RunnerPolicy {
  requestBytes: number;
  codeBytes: number;
  stdinBytes: number;
  responseBytes: number;
  upstreamTimeoutMs: number;
  compileTimeoutMs: number;
  runTimeoutMs: number;
  compileMemoryBytes: number;
  runMemoryBytes: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
}

export const RUNNER_ROUTE: string;
export const RUNNER_STATUS_ROUTE: string;
export const RUNNER_TOKEN_ROUTE: string;
export function codeRunnerDisabled(env?: NodeJS.ProcessEnv): boolean;
export function runnerSessionSecret(env?: NodeJS.ProcessEnv): string;
export function mintRunnerToken(secret: string, now?: number): { token: string; expiresAt: string };
export function verifyRunnerToken(secret: string, token: string, now?: number): boolean;
/**
 * The `exp` and `nonce` halves of a token, for single-use bookkeeping. Null when
 * the token is not in `exp.nonce.hmac` shape.
 */
export function runnerTokenParts(token: string): { exp: number; nonce: string } | null;
/**
 * A nonce ledger. Returns false for a nonce already spent, which is what stops
 * one paid token from buying every run a learner can click inside its TTL.
 */
export function createRunTokenConsumer(options?: { now?: () => number }): ((
  nonce: string,
  expiresAtMs: number,
) => boolean) & {
  /** Hand a nonce back when the sandbox never ran it, so a retry is free. */
  release: (nonce: string) => void;
};
/**
 * Whether this server may mint run tokens itself (`RUNNER_LOCAL_TOKEN_MINT`).
 * Off by default: it has no session, so a mint here is free sandbox time for
 * anyone who can load the page.
 */
export function localRunnerMintAllowed(env?: NodeJS.ProcessEnv): boolean;
export function createRunnerTokenHandler(options?: {
  env?: NodeJS.ProcessEnv;
}): (request: IncomingMessage, response: ServerResponse) => void;
export const RUNNER_POLICY: Readonly<RunnerPolicy>;
export function codeRunnerEndpoint(env?: NodeJS.ProcessEnv): URL;
/** Machine-readable runner proxy config; never includes the bearer token. */
export function codeRunnerConfigStatus(env?: NodeJS.ProcessEnv): {
  configured: boolean;
  status: string;
  detail: string;
  hasAuthToken: boolean;
  hasSessionSecret: boolean;
};
/**
 * Rate-limit key for a request. Uses the rightmost X-Forwarded-For hop only
 * when TRUST_PROXY_HEADERS is set, otherwise the raw socket address.
 */
export function clientIp(request: IncomingMessage, env?: NodeJS.ProcessEnv): string;
export interface RateLimiter {
  (key: string): { limited: boolean; retryAfterMs?: number };
  /** Live bucket count; expired windows are swept once per window. */
  readonly size: number;
}
export function createRateLimiter(options: { windowMs: number; max: number }): RateLimiter;
export function normalizeExecutionRequest(
  payload: unknown,
  policy?: RunnerPolicy,
): Record<string, unknown>;
export function readLimitedResponse(response: Response, limit: number): Promise<Buffer>;
/** True when Origin is allowlisted or matches the request Host. */
export function isSameOriginRunnerRequest(
  request: IncomingMessage,
  allowedOrigins?: Set<string>,
): boolean;
/** `RUNNER_ALLOWED_ORIGINS` plus `VITE_PUBLIC_APP_URL` when set. */
export function runnerAllowedOrigins(env?: NodeJS.ProcessEnv): Set<string>;
export function createCodeRunnerHandler(options?: {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  policy?: RunnerPolicy;
  /** Sandbox slots shared with the trusted judge; null = busy (after a bounded FIFO wait). */
  concurrencyGate?: {
    tryAcquire: () => (() => void) | null;
    acquire?: (options: { waitMs?: number; signal?: AbortSignal }) => Promise<(() => void) | null>;
  };
  /** Overridable so a test can drive the single-use rule deterministically. */
  consumeRunToken?: (nonce: string, expiresAtMs: number) => boolean;
}): (request: IncomingMessage, response: ServerResponse) => Promise<void>;
/** True when a missing path should rewrite to index.html (never /assets/* or /api/*). */
export function shouldSpaFallback(pathname: string): boolean;
/**
 * Paths vercel `serve` rewrites via cleanUrls. Must return a non-redirected 200
 * shell so Workbox navigateFallback can satisfy redirect mode "manual".
 */
export function isSpaShellCleanUrlPath(pathname: string): boolean;
/** 200 for known SPA routes, 404 for unknown routes that still render the SPA not-found shell. */
export function spaFallbackStatus(pathname: string): 200 | 404;
/** Fixed-origin 308 for public HTTP and www requests; null for canonical HTTPS/internal hosts. */
export function canonicalRedirect(
  request: IncomingMessage,
  env?: NodeJS.ProcessEnv,
): { status: 308; location: string } | null;
/** The 301 target for a moved path (query kept), or null. GET/HEAD only. */
export function pathRedirect(
  request: { method?: string; url?: string },
  redirects?: ReadonlyMap<string, string>,
): string | null;
/** CSP for every static response; CSP_CONNECT_SRC / CONTENT_SECURITY_POLICY override it. */
export function contentSecurityPolicy(env?: NodeJS.ProcessEnv): string;
export function staticSecurityHeaders(env?: NodeJS.ProcessEnv): Record<string, string>;
/** True for sw.js / registerSW.js / workbox-*.js — must never be CDN-cached. */
export function isServiceWorkerScript(pathname: string): boolean;
/** True for vercel serve-handler directory listing HTML (not a real SPA shell). */
export function isServeDirectoryListing(body: Buffer): boolean;
/** Immutable for content-hashed bundles, no-cache for the shell and service worker. */
/** Content-hashed Vite output under /assets; public/ files with a hash-shaped tail do not match. */
export const HASHED_ASSET: RegExp;
export function cacheControlFor(pathname: string): string;
export function catalogUpstreamOrigin(
  env?: NodeJS.ProcessEnv,
  options?: { allowedPublicOrigin?: string },
): URL | null;
export function isCatalogProxyPath(pathname: string): boolean;
export function proxyCatalogRequest(
  request: IncomingMessage,
  response: ServerResponse,
  env?: NodeJS.ProcessEnv,
  options?: { onUpstreamMiss?: () => void; allowedPublicOrigin?: string },
): boolean;
export function relayShippedCatalog(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
  env?: NodeJS.ProcessEnv,
): void;
export function padApiUpstreamOrigin(env?: NodeJS.ProcessEnv): URL | null;
export function isPadApiProxyPath(pathname: string): boolean;
export function padApiUpstreamPath(pathname: string): string;
/**
 * Forward a same-origin Pad API request. The hub is the only hop pad can
 * authenticate, so a visitor's `X-Forwarded-For`, `Forwarded`, `X-Real-IP`,
 * `CF-Connecting-IP` and `X-LinearBits-*` headers are dropped and replaced by the
 * address the hub resolved (`X-Forwarded-For`) and, when `EDGE_PROXY_SECRET` is
 * set, `X-LinearBits-Edge-Secret`. Returns false when the request is not a pad path.
 */
export function proxyPadApiRequest(
  request: IncomingMessage,
  response: ServerResponse,
  env?: NodeJS.ProcessEnv,
  options?: { idleTimeoutMs?: number; connectTimeoutMs?: number },
): boolean;
/** How long the Pad API may stay silent on a proxied request; outlasts its WriteTimeout. */
export const PAD_API_UPSTREAM_IDLE_MS: number;
/** How long the hub waits for a TCP connection to the Pad API before answering 502. */
export const PAD_API_UPSTREAM_CONNECT_MS: number;
/** `/ws`, `/collab` and `/collab/…`: the only paths bridged as WebSockets. */
export function isPadApiUpgradePath(pathname: string): boolean;
/**
 * Bridges a WebSocket handshake to the Pad API with the same client-identity
 * rewrite as `proxyPadApiRequest`; `Origin` is forwarded unchanged. Any other
 * path is answered 404 and closed.
 */
export function proxyPadApiUpgrade(
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  env?: NodeJS.ProcessEnv,
): void;
export interface PublicServerTimeouts {
  /** Time to receive the request headers (slowloris bound). */
  headersMs: number;
  /** Time to receive the body of a request that is not proxied to the Pad API. */
  bodyMs: number;
  /** Time to receive the body of a Pad API request; the API's own ReadTimeout. */
  padApiBodyMs: number;
  keepAliveMs: number;
}
export const PUBLIC_SERVER_TIMEOUTS: Readonly<PublicServerTimeouts>;
export function withRequestBodyDeadline(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
  options?: { env?: NodeJS.ProcessEnv; bodyMs?: number },
): (request: IncomingMessage, response: ServerResponse) => void;
/** The listener production runs: body deadline, timeouts, and the WebSocket bridge. */
export function createPublicServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
  env?: NodeJS.ProcessEnv,
  timeouts?: Partial<PublicServerTimeouts>,
  serverOptions?: ServerOptions,
): Server;
export const SHUTDOWN_GRACE_MS: number;
/**
 * Stop accepting, give in-flight requests `graceMs`, then close every remaining
 * connection. Bridged WebSockets are closed at once.
 */
export function closePublicServer(server: Server, options?: { graceMs?: number }): Promise<void>;
export function proxyStaticRequest(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
  env?: NodeJS.ProcessEnv,
): void;
/**
 * The composed public request pipeline (canonical/login redirects, health
 * probes, runner routes, static proxy) that `startProductionServer` mounts.
 * Exported so tests can drive real requests through the real chain.
 */
export function createPublicRequestHandler(options: {
  env: NodeJS.ProcessEnv;
  staticPort: number;
  codeRunner: (request: IncomingMessage, response: ServerResponse) => unknown;
  runnerToken?: (request: IncomingMessage, response: ServerResponse) => unknown;
  trustedJudge: ((request: IncomingMessage, response: ServerResponse) => unknown) & {
    configurationStatus: () => unknown;
  };
}): (request: IncomingMessage, response: ServerResponse) => void;
/**
 * Production settings that decide whose address the per-IP limits see
 * (`TRUST_PROXY_HEADERS`, and `EDGE_PROXY_SECRET` when the Pad API is proxied).
 * Empty outside production. Warn-only: it must never feed `/readyz`.
 */
export function clientIpTrustWarnings(env?: NodeJS.ProcessEnv): string[];
/**
 * Arguments for the `serve` child. Request logging is always off because the
 * hub forwards the raw request target, and emailed token links carry secrets in it.
 */
export function staticServerArgs(staticPort: number, configPath?: string | null): string[];
export function startProductionServer(env?: NodeJS.ProcessEnv): {
  server: Server;
  staticServer: ChildProcess;
  shutdown: () => void;
};
