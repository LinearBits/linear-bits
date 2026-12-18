#!/usr/bin/env node
import WebSocket from 'ws';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import { verifyCatalogImage } from '../../../scripts/assets/catalog-runtime.mjs';
import {
  installAndUpdateServiceWorker,
  runWorkerSmoke,
  verifyOfflineNavigation,
  withBrowser,
} from '../lib/browser-smoke.mjs';

const rawAppUrl = process.env.STAGING_BASE_URL?.trim() || process.env.STAGING_APP_URL?.trim();
const rawApiUrl = process.env.STAGING_API_URL?.trim();
const rawRealtimeUrl = process.env.STAGING_REALTIME_URL?.trim();
const missing = [
  !rawAppUrl && 'STAGING_BASE_URL',
  !rawApiUrl && 'STAGING_API_URL',
  !rawRealtimeUrl && 'STAGING_REALTIME_URL',
].filter(Boolean);

if (missing.length) {
  console.error(`check:staging-smoke: missing required environment: ${missing.join(', ')}`);
  console.error(
    'Set the deployed app, Pad API, and Hocuspocus WebSocket URLs. Authentication checks additionally use STAGING_AUTH_COOKIE or STAGING_AUTH_TOKEN.',
  );
  process.exit(1);
}

const appUrl = new URL(rawAppUrl);
const apiUrl = new URL(rawApiUrl);
assertDirectDevelopmentQaOrigin(appUrl, 'STAGING_BASE_URL');
assertDirectDevelopmentQaOrigin(apiUrl, 'STAGING_API_URL');
const realtimeUrl = new URL(rawRealtimeUrl);
const requestTimeoutMs = Number(process.env.STAGING_SMOKE_TIMEOUT_MS) || 15_000;
const expectedProductName = 'LinearBits';
const authCookie = process.env.STAGING_AUTH_COOKIE?.trim();
const authToken = process.env.STAGING_AUTH_TOKEN?.trim();
const hasCredentials = Boolean(authCookie || authToken);
const requireAuth = process.env.STAGING_REQUIRE_AUTH?.trim().toLowerCase() === 'true';
const results = [];
const failures = [];

if (requireAuth && !hasCredentials) {
  // Hard-fail: this flag exists to assert the authenticated checks ran. Warning
  // and continuing made `check:staging-smoke:authenticated` pass green while
  // asserting nothing about sign-in — the one thing it is for. To smoke an
  // origin without credentials, leave STAGING_REQUIRE_AUTH unset; that is
  // already the default path.
  console.error(
    'check:staging-smoke: STAGING_REQUIRE_AUTH=true but no STAGING_AUTH_COOKIE/STAGING_AUTH_TOKEN is set.',
  );
  process.exit(1);
}

const endpoint = (base, path) =>
  new URL(path.replace(/^\//, ''), `${base.href.replace(/\/+$/, '')}/`);
const appEndpoint = (path) => endpoint(appUrl, path);
const apiEndpoint = (path) => endpoint(apiUrl, path);

function record(name, detail, status = 'ok') {
  results.push({ name, detail, status });
}

async function runCheck(name, check) {
  try {
    const detail = await check();
    record(name, detail);
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function requestHeaders({ auth = false, json = false } = {}) {
  const headers = new Headers({
    Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
    Origin: appUrl.origin,
  });
  if (json) headers.set('Content-Type', 'application/json');
  if (authCookie && auth) headers.set('Cookie', authCookie);
  if (authToken && auth) headers.set('Authorization', `Bearer ${authToken}`);
  return headers;
}

async function request(url, init = {}) {
  const signal = AbortSignal.timeout(requestTimeoutMs);
  const response = await fetch(url, {
    redirect: 'follow',
    ...init,
    headers: init.headers ?? requestHeaders(),
    signal,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return { response, text };
}

async function requestJson(url, init = {}) {
  const { response, text } = await request(url, init);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`${url} returned invalid JSON`);
  }
  return { response, body };
}

function assertCors(response, { credentials = false } = {}) {
  if (apiUrl.origin === appUrl.origin) return;
  const allowedOrigin = response.headers.get('access-control-allow-origin');
  const accepted = allowedOrigin === appUrl.origin || (!credentials && allowedOrigin === '*');
  if (!accepted) {
    throw new Error(
      `CORS does not allow ${appUrl.origin} (received ${allowedOrigin ?? 'no allow-origin header'})`,
    );
  }
  if (credentials && response.headers.get('access-control-allow-credentials') !== 'true') {
    throw new Error('CORS does not allow credentialed requests');
  }
}

function assertAppSecurityHeaders(response) {
  const csp = response.headers.get('content-security-policy') ?? '';
  if (!csp) throw new Error('Content-Security-Policy is missing');
  for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'"]) {
    if (!csp.includes(directive)) {
      throw new Error(`Content-Security-Policy is missing ${directive}`);
    }
  }
  if (appUrl.protocol === 'https:' && !response.headers.get('strict-transport-security')) {
    throw new Error('Strict-Transport-Security is missing');
  }
  if (response.headers.get('x-content-type-options') !== 'nosniff') {
    throw new Error('X-Content-Type-Options must be nosniff');
  }
  for (const header of ['referrer-policy', 'permissions-policy']) {
    if (!response.headers.get(header)) throw new Error(`${header} is missing`);
  }
}

function requireAppShell(text, path) {
  // vercel serve-handler directory pages are HTTP 200 HTML — never treat them as the app.
  if (/Files within|Index of\b/.test(text)) {
    throw new Error(`${path} returned a static directory listing instead of the app shell`);
  }
  if (!/<div\s+id=["']root["']/.test(text)) {
    throw new Error(`${path} did not return the LinearBits app shell`);
  }
  if (!text.includes(expectedProductName))
    throw new Error(`${path} is missing LinearBits metadata`);
}

function stableProgressRow(row) {
  return {
    problemId: row.problemId,
    attempts: row.attempts,
    correct: row.correct,
    streak: row.streak,
    bestStreak: row.bestStreak,
    mastered: row.mastered,
    runPassed: row.runPassed,
    runPassedVersion: row.runPassedVersion,
  };
}

function progressFingerprint(rows) {
  return JSON.stringify(
    rows
      .map(stableProgressRow)
      .sort((left, right) => String(left.problemId).localeCompare(String(right.problemId))),
  );
}

function realtimeHealthUrl() {
  const url = new URL(realtimeUrl);
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
  url.pathname = '/healthz';
  url.search = '';
  url.hash = '';
  return url;
}

async function probeRealtimeSocket() {
  await new Promise((resolve, reject) => {
    const socket = new WebSocket(realtimeUrl, { origin: appUrl.origin, handshakeTimeout: 10_000 });
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error('WebSocket connection timed out'));
    }, 10_000);
    socket.once('open', () => {
      clearTimeout(timer);
      socket.close(1000, 'staging smoke complete');
      resolve();
    });
    socket.once('unexpected-response', (_request, response) => {
      clearTimeout(timer);
      socket.terminate();
      reject(new Error(`WebSocket upgrade returned HTTP ${response.statusCode}`));
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

await runCheck('backend health', async () => {
  const { body } = await requestJson(apiEndpoint('/healthz'));
  if (body?.status !== 'ok') throw new Error('healthz status is not ok');
  return 'status ok';
});

await runCheck('backend readiness', async () => {
  const { body } = await requestJson(apiEndpoint('/readyz'));
  // A public caller gets {status, ok} only; `ready` already means the database
  // and its migrations are current. The detail, when shown, must agree.
  if (
    body?.ok !== true ||
    body?.status !== 'ready' ||
    (body?.database !== undefined && body.database !== 'ok')
  ) {
    throw new Error(`readyz is not database-ready (${JSON.stringify(body)})`);
  }
  return 'database ready';
});

await runCheck('signup and social login', async () => {
  const { response, body } = await requestJson(apiEndpoint('/api/auth/providers'));
  assertCors(response);
  if (body?.signup?.enabled !== true) throw new Error('signup is disabled');
  for (const provider of ['google', 'github']) {
    if (body?.[provider]?.enabled !== true) throw new Error(`${provider} login is disabled`);
    if (body[provider].start_url !== `/api/auth/${provider}/start`) {
      throw new Error(`${provider} login has an invalid start URL`);
    }
  }
  return 'signup, Google, and GitHub enabled';
});

await runCheck('Learn and trusted judge readiness', async () => {
  const { body } = await requestJson(appEndpoint('/readyz'));
  if (body?.ok !== true || body?.judge?.configured !== true) {
    throw new Error(`Learn readyz is not judge-ready (${JSON.stringify(body)})`);
  }
  const runner = await requestJson(appEndpoint('/__runner/status'));
  if (runner.body?.configured !== true) throw new Error('runner proxy is not configured');
  const judge = await requestJson(appEndpoint('/__runner/judge/v1'));
  if (
    judge.body?.configured !== true ||
    judge.body?.bundleLoaded !== true ||
    judge.body?.runnerConfigured !== true
  ) {
    throw new Error(`trusted judge is not fully configured (${JSON.stringify(judge.body)})`);
  }
  return `release ${body.release ?? 'unknown'} ready`;
});

await runCheck('paid billing readiness', async () => {
  const { response, body } = await requestJson(apiEndpoint('/api/billing/catalog'));
  assertCors(response);
  if (body?.checkout_enabled !== true || body?.webhook_enabled !== true) {
    throw new Error(`billing is not ready (${JSON.stringify(body)})`);
  }
  return 'checkout and webhook enabled';
});

await runCheck('browser security headers', async () => {
  const { response } = await request(appEndpoint('/'), {
    headers: new Headers({ Accept: 'text/html' }),
  });
  assertAppSecurityHeaders(response);
  return 'CSP, HSTS, MIME, referrer, and permissions policies';
});

if (appUrl.hostname === 'linearbits.com') {
  await runCheck('canonical edge redirects', async () => {
    const path = '/pricing?edge-smoke=1';
    const expected = `${appUrl.origin}${path}`;
    for (const source of [
      `http://${appUrl.hostname}${path}`,
      `https://www.${appUrl.hostname}${path}`,
    ]) {
      let response;
      try {
        response = await fetch(source, {
          redirect: 'manual',
          signal: AbortSignal.timeout(requestTimeoutMs),
        });
      } catch (error) {
        throw new Error(
          `${source} request failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      const permanentRedirect = response.status === 301 || response.status === 308;
      if (!permanentRedirect || response.headers.get('location') !== expected) {
        throw new Error(
          `${source} must return a permanent redirect to ${expected} (got ${response.status} ${response.headers.get('location') ?? 'without Location'})`,
        );
      }
    }
    return 'HTTP and www converge on canonical HTTPS';
  });
}

await runCheck('first-party crash persistence', async () => {
  const { response, body } = await requestJson(apiEndpoint('/api/client-errors'), {
    method: 'POST',
    headers: requestHeaders({ json: true }),
    body: JSON.stringify({
      v: 1,
      name: 'ReleaseSmoke',
      message: `Synthetic release smoke ${Date.now()}`,
      where: 'staging-smoke',
      tags: { synthetic: 'true' },
      release: process.env.STAGING_RELEASE?.trim() || undefined,
      app: 'learn',
      at: Date.now(),
    }),
  });
  assertCors(response);
  if (body?.ok !== true) throw new Error('client error report was accepted but not persisted');
  return 'synthetic report persisted';
});

await runCheck('published catalog', async () => {
  const { response, body } = await requestJson(apiEndpoint('/api/content/catalog'));
  assertCors(response);
  if (!Array.isArray(body) || body.length === 0) throw new Error('published catalog is empty');
  return `${body.length} course${body.length === 1 ? '' : 's'}`;
});

await runCheck('deep links', async () => {
  const paths = ['/', '/learn', '/learn/studio', '/learn/dojo', '/learn/mobile'];
  for (const path of paths) {
    const { text } = await request(appEndpoint(path), {
      headers: new Headers({ Accept: 'text/html' }),
    });
    requireAppShell(text, path);
  }
  return `${paths.length} app routes`;
});

await runCheck('PWA endpoints', async () => {
  const [{ body: manifest }, sw] = await Promise.all([
    requestJson(appEndpoint('/manifest.webmanifest')),
    request(appEndpoint('/sw.js'), { headers: new Headers({ Accept: 'text/javascript' }) }),
  ]);
  if (
    manifest?.name !== expectedProductName ||
    !Array.isArray(manifest.icons) ||
    !manifest.icons.length
  ) {
    throw new Error('manifest identity or icons are invalid');
  }
  const claimsClients = /clientsClaim\(\)/.test(sw.text) || /clients\.claim\(\)/.test(sw.text);
  const servesAppShell =
    /createHandlerBoundToURL\(["']index\.html["']\)/.test(sw.text) ||
    (/createHandlerBoundToURL\(/.test(sw.text) &&
      /["']index\.html["']/.test(sw.text) &&
      /denylist/.test(sw.text)) ||
    /fallbackURL\s*:\s*["']\/index\.html["']/.test(sw.text);
  if (!/skipWaiting\(\)/.test(sw.text) || !claimsClients || !servesAppShell) {
    throw new Error('service worker is missing update or offline-navigation behavior');
  }
  const swCache = sw.response.headers.get('cache-control') ?? '';
  if (!/no-store/i.test(swCache)) {
    throw new Error(`service worker Cache-Control must include no-store (got "${swCache}")`);
  }
  // Workbox precaches /index.html and NavigationRoute serves it for deep links.
  // A 301 here becomes a redirected Response that Chrome rejects for navigations
  // (redirect mode "manual") — the FetchEvent network error on /learn/dojo#….
  const indexHtml = await fetch(appEndpoint('/index.html'), {
    redirect: 'manual',
    headers: new Headers({ Accept: 'text/html' }),
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  if (indexHtml.status !== 200) {
    throw new Error(
      `/index.html must be HTTP 200 for the service worker (got ${indexHtml.status})`,
    );
  }
  if (indexHtml.headers.get('location')) {
    throw new Error('/index.html must not redirect (Workbox navigateFallback)');
  }
  requireAppShell(await indexHtml.text(), '/index.html');
  return 'manifest, service worker, and non-redirected index.html';
});

await runCheck('realtime collaboration', async () => {
  const health = await request(realtimeHealthUrl());
  if (health.text.trim().toLowerCase() !== 'ok') {
    throw new Error('Hocuspocus health response is not ok');
  }
  await probeRealtimeSocket();
  return 'health and WebSocket upgrade';
});

await runCheck('catalog image', async () => {
  const source = await verifyCatalogImage(appUrl, {
    timeoutMs: requestTimeoutMs,
    headers: requestHeaders(),
  });
  return `same-origin catalog image (${source})`;
});

if (!hasCredentials) {
  record('authenticated session', 'no STAGING_AUTH_COOKIE or STAGING_AUTH_TOKEN', 'skip');
  record('progress persistence', 'no STAGING_AUTH_COOKIE or STAGING_AUTH_TOKEN', 'skip');
} else {
  await runCheck('authenticated session', async () => {
    const { response, body } = await requestJson(apiEndpoint('/api/auth/me'), {
      headers: requestHeaders({ auth: true }),
    });
    assertCors(response, { credentials: Boolean(authCookie) });
    if (!body?.id || body.is_anonymous === true) {
      throw new Error('credentials did not resolve to an authenticated learner');
    }
    return 'authenticated learner resolved';
  });

  await runCheck('progress persistence', async () => {
    const progressUrl = apiEndpoint('/api/progress');
    const initial = await requestJson(progressUrl, {
      headers: requestHeaders({ auth: true }),
    });
    assertCors(initial.response, { credentials: Boolean(authCookie) });
    if (!Array.isArray(initial.body?.problems))
      throw new Error('progress response has no problems');
    const before = progressFingerprint(initial.body.problems);
    await request(progressUrl, {
      method: 'PUT',
      headers: requestHeaders({ auth: true, json: true }),
      body: JSON.stringify({ problems: initial.body.problems }),
    });
    const persisted = await requestJson(progressUrl, {
      headers: requestHeaders({ auth: true }),
    });
    if (!Array.isArray(persisted.body?.problems)) {
      throw new Error('persisted progress response has no problems');
    }
    if (progressFingerprint(persisted.body.problems) !== before) {
      throw new Error('progress changed during an idempotent round trip');
    }
    return `${initial.body.problems.length} rows round-tripped`;
  });
}

await runCheck('browser runner and offline PWA', async () => {
  await withBrowser(async (browser) => {
    await browser.send('Network.setBlockedURLs', {
      urls: [
        '*://www.googletagmanager.com/*',
        '*://www.google-analytics.com/*',
        '*://fonts.googleapis.com/*',
        '*://fonts.gstatic.com/*',
      ],
    });
    await browser.navigate(appEndpoint('/').href);
    await runWorkerSmoke(browser);
    await installAndUpdateServiceWorker(browser);
    const warmUrl = appEndpoint('/learn/studio?page=dashboard').href;
    await browser.navigate(warmUrl);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await verifyOfflineNavigation(
      browser,
      `${warmUrl}&offline-smoke=${encodeURIComponent(Date.now())}`,
      expectedProductName,
    );
  });
  return 'worker run, SW update, offline deep-link';
});

for (const result of results) {
  console.log(`${result.status.padEnd(4)} ${result.name.padEnd(28)} ${result.detail}`);
}
if (failures.length) {
  console.error('\ncheck:staging-smoke: failures');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
const passed = results.filter((result) => result.status === 'ok').length;
const skipped = results.length - passed;
console.log(`\ncheck:staging-smoke: ${passed} passed${skipped ? `, ${skipped} skipped` : ''}`);
