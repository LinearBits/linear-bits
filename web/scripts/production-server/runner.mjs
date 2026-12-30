/**
 * The same-origin code runner proxy: `/__runner/api/v2/execute` in front of the
 * Piston sandbox, its single-use run tokens, and the configuration status route.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { resolveClientIp } from './clientIp.mjs';
import { runnerSessionSecret, runtimeEnv } from './config.mjs';
import {
  PISTON_RUNTIME_VERSIONS,
  pistonRuntimeVersion,
  sandboxConcurrency,
} from './sandboxPolicy.mjs';
import { sendText } from './http.mjs';
import { createRedisClient } from './redisClient.mjs';
import { staticSecurityHeaders } from './securityHeaders.mjs';
import {
  boundedInteger,
  byteLength,
  createRateLimiter,
  normalizeOrigin,
  resolveRunnerEndpoint,
  sourceFileName,
} from './shared.mjs';

export const RUNNER_ROUTE = '/__runner/api/v2/execute';
export const RUNNER_STATUS_ROUTE = '/__runner/status';
export const RUNNER_TOKEN_ROUTE = '/__runner/token';
const RUNNER_TOKEN_TTL_MS = 5 * 60 * 1000;
const LANGUAGE_ALIASES = Object.freeze({
  go: 'go',
  golang: 'go',
  py: 'python',
  python: 'python',
  python3: 'python',
  java: 'java',
  ts: 'typescript',
  typescript: 'typescript',
});
export const RUNNER_POLICY = Object.freeze({
  requestBytes: 96 * 1024,
  codeBytes: 64 * 1024,
  stdinBytes: 16 * 1024,
  responseBytes: 256 * 1024,
  upstreamTimeoutMs: 15_000,
  compileTimeoutMs: 8_000,
  runTimeoutMs: 3_000,
  compileMemoryBytes: 512 * 1024 * 1024,
  runMemoryBytes: 128 * 1024 * 1024,
  // Per-client-IP window. This endpoint has no session of its own (the app
  // session cookie is host-only on the API origin) and proxies to a privileged
  // Piston sandbox, so it needs its own limiter independent of the global
  // concurrency cap, plus a service-wide ceiling one botnet cannot walk past.
  rateLimitWindowMs: 60_000,
  rateLimitMax: 15,
  rateLimitGlobalMax: 120,
});

/**
 * Client IP used to key the runner rate limits. Mirrors the Go
 * `shared/clientip.From` contract. Production actually chains TWO appending
 * proxies — a Cloudflare Worker's own outbound fetch, then Railway's own
 * ingress in front of the container — so the rightmost X-Forwarded-For hop
 * resolves to the Worker's egress address, not the end user; every IP-keyed
 * rate limit would collapse onto that one shared bucket. Cloudflare sets
 * CF-Connecting-IP at its edge from the real client's socket. The public
 * Railway origin is still directly reachable, though, so that header is used
 * only when the Worker also supplies the shared EDGE_PROXY_SECRET. Otherwise
 * the safe rightmost X-Forwarded-For hop (or socket peer) wins.
 */
export function clientIp(request, env = runtimeEnv()) {
  return resolveClientIp(request, env);
}

class HttpError extends Error {
  constructor(status, message, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export { runnerSessionSecret };

export function mintRunnerToken(secret, now = Date.now()) {
  const exp = now + RUNNER_TOKEN_TTL_MS;
  const nonce = randomBytes(8).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = createHmac('sha256', secret).update(payload).digest('hex');
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export function verifyRunnerToken(secret, token, now = Date.now()) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return false;
  const [expRaw, nonce, sig] = parts;
  const exp = Number(expRaw);
  // Exactly one SHA-256 digest: Buffer.from(hex) silently drops a trailing odd
  // nibble, so a looser pattern accepted `<sig>0` as the same token.
  if (!Number.isFinite(exp) || exp < now || !nonce || !/^[0-9a-f]{64}$/i.test(sig)) return false;
  const expected = createHmac('sha256', secret).update(`${expRaw}.${nonce}`).digest('hex');
  try {
    return timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

/**
 * One token, one run.
 *
 * The API charges a learn token per execution and mints a token carrying that
 * attempt's nonce. Without consumption the token would stay valid for its whole
 * 5-minute life, so a single purchase would buy every run a learner could click
 * in five minutes — which is the meter, gone.
 *
 * In-process, like the rate limiters above: this proxy is a single instance in
 * front of a single sandbox. A restart would forget what was spent, so tokens
 * are also bound to this process's life: one minted before it booted (its exp
 * minus the fixed TTL) is refused, which closes the replay-after-restart window
 * without a shared store. Running more than one replica would reopen a
 * once-per-replica replay inside the 5-minute TTL; the API ledger stays the
 * record of what was charged.
 */
export function createRunTokenConsumer({
  now = () => Date.now(),
  ttlMs = RUNNER_TOKEN_TTL_MS,
  bootGraceMs = 2_000,
} = {}) {
  const spent = new Map();
  const bootedAt = now();
  const consume = function consume(nonce, expiresAtMs) {
    const at = now();
    // Clocks differ between the API host and this one by a second or two.
    if (expiresAtMs - ttlMs < bootedAt - bootGraceMs) return false;
    // Sweep opportunistically. Entries are only ever added on a successful
    // verify, so this stays proportional to real run volume.
    if (spent.size > 4096) {
      for (const [key, exp] of spent) if (exp < at) spent.delete(key);
    }
    const existing = spent.get(nonce);
    // verifyRunnerToken still accepts a token at exactly its expiry, so the entry
    // has to outlive that millisecond too.
    if (existing !== undefined && existing >= at) return false;
    spent.set(nonce, expiresAtMs);
    return true;
  };
  /**
   * Hand a nonce back when the sandbox never ran it.
   *
   * The token has to be spent BEFORE the upstream call — two requests holding
   * one token must not both reach the sandbox — but that means an upstream
   * timeout or 5xx burns something the API already charged for. Releasing it
   * makes a retry with the same token free, which is the only honest answer
   * when the failure was ours.
   */
  consume.release = function release(nonce) {
    spent.delete(nonce);
  };
  return consume;
}

/**
 * One UTC day's worth of sandbox runs, counted in-process.
 *
 * The API enforces the real ceilings (CODE_RUN_DAILY_GLOBAL_MAX, per account)
 * before it mints a token; this is the proxy's own backstop for the case the
 * API is bypassed or a mint is replayed across proxy replicas. In-process,
 * like the rate limiters: one proxy, one sandbox. Resets when the UTC date
 * changes, so no timer and nothing to persist.
 */
export function createDailyRunCounter({ max, now = () => Date.now() } = {}) {
  const limit = boundedInteger(max, 5000, 0, 10_000_000);
  let day = '';
  let count = 0;
  const roll = () => {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      count = 0;
    }
  };
  return {
    /** Admit one run, or report the ceiling and when it resets. */
    take() {
      roll();
      if (limit > 0 && count >= limit) {
        const resetsAt = new Date(`${day}T00:00:00.000Z`);
        resetsAt.setUTCDate(resetsAt.getUTCDate() + 1);
        return { allowed: false, count, limit, resetsAt: resetsAt.toISOString() };
      }
      count += 1;
      return { allowed: true, count, limit, resetsAt: '' };
    },
    /** Hand a slot back when the sandbox never ran (same rule as the token). */
    release() {
      roll();
      if (count > 0) count -= 1;
    },
    snapshot() {
      roll();
      return { day, count, limit };
    },
  };
}

/** The `exp.nonce` half of a token, for single-use bookkeeping. */
export function runnerTokenParts(token) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return null;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || !parts[1]) return null;
  return { exp, nonce: parts[1] };
}

/** Operator-facing wording for each `resolveRunnerEndpoint` problem. */
const RUNNER_ENDPOINT_PROBLEMS = Object.freeze({
  'missing-url':
    'Code runner is not configured. Set CODE_RUNNER_URL to a sandboxed Piston /api/v2 endpoint (make piston-linode-deploy wires it).',
  'invalid-url': 'CODE_RUNNER_URL is not a valid URL.',
  'insecure-url': 'CODE_RUNNER_URL must use HTTPS (HTTP is allowed only for a loopback runner).',
  'missing-auth-token': 'CODE_RUNNER_AUTH_TOKEN is required outside a local loopback preview.',
});

export function codeRunnerEndpoint(env = runtimeEnv()) {
  const { url, problem } = resolveRunnerEndpoint(env);
  if (problem) throw new HttpError(503, RUNNER_ENDPOINT_PROBLEMS[problem], problem);
  return url;
}

/**
 * Machine-readable configuration state for the runner proxy. Never includes the
 * bearer token — only whether one is present.
 */
export function codeRunnerConfigStatus(env = runtimeEnv()) {
  const hasAuthToken = Boolean(env.CODE_RUNNER_AUTH_TOKEN?.trim());
  const hasSessionSecret = Boolean(runnerSessionSecret(env));
  try {
    const endpoint = codeRunnerEndpoint(env);
    if (!hasSessionSecret) {
      throw new HttpError(
        503,
        'RUNNER_SESSION_SECRET is required when the code runner proxy is armed.',
        'missing-session-secret',
      );
    }
    return {
      configured: true,
      status: 'ok',
      detail: `Proxying to ${endpoint.origin}${endpoint.pathname}.`,
      hasAuthToken,
      hasSessionSecret,
    };
  } catch (error) {
    return {
      configured: false,
      status: error instanceof HttpError ? error.code : 'error',
      detail: error instanceof Error ? error.message : String(error),
      hasAuthToken,
      hasSessionSecret,
    };
  }
}

/**
 * Ask the sandbox itself whether it is up: GET /api/v2/runtimes with the same
 * bearer the execute calls carry, and check every pinned runtime is installed.
 * Configuration alone said "ok" while Piston was down or had lost a runtime.
 * Never throws; never includes the upstream host or token in its answer.
 */
export async function probePistonRuntimes(env = runtimeEnv(), fetchImpl = globalThis.fetch) {
  let url;
  try {
    url = new URL(codeRunnerEndpoint(env));
  } catch (error) {
    return { reachable: false, status: error instanceof HttpError ? error.code : 'unconfigured' };
  }
  url.pathname = url.pathname.replace(/\/execute$/, '/runtimes');
  const headers = { Accept: 'application/json' };
  const authToken = env.CODE_RUNNER_AUTH_TOKEN?.trim();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    const response = await fetchImpl(url, { headers, signal: controller.signal });
    if (!response.ok) return { reachable: false, status: `http-${response.status}` };
    const runtimes = JSON.parse(await readLimitedResponse(response, 64 * 1024));
    if (!Array.isArray(runtimes)) return { reachable: false, status: 'runtimes-malformed' };
    const installed = new Set(
      runtimes.map((runtime) => `${runtime?.language}@${runtime?.version}`),
    );
    const missing = Object.entries(PISTON_RUNTIME_VERSIONS)
      .filter(([language, version]) => !installed.has(`${language}@${version}`))
      .map(([language, version]) => `${language}@${version}`);
    return missing.length
      ? { reachable: true, status: 'runtime-missing', missing }
      : { reachable: true, status: 'ok' };
  } catch (error) {
    return {
      reachable: false,
      status: error instanceof Error && error.name === 'AbortError' ? 'timeout' : 'unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeExecutionRequest(payload, policy = RUNNER_POLICY, env = {}) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }

  const record = payload;
  const suppliedLanguage =
    typeof record.language === 'string' ? record.language.trim().toLowerCase() : '';
  // Own keys only: `constructor` and `__proto__` are truthy on the frozen table
  // too, and such a name sailed through to a sandbox call that spent the token.
  const language = Object.hasOwn(LANGUAGE_ALIASES, suppliedLanguage)
    ? LANGUAGE_ALIASES[suppliedLanguage]
    : undefined;
  if (!language) {
    throw new HttpError(400, 'Supported runner languages are Go, Python, Java, and TypeScript.');
  }

  if (!Array.isArray(record.files) || record.files.length !== 1) {
    throw new HttpError(400, 'Exactly one source file is required.');
  }
  const sourceFile = record.files[0];
  const source = sourceFile?.content;
  if (typeof source !== 'string' || source.trim() === '') {
    throw new HttpError(400, 'Source code is required.');
  }
  if (byteLength(source) > policy.codeBytes) {
    throw new HttpError(413, `Source code exceeds the ${policy.codeBytes}-byte limit.`);
  }

  const stdin = record.stdin ?? '';
  if (typeof stdin !== 'string') {
    throw new HttpError(400, 'stdin must be a string.');
  }
  if (byteLength(stdin) > policy.stdinBytes) {
    throw new HttpError(413, `stdin exceeds the ${policy.stdinBytes}-byte limit.`);
  }

  return {
    language,
    version: pistonRuntimeVersion(language, env),
    files: [
      {
        name: sourceFileName(
          language,
          source,
          typeof sourceFile?.name === 'string' ? sourceFile.name.trim() : '',
        ),
        content: source,
      },
    ],
    stdin,
    args: [],
    compile_timeout: policy.compileTimeoutMs,
    compile_cpu_time: policy.compileTimeoutMs,
    run_timeout: policy.runTimeoutMs,
    run_cpu_time: policy.runTimeoutMs,
    compile_memory_limit: policy.compileMemoryBytes,
    run_memory_limit: policy.runMemoryBytes,
  };
}

async function readRequestBody(request, limit) {
  const declaredLength = Number(request.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    throw new HttpError(413, `Request exceeds the ${limit}-byte limit.`);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) {
      throw new HttpError(413, `Request exceeds the ${limit}-byte limit.`);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readLimitedResponse(response, limit) {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    throw new HttpError(502, 'Code runner response exceeded the output limit.');
  }
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel('output limit exceeded').catch(() => undefined);
      throw new HttpError(502, 'Code runner response exceeded the output limit.');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/**
 * The Learn session cookie is host-only on the API origin, so this static
 * server cannot verify a user. Requiring a browser-set Origin that matches the
 * host we were reached on is the strongest check available here: it blocks
 * every cross-site page from spending the sandbox on its visitors' behalf.
 *
 * Allowlisted origins are additive with the Host match: Cloudflare → Railway
 * often rewrites Host to `*.up.railway.app` while the browser Origin stays on
 * the custom domain (`VITE_PUBLIC_APP_URL` / `RUNNER_ALLOWED_ORIGINS`).
 */
export function isSameOriginRunnerRequest(request, allowedOrigins = new Set()) {
  const fetchSite = String(request.headers?.['sec-fetch-site'] ?? '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin') return false;
  const origin = normalizeOrigin(request.headers?.origin);
  if (!origin) return false;
  if (allowedOrigins.has(origin)) return true;
  const host = String(request.headers?.host ?? '')
    .trim()
    .toLowerCase();
  if (!host) return false;
  return new URL(origin).host === host;
}

/**
 * True when this server may mint run tokens itself.
 *
 * Off by default, and that default is the meter. Running code costs a learn
 * token, and the API charges for one before it mints — but this server is
 * same-origin with the app and cannot see a session, so a minting route here is
 * an unauthenticated endpoint that hands out unlimited free runs to anyone who
 * can load the page. Every token now comes from the API
 * (POST /api/learning/run-token); see run_token_api.go.
 *
 * The escape hatch exists for one case: a local runner with no API in front of
 * it. Setting it in production reopens the bypass.
 */
export function localRunnerMintAllowed(env = runtimeEnv()) {
  return String(env.RUNNER_LOCAL_TOKEN_MINT ?? '').trim() === 'true';
}

export function createRunnerTokenHandler({ env = runtimeEnv() } = {}) {
  const requireSameOrigin = env.RUNNER_REQUIRE_SAME_ORIGIN !== 'false';
  const allowedOrigins = runnerAllowedOrigins(env);
  const mintAllowed = localRunnerMintAllowed(env);
  return function handleRunnerToken(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendText(response, 405, 'Method not allowed.', env);
      return;
    }
    if (!mintAllowed) {
      // 410, not 404: a stale client that still knows this route should learn
      // the route is gone rather than retry it as a transient miss.
      sendText(
        response,
        410,
        'Run tokens are issued by the API (POST /api/learning/run-token), not by this server.',
        env,
      );
      return;
    }
    if (requireSameOrigin && !isSameOriginRunnerRequest(request, allowedOrigins)) {
      sendText(
        response,
        403,
        'The code runner only accepts same-origin requests from the app.',
        env,
      );
      return;
    }
    const secret = runnerSessionSecret(env);
    if (!secret) {
      sendText(response, 503, 'Run tokens are not configured.', env);
      return;
    }
    const minted = mintRunnerToken(secret);
    response.writeHead(200, {
      ...staticSecurityHeaders(env),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(JSON.stringify(minted));
  };
}

/** Origins allowed besides a literal Host match (custom domains behind a CDN). */
export function runnerAllowedOrigins(env = runtimeEnv()) {
  const allowed = new Set(
    String(env.RUNNER_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map(normalizeOrigin)
      .filter(Boolean),
  );
  const publicApp = normalizeOrigin(env.VITE_PUBLIC_APP_URL);
  if (publicApp) allowed.add(publicApp);
  return allowed;
}

/**
 * An upstream Retry-After worth passing on: delta-seconds (capped at a day) or
 * an HTTP date. Anything else is dropped rather than relayed as-is.
 */
export function relayableRetryAfter(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (/^\d{1,9}$/.test(raw)) return String(Math.min(Number(raw), 86_400));
  if (
    raw.length <= 64 &&
    /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(raw)
  ) {
    return Number.isNaN(Date.parse(raw)) ? '' : raw;
  }
  return '';
}

export function createSharedRunTokenConsumer({
  redisClient = null,
  fallback = createRunTokenConsumer(),
  ttlMs = RUNNER_TOKEN_TTL_MS,
} = {}) {
  if (!redisClient) return fallback;
  const consume = async function consumeShared(nonce, expiresAtMs) {
    const remaining = Math.max(1000, Math.min(ttlMs, expiresAtMs - Date.now() + 1000));
    try {
      const reply = await redisClient.command(
        'SET',
        `lb:run-tok:${nonce}`,
        '1',
        'NX',
        'PX',
        String(remaining),
      );
      return reply === 'OK';
    } catch {
      return fallback(nonce, expiresAtMs);
    }
  };
  consume.release = (nonce) => {
    fallback.release?.(nonce);
    void redisClient.command('DEL', `lb:run-tok:${nonce}`).catch(() => {});
  };
  return consume;
}

export function createSharedDailyRunCounter({
  redisClient = null,
  max,
  now = () => Date.now(),
  fallback = createDailyRunCounter({ max, now }),
} = {}) {
  if (!redisClient) return fallback;
  const limit = boundedInteger(max, 5000, 0, 10_000_000);
  const currentDay = () => new Date(now()).toISOString().slice(0, 10);
  const dayKey = (d) => `lb:run-daily:${d}`;
  return {
    async take() {
      const day = currentDay();
      try {
        const count = Number(await redisClient.command('INCR', dayKey(day)));
        if (count === 1) {
          void redisClient.command('PEXPIRE', dayKey(day), String(48 * 3_600_000)).catch(() => {});
        }
        if (limit > 0 && count > limit) {
          const resetsAt = new Date(`${day}T00:00:00.000Z`);
          resetsAt.setUTCDate(resetsAt.getUTCDate() + 1);
          void redisClient.command('DECR', dayKey(day)).catch(() => {});
          return { allowed: false, count: count - 1, limit, resetsAt: resetsAt.toISOString() };
        }
        return { allowed: true, count, limit, resetsAt: '' };
      } catch {
        return fallback.take();
      }
    },
    release() {
      fallback.release();
      const day = currentDay();
      void redisClient.command('DECR', dayKey(day)).catch(() => {});
    },
    snapshot() {
      return fallback.snapshot();
    },
  };
}

export function createCodeRunnerHandler({
  env = runtimeEnv(),
  fetchImpl = globalThis.fetch,
  policy = RUNNER_POLICY,
  concurrencyGate,
  redisClient = env.REDIS_URL ? createRedisClient(env.REDIS_URL) : null,
  consumeRunToken = createSharedRunTokenConsumer({ redisClient }),
  dailyRuns = createSharedDailyRunCounter({ redisClient, max: env.CODE_RUNNER_DAILY_MAX }),
} = {}) {
  const maxConcurrent = sandboxConcurrency(env);
  const queueWaitMs = boundedInteger(env.CODE_RUNNER_QUEUE_WAIT_MS, 3_000, 0, 30_000);
  const rateLimitMax = boundedInteger(env.CODE_RUNNER_RATE_LIMIT_MAX, policy.rateLimitMax, 1, 1000);
  const rateLimitGlobalMax = boundedInteger(
    env.CODE_RUNNER_RATE_LIMIT_GLOBAL_MAX,
    policy.rateLimitGlobalMax,
    1,
    100_000,
  );
  const rateLimitWindowMs = boundedInteger(
    env.CODE_RUNNER_RATE_LIMIT_WINDOW_MS,
    policy.rateLimitWindowMs,
    1_000,
    3_600_000,
  );
  const rateLimit = createRateLimiter({ windowMs: rateLimitWindowMs, max: rateLimitMax });
  const globalRateLimit = createRateLimiter({
    windowMs: rateLimitWindowMs,
    max: rateLimitGlobalMax,
  });
  // Fail CLOSED. The old default only enabled the check when RAILWAY_ENVIRONMENT
  // or NODE_ENV=production happened to be set, so the very same image run
  // anywhere else served an unauthenticated proxy to a privileged sandbox. An
  // operator who genuinely needs it off must say so explicitly.
  const requireSameOrigin = env.RUNNER_REQUIRE_SAME_ORIGIN !== 'false';
  const allowedOrigins = runnerAllowedOrigins(env);
  let activeRuns = 0;

  return async function handleCodeRunner(request, response) {
    /** Set once the presented token verifies; spent after the gates below. */
    let tokenParts = null;
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendText(response, 405, 'Method not allowed.', env);
      return;
    }
    if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
      sendText(response, 415, 'Content-Type must be application/json.', env);
      return;
    }
    if (requireSameOrigin && !isSameOriginRunnerRequest(request, allowedOrigins)) {
      sendText(
        response,
        403,
        'The code runner only accepts same-origin requests from the app.',
        env,
      );
      return;
    }
    const sessionSecret = runnerSessionSecret(env);
    if (!env.CODE_RUNNER_URL?.trim()) {
      sendText(response, 503, RUNNER_ENDPOINT_PROBLEMS['missing-url'], env);
      return;
    }
    if (env.CODE_RUNNER_URL?.trim()) {
      if (!sessionSecret) {
        sendText(
          response,
          503,
          'RUNNER_SESSION_SECRET is required when the code runner proxy is armed.',
          env,
        );
        return;
      }
      const presented = String(request.headers['x-run-token'] ?? '').trim();
      if (!verifyRunnerToken(sessionSecret, presented)) {
        sendText(response, 401, 'A short-lived run token is required.', env);
        return;
      }
      tokenParts = runnerTokenParts(presented);
      if (!tokenParts) {
        sendText(response, 401, 'A short-lived run token is required.', env);
        return;
      }
    }
    // The token is SPENT below, after the gates — never here. The API charged a
    // learn token to mint it, so burning it on a 429 would take payment for a
    // run this server then refused to make, and the retry the 429 asks for
    // would have to be paid for all over again.
    const { limited, retryAfterMs } = rateLimit(clientIp(request, env));
    if (limited) {
      response.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
      sendText(response, 429, 'Too many run requests from this client. Try again shortly.', env);
      return;
    }
    const overall = globalRateLimit('all');
    if (overall.limited) {
      response.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil(overall.retryAfterMs / 1000))),
      );
      sendText(response, 429, 'The code runner is saturated right now. Try again shortly.', env);
      return;
    }
    // Read and validate the body BEFORE taking a slot. A client that dribbled
    // its upload used to hold a per-handler slot and the shared sandbox gate
    // for the whole request timeout, so six such connections made every other
    // learner's run answer 429 without a byte reaching the sandbox. The judge
    // route already reads first (handleJudge); this matches it.
    let execution;
    try {
      const rawBody = await readRequestBody(request, policy.requestBytes);
      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        throw new HttpError(400, 'Request body must contain valid JSON.');
      }
      execution = normalizeExecutionRequest(payload, policy, env);
    } catch (error) {
      if (error instanceof HttpError) {
        sendText(response, error.status, error.message, env);
      } else {
        sendText(response, 400, 'The request body could not be read.', env);
      }
      return;
    }
    if (activeRuns >= maxConcurrent) {
      response.setHeader('Retry-After', '2');
      sendText(response, 429, 'The code runner is busy. Try again in a moment.', env);
      return;
    }
    // A short FIFO wait for the sandbox, shared with the judge, before "busy".
    const releaseShared = !concurrencyGate
      ? () => {}
      : typeof concurrencyGate.acquire === 'function'
        ? await concurrencyGate.acquire({ waitMs: queueWaitMs })
        : concurrencyGate.tryAcquire();
    if (!releaseShared) {
      response.setHeader('Retry-After', '2');
      sendText(response, 429, 'The sandbox is busy. Try again in a moment.', env);
      return;
    }

    // Past every gate, so this run is really happening: spend the token now.
    // Before the upstream call rather than after, because two requests holding
    // one token must not both reach the sandbox — that is the burst the single
    // -use rule exists to stop.
    if (tokenParts && !(await consumeRunToken(tokenParts.nonce, tokenParts.exp))) {
      releaseShared();
      // The signature was good, so this is a replay of a token already spent.
      // 409 rather than 401: nothing is wrong with the caller's credentials,
      // they are trying to run twice on one purchase.
      sendText(response, 409, 'This run token was already used. Start a new run.', env);
      return;
    }
    // The day's ceiling, checked last so a refused run costs nothing: the
    // token above is handed back, and the API's own ceiling (which answered
    // first) is the one the learner normally meets.
    const admission = await dailyRuns.take();
    if (!admission.allowed) {
      if (tokenParts) consumeRunToken.release?.(tokenParts.nonce);
      releaseShared();
      const resetSeconds = Math.max(
        1,
        Math.ceil((Date.parse(admission.resetsAt) - Date.now()) / 1000),
      );
      response.setHeader('Retry-After', String(resetSeconds));
      response.setHeader('X-Runner-Status', 'daily-ceiling');
      sendText(
        response,
        429,
        'The sandbox has reached its daily run ceiling. It resets at midnight UTC.',
        env,
      );
      return;
    }

    // A 5xx whose body then overruns the output cap reaches both release sites
    // below; handing the slot back twice let the day's count drift under the
    // runs the sandbox actually made.
    let runReleased = false;
    // Set once the sandbox answers below 500: it executed the code, so the run
    // is charged even if relaying its answer fails afterwards (an output past
    // the cap, a client that hung up mid-body). Handing the token back there
    // made an oversized-output retry free although the sandbox ran.
    let sandboxRan = false;
    const releaseRun = () => {
      if (runReleased) return;
      runReleased = true;
      if (tokenParts) consumeRunToken.release?.(tokenParts.nonce);
      dailyRuns.release();
    };

    activeRuns += 1;
    const controller = new AbortController();
    let clientDisconnected = false;
    const abortForClientDisconnect = () => {
      // A stopped/superseded browser run closes its response socket. Letting the
      // upstream sandbox continue would hold a concurrency slot until its 15s
      // deadline and turn a few quick Stop clicks into a service-wide 429.
      if (response.writableFinished) return;
      clientDisconnected = true;
      controller.abort();
    };
    request.once('aborted', abortForClientDisconnect);
    response.once('close', abortForClientDisconnect);
    const timeout = setTimeout(() => controller.abort(), policy.upstreamTimeoutMs);
    try {
      const endpoint = codeRunnerEndpoint(env);
      const headers = { 'Content-Type': 'application/json' };
      const authToken = env.CODE_RUNNER_AUTH_TOKEN?.trim();
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const upstream = await fetchImpl(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(execution),
        signal: controller.signal,
      });
      // Only a 2xx means the sandbox executed the code. Every request reaching
      // here was already validated above, so a 4xx is the sandbox or its gateway
      // refusing before running anything (a runtime Piston does not have, a stale
      // CODE_RUNNER_AUTH_TOKEN, the gateway's own rate limit), and a 5xx is our
      // failure too. Either way the token goes back on the shelf and the retry
      // the learner is told to make is free instead of a 409.
      if (upstream.ok) sandboxRan = true;
      else releaseRun();
      const body = await readLimitedResponse(upstream, policy.responseBytes);
      if (upstream.status >= 400 && upstream.status < 500 && upstream.status !== 429) {
        // Relaying the gateway's 401/403 would read as the learner's own sign-in
        // failing, and its body is not theirs to see.
        sendText(response, 502, 'The sandboxed code runner refused this run. Try again.', env);
        return;
      }
      const relayed = {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      };
      // A rate-limited gateway says when to come back; dropping that left
      // clients guessing, unlike this hub's own 429s.
      if (upstream.status === 429) {
        const retryAfter = relayableRetryAfter(upstream.headers.get('retry-after'));
        if (retryAfter) relayed['Retry-After'] = retryAfter;
      }
      response.writeHead(upstream.status, relayed);
      response.end(body);
    } catch (error) {
      // Never refund the single-use run token or daily slot when the caller
      // disconnected or timed out after dispatch: Piston does not cancel
      // in-flight executions on client abort, so refunding would allow token
      // replay and quota bypass. Only deterministic pre-execution errors refund.
      const isAbort = error instanceof Error && error.name === 'AbortError';
      if (!sandboxRan && !clientDisconnected && !isAbort) releaseRun();
      // The peer is gone, so there is nowhere to send an error response. More
      // importantly, this path still reaches finally and releases activeRuns.
      if (clientDisconnected) return;
      if (error instanceof Error && error.name === 'AbortError') {
        sendText(response, 504, `Code runner timed out after ${policy.upstreamTimeoutMs}ms.`, env);
      } else if (error instanceof HttpError) {
        if (error.status === 503) {
          // Distinguish "deploy never wired the sandbox" from "sandbox is down".
          response.setHeader('X-Runner-Status', error.code);
          sendText(
            response,
            503,
            `${error.message}\nDiagnose with GET ${RUNNER_STATUS_ROUTE} (runner status: ${error.code}).`,
            env,
          );
          return;
        }
        sendText(response, error.status, error.message, env);
      } else {
        sendText(response, 502, 'The sandboxed code runner is unreachable.', env);
      }
    } finally {
      clearTimeout(timeout);
      request.off('aborted', abortForClientDisconnect);
      response.off('close', abortForClientDisconnect);
      activeRuns -= 1;
      releaseShared();
    }
  };
}
