import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  randomUUID,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveClientIp } from './production-server/clientIp.mjs';
import {
  JUDGE_BUNDLE_SCHEMA_VERSION,
  hiddenBundlePath,
  mergeHiddenCases,
  normalizeContentVersion,
  readHiddenBundle,
} from './production-server/judgeArtifacts.mjs';

export { normalizeContentVersion };
import {
  classifyPistonStage,
  pistonRuntimeVersion,
  sandboxConcurrency,
} from './production-server/sandboxPolicy.mjs';
import { runtimeEnv } from './production-server/config.mjs';
import {
  boundedInteger,
  byteLength,
  createRateLimiter,
  normalizeOrigin,
  resolveRunnerEndpoint,
  sourceFileName,
} from './production-server/shared.mjs';

export const JUDGE_ROUTE = '/__runner/judge/v1';
export const JUDGE_POLICY = Object.freeze({
  policy: 'canonical-v2',
  requestBytes: 80 * 1024,
  sourceBytes: 64 * 1024,
  challengeBytes: 8 * 1024,
  // Piston returns stdout, stderr and their combined output, each up to
  // PISTON_OUTPUT_MAX_SIZE (256 KiB): read the whole upstream body. The judge
  // never relays it, so this is server memory, not a response size.
  responseBytes: 1280 * 1024,
  upstreamTimeoutMs: 18_000,
  compileTimeoutMs: 8_000,
  runTimeoutMs: 3_000,
  compileMemoryBytes: 512 * 1024 * 1024,
  runMemoryBytes: 128 * 1024 * 1024,
  challengeLifetimeSeconds: 300,
  resultLifetimeSeconds: 120,
  clockSkewSeconds: 30,
  rateLimitWindowMs: 60_000,
  rateLimitIpMax: 10,
  rateLimitProfileMax: 6,
  // Ceiling for the whole instance, not per caller. This was 60/minute, which
  // is a product ceiling rather than a safety valve: a hundred learners
  // submitting in the same minute meant forty correct solutions were refused,
  // and a refused solve mints no run_passed, so it earns no XP, no badge
  // progress and no certification credit. Abuse is already bounded per IP (10)
  // and per profile (6); the sandbox is already bounded by JUDGE_MAX_CONCURRENT.
  // This exists only to stop one instance stampeding the runner. Only requests
  // with a verified API challenge and inside both per-caller limits count
  // against it, so an anonymous client cannot spend it on everyone's behalf.
  rateLimitGlobalMax: 600,
});

/**
 * Slots on the sandbox host, handed out first come, first served.
 *
 * `tryAcquire` never waits and never jumps the queue. `acquire` waits in a
 * bounded FIFO for at most `waitMs`: a burst of submissions queues for a few
 * seconds instead of being told "busy" while a slot frees a moment later. A full
 * queue, an expired wait or an aborted caller resolves `null`.
 */
export function createSandboxConcurrencyGate(
  maxConcurrent,
  { defaultMaximum = 2, maxQueue = 32 } = {},
) {
  const maximum = boundedInteger(maxConcurrent, defaultMaximum, 1, 32);
  const queueLimit = boundedInteger(maxQueue, 32, 0, 1024);
  let active = 0;
  const waiters = [];
  const grant = () => {
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
      pump();
    };
  };
  function pump() {
    while (active < maximum && waiters.length > 0) waiters.shift().resolve(grant());
  }
  return {
    tryAcquire() {
      if (active >= maximum || waiters.length > 0) return null;
      return grant();
    },
    acquire({ waitMs = 0, signal } = {}) {
      const immediate = this.tryAcquire();
      if (immediate) return Promise.resolve(immediate);
      if (waitMs <= 0 || waiters.length >= queueLimit || signal?.aborted)
        return Promise.resolve(null);
      return new Promise((resolve) => {
        const waiter = {
          resolve(release) {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
            resolve(release);
          },
        };
        const leave = () => {
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          signal?.removeEventListener('abort', onAbort);
          resolve(null);
        };
        const onAbort = () => {
          clearTimeout(timer);
          leave();
        };
        const timer = setTimeout(leave, waitMs);
        signal?.addEventListener('abort', onAbort, { once: true });
        waiters.push(waiter);
      });
    },
    get active() {
      return active;
    },
    get queued() {
      return waiters.length;
    },
    get maximum() {
      return maximum;
    },
  };
}

class JudgeHttpError extends Error {
  constructor(status, code, message, retryable = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function publicKeyBytes(key) {
  const publicKey = key.type === 'public' ? key : createPublicKey(key);
  return publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
}

function rawEd25519Public(value, name) {
  const bytes = Buffer.from(String(value).trim(), 'base64');
  if (
    bytes.length !== 32 ||
    bytes.toString('base64').replace(/=+$/, '') !== String(value).trim().replace(/=+$/, '')
  ) {
    throw new Error(`${name} must be one canonical base64-encoded 32-byte Ed25519 public key.`);
  }
  return createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), bytes]),
    format: 'der',
    type: 'spki',
  });
}

function rawEd25519PrivateSeed(value, name) {
  const bytes = Buffer.from(String(value).trim(), 'base64');
  if (
    bytes.length !== 32 ||
    bytes.toString('base64').replace(/=+$/, '') !== String(value).trim().replace(/=+$/, '')
  ) {
    throw new Error(`${name} must be one canonical base64-encoded 32-byte Ed25519 private seed.`);
  }
  return createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), bytes]),
    format: 'der',
    type: 'pkcs8',
  });
}

function parsePublicKeyList(raw, name) {
  const entries = String(raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0 || entries.length > 8)
    throw new Error(`${name} must contain 1-8 kid:key entries.`);
  const seen = new Set();
  return new Map(
    entries.map((entry) => {
      const separator = entry.indexOf(':');
      const kid = entry.slice(0, separator);
      const encoded = entry.slice(separator + 1);
      if (separator <= 0 || !/^[A-Za-z0-9._-]{1,64}$/.test(kid)) {
        throw new Error(`${name} contains an invalid kid.`);
      }
      if (seen.has(kid)) throw new Error(`${name} contains duplicate kid ${kid}.`);
      seen.add(kid);
      return [kid, rawEd25519Public(encoded, name)];
    }),
  );
}

function keyConfiguration(env, provided = {}) {
  const challengePublicKeys =
    provided.challengePublicKeys ??
    parsePublicKeyList(env.RUN_CHALLENGE_VERIFY_KEYS, 'RUN_CHALLENGE_VERIFY_KEYS');
  const resultPrivateKeys =
    provided.resultPrivateKeys ??
    new Map([
      [
        String(env.RUN_RESULT_SIGNING_KID ?? '').trim(),
        rawEd25519PrivateSeed(env.RUN_RESULT_SIGNING_KEY, 'RUN_RESULT_SIGNING_KEY'),
      ],
    ]);
  const activeResultKid =
    provided.activeResultKid ?? String(env.RUN_RESULT_SIGNING_KID ?? '').trim();
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(activeResultKid) || !resultPrivateKeys.has(activeResultKid)) {
    throw new Error('RUN_RESULT_SIGNING_KID does not name the configured private key.');
  }
  const challengeBytes = new Set([...challengePublicKeys.values()].map(publicKeyBytes));
  for (const privateKey of resultPrivateKeys.values()) {
    if (challengeBytes.has(publicKeyBytes(privateKey))) {
      throw new Error('Challenge verification and result signing must use separate Ed25519 keys.');
    }
  }
  return { challengePublicKeys, resultPrivateKeys, activeResultKid };
}

function artifactRoot() {
  const candidates = [
    fileURLToPath(new URL('../server/judge/generated/', import.meta.url)),
    fileURLToPath(new URL('./server/judge/generated/', import.meta.url)),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
}

function validJudgeComparator(comparator) {
  if (!comparator || typeof comparator !== 'object' || Array.isArray(comparator)) return false;
  if (comparator.kind === 'exact') return Object.hasOwn(comparator, 'expected');
  if (comparator.kind === 'unordered') {
    return (
      Array.isArray(comparator.expected) &&
      (comparator.normalize === undefined || comparator.normalize === 'sort-inner')
    );
  }
  if (comparator.kind === 'one-of') {
    return Array.isArray(comparator.options) && comparator.options.length > 0;
  }
  if (comparator.kind !== 'topological') return false;
  return (
    Number.isSafeInteger(comparator.nodeCount) &&
    comparator.nodeCount >= 0 &&
    Array.isArray(comparator.edges) &&
    comparator.edges.every(
      (edge) =>
        Array.isArray(edge) &&
        edge.length === 2 &&
        edge.every(
          (node) => Number.isSafeInteger(node) && node >= 0 && node < comparator.nodeCount,
        ),
    )
  );
}

function validateBundle(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Judge bundle must be a JSON object.');
  }
  if (
    value.schema_version !== JUDGE_BUNDLE_SCHEMA_VERSION ||
    value.policy !== JUDGE_POLICY.policy
  ) {
    throw new Error('Judge bundle schema/policy is unsupported.');
  }
  if (
    !value.hidden ||
    typeof value.hidden !== 'object' ||
    typeof value.hidden.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.hidden.sha256)
  ) {
    throw new Error('Judge bundle does not pin a hidden-case digest.');
  }
  if (!value.problems || typeof value.problems !== 'object' || Array.isArray(value.problems)) {
    throw new Error('Judge bundle has no problem map.');
  }
  for (const [problemId, problem] of Object.entries(value.problems)) {
    if (
      !problem ||
      typeof problem !== 'object' ||
      problem.problem_id !== problemId ||
      problem.policy !== JUDGE_POLICY.policy ||
      typeof problem.plugin_id !== 'string' ||
      typeof problem.content_version !== 'string' ||
      !Array.isArray(problem.languages) ||
      problem.languages.length === 0 ||
      !Array.isArray(problem.cases) ||
      problem.cases.length === 0 ||
      problem.cases.some(
        (testCase) =>
          !validJudgeComparator(testCase?.comparator) || testCase.visibility !== 'public',
      )
    ) {
      throw new Error(`Judge bundle problem ${problemId} is invalid.`);
    }
  }
  return value;
}

function invalidSupport(status) {
  return { status, valid: false, planDigest: null, problems: Object.freeze({}) };
}

function hasOnlyKeys(value, expected) {
  const keys = Object.keys(value).sort();
  return keys.length === expected.length && keys.every((key, index) => key === expected[index]);
}

export function validateRunnerSupport(value, bundle, bundleDigest) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return invalidSupport('support-artifact-malformed');
  }
  if (
    !hasOnlyKeys(value, ['judge_bundle_sha256', 'plan_digest', 'problems', 'schema_version']) ||
    value.schema_version !== 1 ||
    typeof value.plan_digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.plan_digest) ||
    typeof value.judge_bundle_sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.judge_bundle_sha256) ||
    !value.problems ||
    typeof value.problems !== 'object' ||
    Array.isArray(value.problems)
  ) {
    return invalidSupport('support-artifact-malformed');
  }
  if (/^0{64}$/.test(value.plan_digest) || value.judge_bundle_sha256 !== bundleDigest) {
    return invalidSupport('support-artifact-stale');
  }

  const problems = Object.create(null);
  for (const [problemId, support] of Object.entries(value.problems)) {
    if (
      problemId.length === 0 ||
      problemId !== problemId.trim() ||
      problemId === '__proto__' ||
      problemId === 'constructor' ||
      problemId === 'prototype' ||
      !support ||
      typeof support !== 'object' ||
      Array.isArray(support) ||
      !hasOnlyKeys(support, ['content_version', 'languages']) ||
      typeof support.content_version !== 'string' ||
      support.content_version.length === 0 ||
      support.content_version !== support.content_version.trim() ||
      !Array.isArray(support.languages) ||
      !support.languages.every(
        (language) => typeof language === 'string' && /^(?:go|java|python)$/.test(language),
      ) ||
      new Set(support.languages).size !== support.languages.length ||
      JSON.stringify([...support.languages].sort()) !== JSON.stringify(support.languages)
    ) {
      return invalidSupport('support-artifact-malformed');
    }
    const candidate = Object.hasOwn(bundle.problems, problemId)
      ? bundle.problems[problemId]
      : undefined;
    if (!candidate && support.languages.length === 0) continue;
    if (
      !candidate ||
      normalizeContentVersion(candidate.content_version) !==
        normalizeContentVersion(support.content_version) ||
      !support.languages.every((language) => candidate.languages.includes(language))
    ) {
      return invalidSupport('support-artifact-stale');
    }
    if (support.languages.length === 0) continue;
    problems[problemId] = Object.freeze({
      contentVersion: support.content_version,
      languages: Object.freeze([...support.languages]),
    });
  }
  const hasCertifiedLanguage = Object.values(problems).some(
    (problem) => problem.languages.length > 0,
  );
  return {
    status: hasCertifiedLanguage ? 'ok' : 'support-empty',
    valid: true,
    planDigest: value.plan_digest,
    problems: Object.freeze(problems),
  };
}

export async function loadJudgeArtifacts(root = artifactRoot(), env = runtimeEnv()) {
  const bundlePath = `${root.replace(/\/$/, '')}/judge-bundle.json`;
  const harnessPath = `${root.replace(/\/$/, '')}/judge-harness.mjs`;
  const supportPath = `${root.replace(/\/$/, '')}/runner-support.json`;
  let bundle;
  let bundleText;
  try {
    bundleText = readFileSync(bundlePath, 'utf8');
    bundle = validateBundle(JSON.parse(bundleText));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Server-only judge bundle is missing or invalid (${bundlePath}): ${detail}`);
  }
  if (!existsSync(harnessPath)) {
    throw new Error(`Server-only judge harness is missing (${harnessPath}).`);
  }
  const harness = await import(`${pathToFileURL(harnessPath).href}?v=${Date.now()}`);
  if (
    typeof harness.buildRunnableSuiteProgram !== 'function' ||
    typeof harness.splitSuiteOutcomes !== 'function' ||
    typeof harness.runnerCaseOutputMatches !== 'function'
  ) {
    throw new Error('Server-only judge harness does not expose the required functions.');
  }
  let support = null;
  let supportLoadStatus = null;
  try {
    support = JSON.parse(readFileSync(supportPath, 'utf8'));
  } catch {
    supportLoadStatus = existsSync(supportPath)
      ? 'support-artifact-malformed'
      : 'support-artifact-missing';
  }
  // The hidden suite is never fatal to boot: without it the judge stays up,
  // reports why, and refuses every submit instead of certifying on samples.
  const hidden = readHiddenBundle(bundle, hiddenBundlePath(root, env));
  return {
    bundle,
    judgeBundle: hidden.status === 'ok' ? mergeHiddenCases(bundle, hidden.problems) : null,
    hiddenStatus: hidden.status,
    // The verified hidden bundle bytes (equal to the public pin): what every
    // accepted receipt names as the suite its verdict was computed with.
    judgeBundleDigest: hidden.status === 'ok' ? bundle.hidden.sha256 : null,
    bundleDigest: createHash('sha256').update(bundleText).digest('hex'),
    harness,
    support,
    supportLoadStatus,
  };
}

/**
 * A missing or stale bundle must not take the whole server (and every Vite tool
 * that imports it) down: the judge reports why and refuses to sign. The image
 * build calls loadJudgeArtifacts() itself, so a release still fails closed.
 */
function unavailableArtifacts(error) {
  return {
    bundle: {
      schema_version: JUDGE_BUNDLE_SCHEMA_VERSION,
      policy: JUDGE_POLICY.policy,
      problems: {},
    },
    judgeBundle: null,
    hiddenStatus: 'bundle-unavailable',
    bundleDigest: '0'.repeat(64),
    harness: null,
    support: null,
    supportLoadStatus: 'judge-bundle-invalid',
    loadError: error instanceof Error ? error.message : String(error),
  };
}

let DEFAULT_ARTIFACTS;
try {
  DEFAULT_ARTIFACTS = await loadJudgeArtifacts();
} catch (error) {
  DEFAULT_ARTIFACTS = unavailableArtifacts(error);
}

function base64urlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodeJwsPart(value, label) {
  if (!/^[A-Za-z0-9_-]+$/.test(value))
    throw new JudgeHttpError(401, 'invalid-challenge', `Invalid ${label}.`);
  let decoded;
  try {
    decoded = Buffer.from(value, 'base64url');
  } catch {
    throw new JudgeHttpError(401, 'invalid-challenge', `Invalid ${label}.`);
  }
  if (decoded.toString('base64url') !== value) {
    throw new JudgeHttpError(401, 'invalid-challenge', `Non-canonical ${label}.`);
  }
  try {
    return JSON.parse(decoded.toString('utf8'));
  } catch {
    throw new JudgeHttpError(401, 'invalid-challenge', `Invalid ${label} JSON.`);
  }
}

export function signCompactJws(payload, kid, privateKey) {
  const header = base64urlJson({ alg: 'EdDSA', typ: 'JWT', kid });
  const body = base64urlJson(payload);
  const signingInput = `${header}.${body}`;
  const signature = cryptoSign(null, Buffer.from(signingInput), privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

export function verifyCompactJws(token, publicKeys) {
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > JUDGE_POLICY.challengeBytes
  ) {
    throw new JudgeHttpError(401, 'invalid-challenge', 'Challenge token is invalid.');
  }
  const parts = token.split('.');
  if (parts.length !== 3)
    throw new JudgeHttpError(401, 'invalid-challenge', 'Challenge token is invalid.');
  const [encodedHeader, encodedPayload, signature] = parts;
  const header = decodeJwsPart(encodedHeader, 'JWS header');
  if (
    !header ||
    typeof header !== 'object' ||
    Array.isArray(header) ||
    header.alg !== 'EdDSA' ||
    header.typ !== 'JWT' ||
    typeof header.kid !== 'string'
  ) {
    throw new JudgeHttpError(401, 'invalid-challenge', 'Challenge JWS header is invalid.');
  }
  const key = publicKeys.get(header.kid);
  if (!key)
    throw new JudgeHttpError(401, 'unknown-key', 'Challenge signing key is not recognized.');
  if (!/^[A-Za-z0-9_-]+$/.test(signature)) {
    throw new JudgeHttpError(401, 'invalid-challenge', 'Challenge signature is invalid.');
  }
  const valid = cryptoVerify(
    null,
    Buffer.from(`${encodedHeader}.${encodedPayload}`),
    key,
    Buffer.from(signature, 'base64url'),
  );
  if (!valid) throw new JudgeHttpError(401, 'invalid-signature', 'Challenge signature is invalid.');
  return decodeJwsPart(encodedPayload, 'JWS payload');
}

function requiredString(value, name, max = 256) {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new JudgeHttpError(401, 'invalid-claims', `Challenge ${name} is invalid.`);
  }
  return value;
}

export function verifyChallengeClaims(payload, nowSeconds) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new JudgeHttpError(401, 'invalid-claims', 'Challenge claims are invalid.');
  }
  const claims = {
    v: payload.v,
    iss: payload.iss,
    aud: payload.aud,
    jti: requiredString(payload.jti, 'jti', 128),
    sub: requiredString(payload.sub, 'sub', 128),
    problem_id: requiredString(payload.problem_id, 'problem_id'),
    content_version: requiredString(payload.content_version, 'content_version', 80),
    policy: requiredString(payload.policy, 'policy', 64),
    language: requiredString(payload.language, 'language', 32).toLowerCase(),
    iat: payload.iat,
    exp: payload.exp,
  };
  if (payload.source_sha256 !== undefined) {
    if (
      typeof payload.source_sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(payload.source_sha256)
    ) {
      throw new JudgeHttpError(401, 'invalid-claims', 'Challenge source_sha256 is invalid.');
    }
    claims.source_sha256 = payload.source_sha256;
  }
  if (claims.v !== 2 || claims.iss !== 'linear-pad-api' || claims.aud !== 'linear-learn-judge') {
    throw new JudgeHttpError(
      401,
      'invalid-claims',
      'Challenge issuer, audience, or version is invalid.',
    );
  }
  if (claims.policy !== JUDGE_POLICY.policy) {
    throw new JudgeHttpError(401, 'invalid-policy', 'Challenge policy is not supported.');
  }
  if (!Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
    throw new JudgeHttpError(401, 'invalid-claims', 'Challenge timestamps are invalid.');
  }
  if (
    claims.iat > nowSeconds + JUDGE_POLICY.clockSkewSeconds ||
    claims.exp <= nowSeconds ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > JUDGE_POLICY.challengeLifetimeSeconds
  ) {
    throw new JudgeHttpError(
      401,
      'expired-challenge',
      'Challenge is expired or outside its validity window.',
    );
  }
  return claims;
}

// Mirrors productionServer.mjs clientIp() / Go shared/clientip.From: production
// chains two appending proxies (a Cloudflare Worker fetch, then Railway's own
// ingress), so the rightmost X-Forwarded-For hop is the Worker's own egress
// address, not the end user. CF-Connecting-IP is accepted only from the
// authenticated edge Worker because the Railway origin is publicly reachable.
export function requestIp(request, env) {
  return resolveClientIp(request, env);
}

function allowedOrigins(env) {
  return new Set(
    [env.VITE_PUBLIC_APP_URL, ...String(env.RUNNER_ALLOWED_ORIGINS ?? '').split(',')]
      .map(normalizeOrigin)
      .filter(Boolean),
  );
}

function isSameOrigin(request, allowlist, requireOrigin) {
  const fetchSite = String(request.headers['sec-fetch-site'] ?? '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin') return false;
  const origin = normalizeOrigin(request.headers.origin);
  if (!origin) return !requireOrigin;
  if (allowlist.has(origin)) return true;
  const host = String(request.headers.host ?? '')
    .trim()
    .toLowerCase();
  return host !== '' && new URL(origin).host === host;
}

async function readBody(request, limit) {
  const declared = Number(request.headers['content-length']);
  if (Number.isFinite(declared) && declared > limit) {
    throw new JudgeHttpError(413, 'request-too-large', 'Judge request is too large.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit)
      throw new JudgeHttpError(413, 'request-too-large', 'Judge request is too large.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(JSON.stringify(payload));
}

function sendError(response, error) {
  const status = error instanceof JudgeHttpError ? error.status : 503;
  const code = error instanceof JudgeHttpError ? error.code : 'judge-unavailable';
  const message =
    error instanceof JudgeHttpError
      ? error.message
      : 'The trusted judge is temporarily unavailable.';
  const retryable = error instanceof JudgeHttpError ? error.retryable : true;
  const headers = status === 429 ? { 'Retry-After': '2' } : {};
  sendJson(response, status, { error: { code, message, retryable } }, headers);
}

function runnerEndpoint(env) {
  const { url, problem } = resolveRunnerEndpoint(env);
  if (!problem) return url;
  if (problem === 'missing-auth-token') {
    throw new JudgeHttpError(
      503,
      'runner-auth-unconfigured',
      'The trusted judge runner authentication token is not configured.',
      true,
    );
  }
  throw new JudgeHttpError(
    503,
    'runner-unconfigured',
    problem === 'insecure-url'
      ? 'The trusted judge runner URL is invalid.'
      : 'The trusted judge runner is not configured.',
    true,
  );
}

async function readLimitedResponse(response, limit) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) {
    throw new JudgeHttpError(
      503,
      'runner-output-limit',
      'The trusted judge returned too much output.',
      true,
    );
  }
  if (!response.body) return '';
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      throw new JudgeHttpError(
        503,
        'runner-output-limit',
        'The trusted judge returned too much output.',
        true,
      );
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString('utf8');
}

const STATIC_SUITE_MARKER_OPEN = '<<<LB_RUNNER_CASE:';

/**
 * A sandbox failure that is not the learner's: retryable, never cached as a
 * verdict, and (with the API's refund hook) never charged.
 */
function sandboxFault(code, message) {
  return new JudgeHttpError(503, code, message, true);
}

/** One comparator for Run Studio, the generators and the judge: runnerOutputMatch.ts. */
function caseMatches(harness, stdout, testCase) {
  return harness.runnerCaseOutputMatches(stdout, {
    id: testCase.id,
    inputId: testCase.id,
    comparator: testCase.comparator,
  });
}

export function createPistonJudgeExecutor({ env, fetchImpl, harness, timeoutMs }) {
  const upstreamTimeoutMs = timeoutMs ?? JUDGE_POLICY.upstreamTimeoutMs;
  return async (problem, language, source, signal) => {
    if (String(source ?? '').includes(STATIC_SUITE_MARKER_OPEN)) {
      return {
        accepted: false,
        code: 'suite-output-invalid',
        passed: 0,
        total: problem.cases.length,
      };
    }
    let built;
    try {
      built = harness.buildRunnableSuiteProgram(
        source,
        language,
        problem.cases.map((item) => item.input),
        problem.plugin_id,
      );
    } catch {
      // The harness parses learner source. A shape it throws on is that
      // source's verdict, not an outage the client should be told to retry.
      built = { ok: false };
    }
    if (!built?.ok)
      return { accepted: false, code: 'harness-error', passed: 0, total: problem.cases.length };
    const rawProgramSource = String(built.program.source ?? '');
    const usesNoncedMarkers = rawProgramSource.includes(STATIC_SUITE_MARKER_OPEN);
    const noncedMarkerOpen = usesNoncedMarkers
      ? `<<<LB_RUNNER_CASE_${randomBytes(16).toString('hex')}:`
      : STATIC_SUITE_MARKER_OPEN;
    const instrumentedSource = usesNoncedMarkers
      ? rawProgramSource.replaceAll(STATIC_SUITE_MARKER_OPEN, noncedMarkerOpen)
      : rawProgramSource;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);
    const onAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const headers = { 'Content-Type': 'application/json' };
      const auth = String(env.CODE_RUNNER_AUTH_TOKEN ?? '').trim();
      if (auth) headers.Authorization = `Bearer ${auth}`;
      const upstream = await fetchImpl(runnerEndpoint(env), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language,
          version: pistonRuntimeVersion(language, env),
          files: [
            { name: sourceFileName(language, instrumentedSource), content: instrumentedSource },
          ],
          stdin: built.program.stdin,
          args: [],
          compile_timeout: JUDGE_POLICY.compileTimeoutMs,
          compile_cpu_time: JUDGE_POLICY.compileTimeoutMs,
          run_timeout: JUDGE_POLICY.runTimeoutMs,
          run_cpu_time: JUDGE_POLICY.runTimeoutMs,
          compile_memory_limit: JUDGE_POLICY.compileMemoryBytes,
          run_memory_limit: JUDGE_POLICY.runMemoryBytes,
        }),
        signal: controller.signal,
      });
      const raw = await readLimitedResponse(upstream, JUDGE_POLICY.responseBytes);
      if (!upstream.ok) {
        throw new JudgeHttpError(
          503,
          'runner-unavailable',
          'The trusted judge runner is unavailable.',
          true,
        );
      }
      let response;
      try {
        response = JSON.parse(raw);
      } catch {
        throw new JudgeHttpError(
          503,
          'runner-response-invalid',
          'The trusted judge runner returned an invalid response.',
          true,
        );
      }
      const rejected = (code) => ({
        accepted: false,
        code,
        passed: 0,
        total: problem.cases.length,
      });
      if (response.compile) {
        const compile = classifyPistonStage(response.compile);
        if (compile === 'nonzero-exit' || compile === 'crash') return rejected('compile-error');
        if (compile !== 'ok') {
          throw sandboxFault(
            `runner-compile-${compile}`,
            'The sandbox could not finish compiling. Nothing was judged; retry.',
          );
        }
      }
      const run = classifyPistonStage(response.run);
      if (run === 'timeout') return rejected('run-timeout');
      if (run === 'nonzero-exit' || run === 'crash') return rejected('runtime-error');
      if (run === 'output-limit') {
        throw sandboxFault(
          'runner-output-limit',
          'The sandbox output cap cut this run short; retry.',
        );
      }
      if (run === 'resource-kill') {
        throw sandboxFault(
          'runner-resource-limit',
          'The sandbox killed this run for memory; retry.',
        );
      }
      if (run !== 'ok') {
        throw sandboxFault('runner-internal-error', 'The sandbox failed internally; retry.');
      }
      const rawStdout = String(response.run.stdout ?? '');
      if (usesNoncedMarkers && rawStdout.includes(STATIC_SUITE_MARKER_OPEN)) {
        return {
          accepted: false,
          code: 'suite-output-invalid',
          passed: 0,
          total: problem.cases.length,
        };
      }
      const normalizedStdout = usesNoncedMarkers
        ? rawStdout.replaceAll(noncedMarkerOpen, STATIC_SUITE_MARKER_OPEN)
        : rawStdout;
      const outcomes = harness.splitSuiteOutcomes(normalizedStdout, problem.cases.length);
      if (!outcomes) return rejected('suite-output-invalid');
      let hasRuntimeError = false;
      let passed = 0;
      for (let index = 0; index < outcomes.length; index += 1) {
        const outcome = outcomes[index];
        // A case closed by its :ERROR>>> frame threw inside the harness.
        if (outcome.crashed) {
          hasRuntimeError = true;
          continue;
        }
        if (caseMatches(harness, outcome.stdout, problem.cases[index])) passed += 1;
      }
      return {
        accepted: !hasRuntimeError && passed === problem.cases.length,
        code: hasRuntimeError
          ? 'runtime-error'
          : passed === problem.cases.length
            ? 'accepted'
            : 'wrong-answer',
        passed,
        total: problem.cases.length,
      };
    } catch (error) {
      if (error instanceof JudgeHttpError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new JudgeHttpError(504, 'runner-timeout', 'The trusted judge timed out.', true);
      }
      throw new JudgeHttpError(
        503,
        'runner-unavailable',
        'The trusted judge runner is unavailable.',
        true,
      );
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  };
}

export function createJudgeHandler({
  env = runtimeEnv(),
  fetchImpl = globalThis.fetch,
  artifacts = DEFAULT_ARTIFACTS,
  keys,
  now = () => Date.now(),
  newId = randomUUID,
  runSuite,
  concurrencyGate,
} = {}) {
  const supportState = artifacts.supportLoadStatus
    ? invalidSupport(artifacts.supportLoadStatus)
    : validateRunnerSupport(
        artifacts.support,
        artifacts.bundle,
        artifacts.bundleDigest ??
          createHash('sha256').update(JSON.stringify(artifacts.bundle)).digest('hex'),
      );
  // Fixtures built in memory pass their cases inline; a loaded image passes the
  // verified merge, or null when the hidden suite is absent or does not match.
  const judgeBundle = Object.hasOwn(artifacts, 'judgeBundle')
    ? artifacts.judgeBundle
    : artifacts.bundle;
  const hiddenStatus = Object.hasOwn(artifacts, 'hiddenStatus') ? artifacts.hiddenStatus : 'ok';
  const judgeBundleDigest = /^[a-f0-9]{64}$/.test(String(artifacts.judgeBundleDigest ?? ''))
    ? artifacts.judgeBundleDigest
    : null;
  let keyConfig = null;
  let configurationError = null;
  try {
    keyConfig = keyConfiguration(env, keys);
  } catch (error) {
    configurationError = error;
  }
  let runnerConfigured = true;
  let runnerStatus = 'ok';
  try {
    runnerEndpoint(env);
  } catch (error) {
    runnerConfigured = false;
    runnerStatus = error instanceof JudgeHttpError ? error.code : 'runner-unconfigured';
  }
  const execute =
    runSuite ?? createPistonJudgeExecutor({ env, fetchImpl, harness: artifacts.harness });
  const origins = allowedOrigins(env);
  const judgeSlots = createSandboxConcurrencyGate(env.JUDGE_MAX_CONCURRENT, {
    defaultMaximum: sandboxConcurrency(env),
    maxQueue: boundedInteger(env.JUDGE_QUEUE_MAX, 24, 0, 512),
  });
  const queueWaitMs = boundedInteger(env.JUDGE_QUEUE_WAIT_MS, 20_000, 0, 60_000);
  const maxPerProfile = boundedInteger(env.JUDGE_MAX_CONCURRENT_PER_PROFILE, 1, 1, 4);
  const requireSourceBinding = String(env.JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE ?? '') === 'true';
  const activeProfiles = new Map();
  const nonceStates = new Map();
  const windowMs = JUDGE_POLICY.rateLimitWindowMs;
  const ipLimit = createRateLimiter({ windowMs, max: JUDGE_POLICY.rateLimitIpMax });
  const profileLimit = createRateLimiter({ windowMs, max: JUDGE_POLICY.rateLimitProfileMax });
  const globalLimit = createRateLimiter({
    windowMs,
    max: boundedInteger(
      env.JUDGE_MAX_GLOBAL_PER_MINUTE,
      JUDGE_POLICY.rateLimitGlobalMax,
      60,
      100_000,
    ),
  });

  // At most one full walk per second: the table can hold a few thousand live
  // entries under the global rate ceiling, and this ran on every submission.
  let lastNonceSweepSecond = -1;
  function sweepNonces(nowSeconds) {
    if (nowSeconds === lastNonceSweepSecond) return;
    lastNonceSweepSecond = nowSeconds;
    for (const [nonce, state] of nonceStates) {
      if (state.status === 'active') continue;
      if ((state.expires ?? 0) <= nowSeconds) nonceStates.delete(nonce);
    }
  }

  /** A problem the judge can certify right now: public metadata, support, hidden suite. */
  const judgeable = (problemId) => {
    const problem =
      judgeBundle && Object.hasOwn(judgeBundle.problems, problemId)
        ? judgeBundle.problems[problemId]
        : undefined;
    const certified = Object.hasOwn(supportState.problems, problemId)
      ? supportState.problems[problemId]
      : undefined;
    return problem && certified ? { problem, certified } : null;
  };

  const configurationStatus = () => {
    const problems = Object.entries(supportState.problems).filter(
      ([problemId]) => judgeBundle && Object.hasOwn(judgeBundle.problems, problemId),
    );
    const languages = [...new Set(problems.flatMap(([, problem]) => problem.languages))].sort();
    const status =
      supportState.status !== 'ok'
        ? supportState.status
        : hiddenStatus !== 'ok'
          ? 'hidden-cases-unavailable'
          : configurationError
            ? 'key-config-invalid'
            : problems.length === 0
              ? 'support-empty'
              : !runnerConfigured
                ? runnerStatus
                : 'ok';
    return {
      configured: status === 'ok',
      status,
      policy: JUDGE_POLICY.policy,
      problemCount: problems.length,
      languages,
      bundleLoaded: !artifacts.loadError,
      hiddenCases: hiddenStatus,
      supportLoaded: artifacts.support !== null && artifacts.support !== undefined,
      supportVerified: supportState.valid,
      supportPlanDigest: supportState.planDigest,
      keysConfigured: configurationError === null,
      runnerConfigured,
      maxConcurrent: judgeSlots.maximum,
      queued: judgeSlots.queued,
    };
  };

  const requireCertifiedSuite = () => {
    if (supportState.status !== 'ok') {
      throw new JudgeHttpError(
        503,
        'judge-support-unavailable',
        'Certified judge compatibility support is unavailable.',
        true,
      );
    }
    if (hiddenStatus !== 'ok' || !judgeBundle) {
      // Never certify on the public samples alone: Submit is unavailable, Run is not.
      throw new JudgeHttpError(
        503,
        'judge-hidden-unavailable',
        'Trusted Submit is unavailable on this deployment. Run still works.',
        false,
      );
    }
  };

  const signResult = (claims, digest, verdict) => {
    const issuedAt = Math.floor(now() / 1000);
    const resultClaims = {
      v: 2,
      iss: 'linear-learn-judge',
      aud: 'linear-pad-api',
      jti: newId(),
      challenge_jti: claims.jti,
      sub: claims.sub,
      problem_id: claims.problem_id,
      content_version: claims.content_version,
      policy: claims.policy,
      language: claims.language,
      source_sha256: digest,
      ...(judgeBundleDigest ? { judge_bundle_sha256: judgeBundleDigest } : {}),
      verdict: 'accepted',
      passed: verdict.passed,
      total: verdict.total,
      iat: issuedAt,
      exp: issuedAt + JUDGE_POLICY.resultLifetimeSeconds,
    };
    return {
      accepted: true,
      result: signCompactJws(
        resultClaims,
        keyConfig.activeResultKid,
        keyConfig.resultPrivateKeys.get(keyConfig.activeResultKid),
      ),
    };
  };

  const handleJudge = async function handleJudge(request, response) {
    try {
      if (request.method === 'GET') {
        if (!isSameOrigin(request, origins, false)) {
          throw new JudgeHttpError(403, 'origin-forbidden', 'Judge metadata is same-origin only.');
        }
        const url = new URL(request.url ?? JUDGE_ROUTE, 'http://localhost');
        const problemId = url.searchParams.get('problem_id') ?? '';
        if (!problemId) {
          const status = configurationStatus();
          sendJson(response, status.configured ? 200 : 503, status, {
            'X-Judge-Status': status.status,
          });
          return;
        }
        requireCertifiedSuite();
        const entry = judgeable(problemId);
        if (!entry)
          throw new JudgeHttpError(
            404,
            'problem-not-judgeable',
            'This problem has no trusted judge suite.',
          );
        sendJson(response, 200, {
          problem_id: entry.problem.problem_id,
          content_version: normalizeContentVersion(entry.certified.contentVersion),
          policy: entry.problem.policy,
          languages: entry.problem.languages.filter((language) =>
            entry.certified.languages.includes(language),
          ),
        });
        return;
      }
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'GET, POST');
        throw new JudgeHttpError(405, 'method-not-allowed', 'Method not allowed.');
      }
      if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
        throw new JudgeHttpError(
          415,
          'content-type-required',
          'Content-Type must be application/json.',
        );
      }
      if (!isSameOrigin(request, origins, true)) {
        throw new JudgeHttpError(403, 'origin-forbidden', 'The trusted judge is same-origin only.');
      }
      const at = now();
      if (ipLimit(requestIp(request, env), at).limited) {
        throw new JudgeHttpError(429, 'rate-limited', 'Too many trusted judge requests.', true);
      }
      if (configurationError || !keyConfig) {
        throw new JudgeHttpError(
          503,
          'judge-unconfigured',
          'The trusted judge signing keys are not configured.',
          true,
        );
      }
      requireCertifiedSuite();
      let payload;
      try {
        payload = JSON.parse(await readBody(request, JUDGE_POLICY.requestBytes));
      } catch (error) {
        if (error instanceof JudgeHttpError) throw error;
        throw new JudgeHttpError(400, 'invalid-json', 'Request body must contain valid JSON.');
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new JudgeHttpError(400, 'invalid-request', 'Request body must be an object.');
      }
      if (typeof payload.challenge !== 'string' || typeof payload.source !== 'string') {
        throw new JudgeHttpError(
          400,
          'invalid-request',
          'challenge and source are required strings.',
        );
      }
      if (payload.source.trim() === '')
        throw new JudgeHttpError(400, 'source-required', 'Source code is required.');
      if (byteLength(payload.source) > JUDGE_POLICY.sourceBytes) {
        throw new JudgeHttpError(
          413,
          'source-too-large',
          'Source code exceeds the trusted judge limit.',
        );
      }
      const nowSeconds = Math.floor(at / 1000);
      const claims = verifyChallengeClaims(
        verifyCompactJws(payload.challenge, keyConfig.challengePublicKeys),
        nowSeconds,
      );
      const digest = createHash('sha256').update(payload.source, 'utf8').digest('hex');
      // A source-bound challenge can only ever judge the source the API was
      // shown, so a replay after a restart or on another replica re-judges the
      // same program and the API still redeems the challenge once.
      if (claims.source_sha256 !== undefined && claims.source_sha256 !== digest) {
        throw new JudgeHttpError(
          409,
          'challenge-source-mismatch',
          'Challenge was issued for different source. Submit again.',
        );
      }
      if (claims.source_sha256 === undefined && requireSourceBinding) {
        throw new JudgeHttpError(
          401,
          'challenge-unbound',
          'Challenge does not bind the submitted source.',
        );
      }
      const entry = judgeable(claims.problem_id);
      if (!entry)
        throw new JudgeHttpError(
          404,
          'problem-not-judgeable',
          'This problem has no trusted judge suite.',
        );
      const { problem, certified } = entry;
      const certifiedVersion = normalizeContentVersion(certified.contentVersion);
      if (
        normalizeContentVersion(problem.content_version) !== certifiedVersion ||
        claims.policy !== problem.policy ||
        !problem.languages.includes(claims.language) ||
        !certified.languages.includes(claims.language)
      ) {
        throw new JudgeHttpError(
          409,
          'challenge-binding-mismatch',
          'Challenge does not match the published judge suite.',
        );
      }
      if (normalizeContentVersion(claims.content_version) !== certifiedVersion) {
        // A content bump the judge has not certified yet: say so, rather than
        // reading as a binding fault the learner can do nothing about.
        throw new JudgeHttpError(
          409,
          'content-version-uncertified',
          'This problem version is not certified by the judge yet.',
        );
      }
      if (profileLimit(claims.sub, at).limited)
        throw new JudgeHttpError(
          429,
          'profile-rate-limited',
          'Too many judge attempts for this profile.',
          true,
        );
      // The shared budget is spent last. Anyone can send a request that gets this
      // far in the route (origin and content type are not credentials), so only
      // one carrying an API-signed challenge and inside its own address and
      // profile limits may take from it.
      if (globalLimit('all', at).limited) {
        throw new JudgeHttpError(
          429,
          'judge-at-capacity',
          'The trusted judge is at capacity. Retry shortly.',
          true,
        );
      }
      sweepNonces(nowSeconds);
      const existing = nonceStates.get(claims.jti);
      if (existing && existing.status !== 'active' && existing.digest !== digest) {
        throw new JudgeHttpError(
          409,
          'challenge-already-used',
          'Challenge was already used with different source.',
        );
      }
      if (existing?.status === 'complete') {
        // A fresh receipt for the same pass while the challenge lives: the API
        // redeems a challenge once, so this only recovers a pass whose first
        // receipt expired during an API outage.
        sendJson(response, 200, signResult(claims, digest, existing.verdict));
        return;
      }
      if (existing?.status === 'rejected') {
        sendJson(response, 422, existing.response);
        return;
      }
      if (existing?.status === 'aborted') {
        throw new JudgeHttpError(
          409,
          'challenge-already-used',
          'Challenge was already consumed by an aborted submission.',
        );
      }
      if (existing)
        throw new JudgeHttpError(
          409,
          'challenge-in-progress',
          'Challenge is already being judged.',
          true,
        );
      const profileActive = activeProfiles.get(claims.sub) ?? 0;
      if (profileActive >= maxPerProfile) {
        throw new JudgeHttpError(
          429,
          'judge-busy',
          'Another submission of yours is being judged. Try again shortly.',
          true,
        );
      }
      activeProfiles.set(claims.sub, profileActive + 1);
      nonceStates.set(claims.jti, { status: 'active', digest, expires: claims.exp });
      const controller = new AbortController();
      let clientDisconnected = false;
      const onDisconnect = () => {
        clientDisconnected = true;
        controller.abort();
      };
      request.once('aborted', onDisconnect);
      response.once('close', onDisconnect);
      // Not request.destroyed: Node auto-destroys an IncomingMessage once its body
      // has been read, so that flag is true for every live caller here.
      if (
        request.aborted ||
        response.destroyed ||
        response.writableEnded ||
        response.socket?.destroyed
      ) {
        clientDisconnected = true;
        controller.abort();
      }
      let releaseJudge = null;
      let releaseShared = null;
      let executing = false;
      try {
        // FIFO: this instance's judge slots first, then the sandbox host's.
        const waitStarted = Date.now();
        releaseJudge = await judgeSlots.acquire({ waitMs: queueWaitMs, signal: controller.signal });
        if (releaseJudge && concurrencyGate) {
          releaseShared = await concurrencyGate.acquire({
            waitMs: Math.max(0, queueWaitMs - (Date.now() - waitStarted)),
            signal: controller.signal,
          });
        } else if (releaseJudge) releaseShared = () => {};
        if (!releaseJudge || !releaseShared) {
          if (clientDisconnected) return;
          throw new JudgeHttpError(
            429,
            'judge-busy',
            'The trusted judge queue is full. Try again shortly.',
            true,
          );
        }
        executing = true;
        const verdict = await execute(problem, claims.language, payload.source, controller.signal);
        if (!verdict.accepted) {
          const rejectedBody = {
            accepted: false,
            error: {
              code: verdict.code,
              message: 'The submitted source did not pass the trusted suite.',
              retryable: false,
            },
            passed: verdict.passed,
            total: verdict.total,
          };
          nonceStates.set(claims.jti, {
            status: 'rejected',
            digest,
            expires: claims.exp,
            response: rejectedBody,
          });
          sendJson(response, 422, rejectedBody);
          return;
        }
        if (
          !Number.isInteger(verdict.passed) ||
          !Number.isInteger(verdict.total) ||
          verdict.total <= 0 ||
          verdict.passed !== verdict.total
        ) {
          throw new JudgeHttpError(
            503,
            'judge-verdict-invalid',
            'The trusted judge returned an invalid verdict.',
            true,
          );
        }
        nonceStates.set(claims.jti, {
          status: 'complete',
          digest,
          expires: claims.exp,
          verdict: { passed: verdict.passed, total: verdict.total },
        });
        sendJson(response, 200, signResult(claims, digest, verdict));
      } finally {
        releaseShared?.();
        releaseJudge?.();
        request.off('aborted', onDisconnect);
        response.off('close', onDisconnect);
        const remaining = (activeProfiles.get(claims.sub) ?? 1) - 1;
        if (remaining > 0) activeProfiles.set(claims.sub, remaining);
        else activeProfiles.delete(claims.sub);
        if (nonceStates.get(claims.jti)?.status === 'active') {
          // Piston does not cancel a job whose caller hung up, so a disconnect
          // mid-run spent the challenge. One that never reached the sandbox,
          // or an infrastructure fault, did not: those stay retryable.
          if (clientDisconnected && executing) {
            nonceStates.set(claims.jti, { status: 'aborted', digest, expires: claims.exp });
          } else {
            nonceStates.delete(claims.jti);
          }
        }
      }
    } catch (error) {
      if (!response.headersSent && !response.destroyed) sendError(response, error);
    }
  };

  Object.defineProperty(handleJudge, 'configurationStatus', { value: configurationStatus });
  return handleJudge;
}
