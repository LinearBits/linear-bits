/**
 * The edge server's configuration: the one module of productionServer.mjs,
 * judgeServer.mjs and production-server/ that reads process.env
 * (config.test.mjs holds the others to that). Every other function takes an
 * `env` argument defaulting to runtimeEnv(), so a test passes its own.
 *
 * It imports nothing from the other edge modules, which all import it; the
 * eslint import/no-cycle rule keeps it that way.
 *
 * startProductionServer calls loadEdgeConfig once, before it spawns anything
 * or listens: in production a required value that is missing or unusable
 * throws, naming the variables and never their values.
 */

/** The process environment. Nothing else in the edge server reads it. */
export function runtimeEnv() {
  return process.env;
}

/**
 * Every variable the edge server reads, by area, besides the single-unit
 * secret lists below. config.test.mjs fails when a module reads one that is
 * missing here; docs/DEPLOYMENT.md explains them.
 */
export const EDGE_SETTINGS = Object.freeze({
  runtime: ['NODE_ENV', 'APP_ENV', 'GO_ENV', 'ENVIRONMENT', 'RAILWAY_ENVIRONMENT_ID'],
  release: [
    'RAILWAY_ENVIRONMENT_NAME',
    'RAILWAY_ENVIRONMENT',
    'RAILWAY_GIT_BRANCH',
    'RAILWAY_GIT_COMMIT_SHA',
    'SHIP_BUILD_ID',
    'VITE_BUILD_ID',
  ],
  listen: ['PORT', 'STATIC_PORT', 'BIND_ADDRESS'],
  cache: ['REDIS_URL'],
  origins: ['PUBLIC_CANONICAL_ORIGIN', 'VITE_PUBLIC_APP_URL', 'ALLOWED_ORIGINS'],
  padApi: [
    'PAD_API_UPSTREAM',
    'PAD_API_WS_MAX_OPEN',
    'PAD_API_WS_RATE_LIMIT_MAX',
    'PAD_API_WS_RATE_LIMIT_WINDOW_MS',
    'LEGACY_HOCUSPOCUS_HOSTS',
  ],
  catalog: ['CATALOG_UPSTREAM'],
  clientIp: ['TRUST_PROXY_HEADERS', 'EDGE_PROXY_SECRET'],
  securityHeaders: [
    'CONTENT_SECURITY_POLICY',
    'CSP_CONNECT_SRC',
    'CSP_REPORT_ONLY',
    'CSP_SCRIPT_SRC',
    'DISABLE_HSTS',
  ],
  // Browser-facing origins the shell hints and the CSP allow.
  clientOrigins: [
    'VITE_API_SERVER_URL',
    'VITE_ASSETS_URL',
    'VITE_BIG_O_CITY_ORIGIN',
    'VITE_CLIENT_ERROR_ENDPOINT',
    'VITE_HOCUSPOCUS_URL',
    'VITE_POSTHOG_ASSET_HOST',
    'VITE_POSTHOG_HOST',
    'VITE_SENTRY_DSN',
  ],
  runner: [
    'CODE_RUNNER_DISABLED',
    'CODE_RUNNER_URL',
    'CODE_RUNNER_AUTH_TOKEN',
    'RUNNER_SESSION_SECRET',
    'CODE_RUNNER_MAX_CONCURRENT',
    'CODE_RUNNER_VCPUS',
    'CODE_RUNNER_QUEUE_WAIT_MS',
    'CODE_RUNNER_PIN_RUNTIME_VERSIONS',
    'CODE_RUNNER_DAILY_MAX',
    'CODE_RUNNER_RATE_LIMIT_GLOBAL_MAX',
    'CODE_RUNNER_RATE_LIMIT_MAX',
    'CODE_RUNNER_RATE_LIMIT_WINDOW_MS',
    'RUNNER_ALLOWED_ORIGINS',
    'RUNNER_LOCAL_TOKEN_MINT',
    'RUNNER_REQUIRE_SAME_ORIGIN',
  ],
  judge: [
    'JUDGE_MAX_CONCURRENT',
    'JUDGE_MAX_CONCURRENT_PER_PROFILE',
    'JUDGE_MAX_GLOBAL_PER_MINUTE',
    'JUDGE_QUEUE_MAX',
    'JUDGE_QUEUE_WAIT_MS',
    'JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE',
    'JUDGE_HIDDEN_BUNDLE_PATH',
    'LINEARBITS_PRIVATE_ROOT',
    'LINEARBITS_JUDGE_CORPUS',
  ],
  // START_GAMESERVER, GAMESERVER_PORT and GAMESERVER_BIN are the old names.
  singleUnit: [
    'SINGLE_UNIT',
    'START_BACKEND',
    'START_GAMESERVER',
    'BACKEND_PORT',
    'GAMESERVER_PORT',
    'BACKEND_BIN',
    'SERVER_BIN',
    'GAMESERVER_BIN',
    'RUN_MIGRATIONS',
    'METRICS_BEARER_TOKEN',
  ],
});

const ENABLED = /^(?:1|true|yes|on)$/i;
const PRODUCTION_MARKER = /^(?:production|prod)$/i;
const productionMarker = (value) => PRODUCTION_MARKER.test(String(value ?? '').trim());

/** 1, true, yes or on, in any case. */
export function flagEnabled(value) {
  return ENABLED.test(String(value ?? '').trim());
}

/** `env[key]` holds something other than whitespace. */
export function isSet(env, key) {
  return Boolean(String(env[key] ?? '').trim());
}

/** An integer setting inside [minimum, maximum], else `fallback`. */
export function boundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

/**
 * NODE_ENV/APP_ENV/ENVIRONMENT say production, or Railway is running us. The
 * broad test: the runner's bearer-token rule and the client-address warnings
 * use it.
 */
export function productionRuntime(env = runtimeEnv()) {
  const marked = [env.NODE_ENV, env.APP_ENV, env.ENVIRONMENT].some(productionMarker);
  return marked || Boolean(env.RAILWAY_ENVIRONMENT_ID);
}

/**
 * Mirrors the Go API's config.IsProduction (APP_ENV, GO_ENV or ENVIRONMENT
 * says production, or Railway runs us), plus NODE_ENV=production when APP_ENV
 * is unset. An explicit APP_ENV=development/preview/test keeps local runs
 * lenient. Boot refusals (loadEdgeConfig, the single-unit secrets) use it.
 */
export function productionDeploy(env = runtimeEnv()) {
  if (isSet(env, 'RAILWAY_ENVIRONMENT_ID')) return true;
  if ([env.APP_ENV, env.GO_ENV, env.ENVIRONMENT].some(productionMarker)) return true;
  return !isSet(env, 'APP_ENV') && productionMarker(env.NODE_ENV);
}

export function isSingleUnitMode(env = runtimeEnv()) {
  return flagEnabled(env.SINGLE_UNIT);
}

export function codeRunnerDisabled(env = runtimeEnv()) {
  return flagEnabled(env.CODE_RUNNER_DISABLED);
}

/**
 * Secrets a production single unit must be given. A value generated at boot
 * changes on every restart and differs between replicas: encrypted rows
 * (SECRETS_ENCRYPTION_KEY, APP_ENCRYPTION_KEY) stop decrypting, sessions and ERP
 * tokens (JWT_*) die, issued credentials and stored run evidence
 * (CREDENTIAL_SIGNING_KEY, RUN_*) stop verifying, and the Cloudflare edge or a
 * second replica no longer agrees with this one (EDGE_PROXY_SECRET,
 * RUNNER_SESSION_SECRET, HOCUSPOCUS_AUTH_SECRET).
 *
 * METRICS_BEARER_TOKEN stays optional: unset, /metrics and the other ops
 * endpoints answer only loopback callers, which is what a random token nobody
 * knows would give anyway, and embedded ERP does not require it.
 */
export const SINGLE_UNIT_REQUIRED_SECRETS = Object.freeze([
  'EDGE_PROXY_SECRET',
  'RUNNER_SESSION_SECRET',
  'HOCUSPOCUS_AUTH_SECRET',
  'SECRETS_ENCRYPTION_KEY',
  'CREDENTIAL_SIGNING_KEY',
  'APP_ENCRYPTION_KEY',
  'JWT_SECRET',
  'JWT_PRIVATE_KEY',
  'JWT_PUBLIC_KEY',
]);

/**
 * Both run-attestation v2 pairs: the API signs challenges and verifies results,
 * the judge in the same container does the reverse. Like the Go boot check, they
 * are not required while CODE_RUNNER_DISABLED is on.
 */
export const SINGLE_UNIT_RUN_ATTESTATION_SECRETS = Object.freeze([
  'RUN_CHALLENGE_SIGNING_KEY',
  'RUN_CHALLENGE_SIGNING_KID',
  'RUN_CHALLENGE_VERIFY_KEYS',
  'RUN_RESULT_SIGNING_KEY',
  'RUN_RESULT_SIGNING_KID',
  'RUN_RESULT_VERIFY_KEYS',
]);

/** Names (never values) of the required single-unit secrets `env` lacks. */
export function missingSingleUnitSecrets(env = runtimeEnv()) {
  const required = codeRunnerDisabled(env)
    ? SINGLE_UNIT_REQUIRED_SECRETS
    : [...SINGLE_UNIT_REQUIRED_SECRETS, ...SINGLE_UNIT_RUN_ATTESTATION_SECRETS];
  return required.filter((key) => !isSet(env, key));
}

/** `https://Host:443/` and `https://host:443` must compare equal. */
export function normalizeOrigin(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return '';
  }
}

export function isPublicLearnHost(upstream, env) {
  const hostname = upstream.hostname.replace(/\.$/, '');
  if (hostname === 'linearbits.com' || hostname.endsWith('.linearbits.com')) return true;
  return isConfiguredLearnHost(upstream, env);
}

export function isConfiguredLearnHost(upstream, env) {
  const hostname = upstream.hostname.replace(/\.$/, '');
  return [env.PUBLIC_CANONICAL_ORIGIN, env.VITE_PUBLIC_APP_URL].some((value) => {
    const origin = normalizeOrigin(value);
    if (!/^https?:\/\//.test(origin)) return false;
    const publicUrl = new URL(origin);
    const publicHostname = publicUrl.hostname.replace(/\.$/, '');
    return (
      publicUrl.port === upstream.port &&
      (hostname === publicHostname || hostname === `www.${publicHostname}`)
    );
  });
}

/**
 * Why PAD_API_UPSTREAM yields no upstream: `unset`, `unparseable`,
 * `unsupported-scheme`, `invalid-origin` or `public-host`; null when it is usable.
 */
export function padApiUpstreamRejection(env = runtimeEnv()) {
  const raw = env.PAD_API_UPSTREAM?.trim();
  if (!raw) return 'unset';
  let url;
  try {
    url = new URL(raw);
  } catch {
    return 'unparseable';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'unsupported-scheme';
  if (url.href !== `${url.origin}/`) return 'invalid-origin';
  if (isPublicLearnHost(url, env)) return 'public-host';
  return null;
}

export function padApiUpstreamOrigin(env = runtimeEnv()) {
  if (padApiUpstreamRejection(env)) return null;
  return new URL(env.PAD_API_UPSTREAM.trim());
}

export function runnerSessionSecret(env = runtimeEnv()) {
  return String(env.RUNNER_SESSION_SECRET ?? '').trim();
}

/**
 * The sandbox `/execute` URL from CODE_RUNNER_URL, or why there is none:
 * `{ url }` or `{ problem }` with problem one of `missing-url`, `invalid-url`,
 * `insecure-url` (HTTP is allowed only for a loopback runner) and
 * `missing-auth-token` (a bearer token is required outside a local loopback
 * preview). Each caller words the problem for its own clients.
 */
export function resolveRunnerEndpoint(env) {
  const configured = String(env.CODE_RUNNER_URL ?? '').trim();
  if (!configured) return { problem: 'missing-url' };
  let url;
  try {
    url = new URL(configured);
  } catch {
    return { problem: 'invalid-url' };
  }
  // URL keeps the brackets on an IPv6 hostname: '[::1]', never '::1'.
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    return { problem: 'insecure-url' };
  }
  if (!isSet(env, 'CODE_RUNNER_AUTH_TOKEN') && (productionRuntime(env) || !loopback)) {
    return { problem: 'missing-auth-token' };
  }
  url.pathname = `${url.pathname.replace(/\/(?:execute)?\/?$/, '')}/execute`;
  url.search = '';
  url.hash = '';
  return { url };
}

/** The code runner may stay unconfigured: disabled, or a single unit without CODE_RUNNER_URL. */
export function runnerOptional(env = runtimeEnv()) {
  return codeRunnerDisabled(env) || (isSingleUnitMode(env) && !isSet(env, 'CODE_RUNNER_URL'));
}

/**
 * What a production edge lacks, one line per problem, naming variables only.
 * /readyz already answers 503 for each of these; refusing at boot says why in
 * the deploy log instead of a health check that never passes.
 */
export function edgeConfigProblems(env = runtimeEnv()) {
  const problems = [];
  const padApi = padApiUpstreamRejection(env);
  if (padApi) {
    problems.push(
      padApi === 'unset'
        ? 'PAD_API_UPSTREAM is not set (the private Pad API origin; /api, /ws and /collab proxy to it).'
        : `PAD_API_UPSTREAM is rejected (${padApi}): use the http(s) origin of the private Pad API.`,
    );
  }
  if (!runnerOptional(env)) {
    const { problem } = resolveRunnerEndpoint(env);
    if (problem) {
      problems.push(
        `the code runner is not configured (${problem}): set CODE_RUNNER_URL and ` +
          'CODE_RUNNER_AUTH_TOKEN, or CODE_RUNNER_DISABLED=true.',
      );
    } else if (!runnerSessionSecret(env)) {
      problems.push('RUNNER_SESSION_SECRET is required while the code runner is armed.');
    }
  }
  return problems;
}

/**
 * The edge server's validated settings. `env` must already be the single-unit
 * environment (prepareSingleUnitEnv), which fills in the in-container upstream
 * and secrets. Throws when PORT equals STATIC_PORT, and in production
 * (productionDeploy) when edgeConfigProblems finds anything.
 */
export function loadEdgeConfig(env = runtimeEnv()) {
  // Local preview defaults avoid Pad API :8070 and ERP API :8081. Railway injects PORT.
  const publicPort = boundedInteger(env.PORT, 4455, 1, 65_535);
  const staticPort = boundedInteger(env.STATIC_PORT, 4456, 1, 65_535);
  if (publicPort === staticPort) {
    throw new Error('PORT and STATIC_PORT must be different.');
  }
  const production = productionDeploy(env);
  if (production) {
    const problems = edgeConfigProblems(env);
    if (problems.length > 0) {
      throw new Error(
        'Refusing to start the production edge server:\n' +
          problems.map((problem) => `  - ${problem}`).join('\n') +
          '\nSee docs/DEPLOYMENT.md.',
      );
    }
  }
  return Object.freeze({
    env,
    production,
    singleUnit: isSingleUnitMode(env),
    publicPort,
    staticPort,
    bindAddress: env.BIND_ADDRESS?.trim() || '0.0.0.0',
    codeRunnerDisabled: codeRunnerDisabled(env),
    startBackend: (env.START_BACKEND ?? env.START_GAMESERVER) !== 'false',
  });
}
