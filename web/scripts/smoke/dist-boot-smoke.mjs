#!/usr/bin/env node
/**
 * Boots the built `dist/` in a real browser and fails if the app never mounts.
 *
 * Every other build gate reads the bundle as text: sizes, request counts,
 * precache manifests, source-level import cycles. None of them evaluate it, so a
 * bundle whose entry chunk throws on the first tick passes all of them and then
 * serves a blank page to every visitor. `check:lighthouse-budget` even scores it
 * happily — a page that never renders is a fast page.
 *
 * The failure this exists for: chunk splitting put two of our modules in chunks
 * that import each other, so one chunk's top-level code read an export from the
 * other before it was initialised (`Cannot read properties of undefined`). No
 * source-level cycle existed, so `check:circular` was green.
 * `check-production-build.mjs` now rejects cyclic chunk groups statically; this
 * smoke is the backstop that catches whatever shape the next one takes.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../lib/browser-smoke.mjs';

/**
 * The same site-config document `lighthousePreview.mjs` serves, for the same
 * reason: `SiteConfigProvider` refuses a `{}` body as "a 200 that is not a
 * config document", so a bare stub boots the app DISTRUSTED into a config retry
 * loop. Boot would still be judged here, but against a differently gated app
 * than production.
 */
const siteConfigBody = readFileSync(
  new URL('../lighthouseSiteConfig.json', import.meta.url),
  'utf8',
);

const SMOKE_NAME = 'check:boot-smoke';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const indexPath = join(dist, 'index.html');

/** Every route here boots the same entry graph; the extra ones cover their own lazy chunks. */
const ROUTES = ['/', '/learn', '/start', '/pricing'];
const MOUNT_TIMEOUT_MS = 20_000;

const mime = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function fail(message) {
  console.error(`${SMOKE_NAME}: ${message}`);
  process.exit(1);
}

if (!existsSync(indexPath)) fail('dist/index.html is missing; run npm run build first');

// Same fixture surface as scripts/smoke/lighthousePreview.mjs: enough for the app to
// boot without a backend, so an assertion failure here is always about the
// bundle rather than a missing API.
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const candidate = join(dist, relative);
  const isFile =
    candidate.startsWith(dist) && existsSync(candidate) && statSync(candidate).isFile();
  if (url.pathname.startsWith('/api/')) {
    const isSiteConfig = url.pathname === '/api/config/site';
    response.writeHead(isSiteConfig ? 200 : 404, {
      'Content-Type': 'application/json; charset=utf-8',
    });
    response.end(isSiteConfig ? siteConfigBody : '{"error":"boot smoke has no API"}');
    return;
  }
  const path = isFile ? candidate : indexPath;
  response.writeHead(200, {
    'Content-Type': mime[extname(path)] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  response.end(readFileSync(path));
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;

/**
 * `#root` ships a static boot shell in index.html, so "has children" is true
 * before React ever runs. Mount is the moment that shell is gone.
 */
const MOUNTED = `(() => {
  const root = document.getElementById('root');
  if (!root) return false;
  if (root.querySelector('.boot-shell')) return false;
  return root.children.length > 0;
})()`;

const failures = [];

try {
  await withBrowser(async (session) => {
    for (const route of ROUTES) {
      const exceptions = [];
      const onException = ({ exceptionDetails }) => {
        const description =
          exceptionDetails?.exception?.description ?? exceptionDetails?.text ?? 'Unknown exception';
        const url = exceptionDetails?.url ? ` (${exceptionDetails.url})` : '';
        exceptions.push(`${description.split('\n')[0]}${url}`);
      };
      const listeners = session.listeners.get('Runtime.exceptionThrown') ?? new Set();
      listeners.add(onException);
      session.listeners.set('Runtime.exceptionThrown', listeners);

      try {
        await session.navigate(`${origin}${route}`);
        const mounted = await session.evaluate(
          `new Promise((resolve) => {
            const deadline = Date.now() + ${MOUNT_TIMEOUT_MS};
            const tick = () => {
              if (${MOUNTED}) return resolve(true);
              if (Date.now() > deadline) return resolve(false);
              setTimeout(tick, 100);
            };
            tick();
          })`,
          { timeoutMs: MOUNT_TIMEOUT_MS + 5_000 },
        );
        if (!mounted) {
          failures.push(
            `${route}: React never mounted within ${MOUNT_TIMEOUT_MS}ms (the static boot shell is still in #root).`,
          );
        }
      } finally {
        listeners.delete(onException);
      }

      // Uncaught exceptions are reported even when the route still mounts: a
      // half-dead boot is the same defect one lazy chunk further along.
      for (const exception of [...new Set(exceptions)]) {
        failures.push(`${route}: uncaught ${exception}`);
      }
    }
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}

if (failures.length > 0) {
  console.error(`${SMOKE_NAME}: the built bundle does not boot.`);
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error('');
  console.error(
    'A top-level read of an import that lands in a different chunk is the usual cause;',
  );
  console.error(
    'check-production-build.mjs reports cyclic chunk groups, and check:circular only sees source cycles.',
  );
  process.exit(1);
}

console.log(`${SMOKE_NAME}: ${ROUTES.length} routes booted with no uncaught exceptions.`);
