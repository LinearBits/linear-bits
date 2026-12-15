#!/usr/bin/env node
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  installAndUpdateServiceWorker,
  runWorkerSmoke,
  verifyOfflineNavigation,
  withBrowser,
} from '../lib/browser-smoke.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const swPath = join(dist, 'sw.js');
const indexPath = join(dist, 'index.html');
const mime = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function fail(message) {
  console.error(`check:pwa-offline: ${message}`);
  process.exit(1);
}

if (!existsSync(swPath) || !existsSync(indexPath)) {
  fail('dist/index.html or dist/sw.js is missing; run npm run build first');
}
const { name: productName } = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
if (typeof productName !== 'string' || !productName.trim()) {
  fail('dist/manifest.webmanifest has no app name');
}

const sw = readFileSync(swPath, 'utf8');
const precacheUrls = [...sw.matchAll(/url:"([^"]+)"/g)].flatMap((match) =>
  match[1] ? [match[1]] : [],
);
const uniqueUrls = new Set(precacheUrls);
// The worker must wait for the page's SKIP_WAITING message (main.tsx decides
// when to reload). An eager top-level `self.skipWaiting()` skips the `waiting`
// state so fast that workbox-window never emits it, and the update prompt in
// the discovering tab is dead. A stale shell is recovered by
// staleChunkRecovery posting SKIP_WAITING to the waiting worker instead.
const EAGER_SKIP_WAITING = /(?:^|[;,{}])\s*self\.skipWaiting\(\)/;
const SKIP_WAITING_MESSAGE = /SKIP_WAITING['"][^;]{0,80}self\.skipWaiting\(\)/;
// Every assertion below has to hold for both shapes workbox can emit, because
// `inlineWorkboxRuntime` decides which one lands in dist/sw.js:
//   off - sw.js is an AMD stub over workbox-<hash>.js and keeps the exported
//         names, so `s.clientsClaim()` / `new s.NetworkFirst(...)` are greppable.
//   on  - the runtime is bundled and minified into sw.js, so those names are
//         gone and only the behaviour they compile down to survives.
// Matching names alone silently turned this gate red the moment the option was
// switched on, which is the opposite of what it is for. Each pair below is
// `name | compiled shape`, so flipping the option either way keeps it honest.
const CLIENTS_CLAIM = /clientsClaim\(\)|self\.clients\.claim\(\)/;
// `-precache-` is the substring cleanupOutdatedCaches() matches cache names on;
// nothing else in the bundle contains it, and it is tree-shaken when the option
// is off.
const CLEANUP_OUTDATED_CACHES = /cleanupOutdatedCaches\(\)|"-precache-"/;
const OFFLINE_NAVIGATION_FALLBACK = /fallbackURL:"\/index\.html"/;
const CACHED_NAVIGATION_FALLBACK = /\.createHandlerBoundToURL\(/;
const SPA_NAVIGATION_MATCHER = /api\|assets\|downloads/;
// networkTimeoutSeconds is a NetworkFirst-only option — CacheFirst and
// StaleWhileRevalidate do not accept it — so seeing it on the lazy-asset cache
// proves the strategy even after the class name is minified away.
const LAZY_NETWORK_FIRST =
  /NetworkFirst|linear-learn-lazy-assets-v2"\s*,\s*networkTimeoutSeconds\s*:/;
const staticFailures = [];
if (precacheUrls.length !== uniqueUrls.size)
  staticFailures.push('precache contains duplicate URLs');
if (!uniqueUrls.has('index.html')) staticFailures.push('index.html is not precached');
if (EAGER_SKIP_WAITING.test(sw))
  staticFailures.push('skipWaiting is eager; the update prompt never fires');
if (!SKIP_WAITING_MESSAGE.test(sw)) staticFailures.push('SKIP_WAITING message handler is missing');
if (!CLIENTS_CLAIM.test(sw)) staticFailures.push('clientsClaim is not enabled');
if (!CLEANUP_OUTDATED_CACHES.test(sw)) staticFailures.push('old cache cleanup is not enabled');
if (!OFFLINE_NAVIGATION_FALLBACK.test(sw))
  staticFailures.push('offline SPA navigation fallback is missing');
if (CACHED_NAVIGATION_FALLBACK.test(sw))
  staticFailures.push('cache-first SPA navigation fallback is still installed');
if (!SPA_NAVIGATION_MATCHER.test(sw))
  staticFailures.push('SPA navigation matcher does not exclude API and assets');
if (!/linear-learn-lazy-assets-v2/.test(sw)) {
  staticFailures.push('lazy asset runtime cache v2 is missing');
}
if (!LAZY_NETWORK_FIRST.test(sw)) {
  staticFailures.push('lazy assets are not using NetworkFirst');
}
for (const url of uniqueUrls) {
  if (!existsSync(join(dist, normalize(url)))) staticFailures.push(`missing precache file ${url}`);
}
if (staticFailures.length) fail(staticFailures.join('; '));

let onlineSpaNavigations = 0;
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const candidate = join(dist, relative);
  const isFile =
    candidate.startsWith(dist) && existsSync(candidate) && statSync(candidate).isFile();
  const path = isFile ? candidate : url.pathname.startsWith('/api/') ? null : indexPath;
  if (!path) {
    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end('{"error":"offline smoke has no API"}');
    return;
  }
  if (path === indexPath && url.pathname.startsWith('/learn/')) onlineSpaNavigations++;
  response.writeHead(200, {
    'Content-Type': mime[extname(path)] ?? 'application/octet-stream',
    'Cache-Control': path === swPath || path === indexPath ? 'no-cache' : 'public, max-age=60',
    ...(path === swPath ? { 'Service-Worker-Allowed': '/' } : {}),
  });
  response.end(readFileSync(path));
});

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  if (!port) throw new Error('offline smoke server did not bind');
  const baseUrl = `http://127.0.0.1:${port}`;

  await withBrowser(async (browser) => {
    await browser.send('Network.setBlockedURLs', {
      urls: [
        '*://www.googletagmanager.com/*',
        '*://www.google-analytics.com/*',
        '*://fonts.googleapis.com/*',
        '*://fonts.gstatic.com/*',
      ],
    });
    await browser.navigate(`${baseUrl}/`);
    await installAndUpdateServiceWorker(browser);
    await runWorkerSmoke(browser);

    const warmUrl = `${baseUrl}/learn/studio?page=dashboard`;
    await browser.navigate(warmUrl);
    if (onlineSpaNavigations === 0) {
      throw new Error('online SPA navigation was served from the precache instead of the origin');
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await verifyOfflineNavigation(
      browser,
      `${warmUrl}&offline-smoke=${encodeURIComponent(Date.now())}`,
      productName,
    );
  });

  console.log('check:pwa-offline: ok');
  console.log(`  service worker: install, update, control, and offline deep-link verified`);
  console.log(`  code runner: JavaScript worker execution verified`);
  console.log(`  precache: ${uniqueUrls.size} unique files with offline SPA fallback`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  await new Promise((resolve) => server.close(resolve));
}
