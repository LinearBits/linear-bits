#!/usr/bin/env node
/**
 * Optional local catalog CDN (port 4390) for authoring.
 *
 * Prefer the prod CDN (default). Use this only when iterating on unpublished
 * webps: restore working copies, set VITE_ASSETS_URL=http://localhost:4390,
 * then `npm run assets:serve`. Disk hits serve locally. Set
 * ASSETS_ALLOW_PROD_FALLBACK=1 to proxy misses to production.
 * The completion audit serves deterministic tracked fixtures for missing catalog keys.
 */

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localFileForLogicalPath } from './lib/catalog-local-files.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const manifestPath = existsSync(path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json'))
  ? path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json')
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json');
const PORT = Number(process.env.ASSETS_CDN_PORT || process.env.PORT || 4390);
const PROD_BASE = (process.env.ASSETS_PROD_BASE || 'https://assets.linearbits.com').replace(
  /\/+$/,
  '',
);
const ALLOW_PROD_FALLBACK = process.env.ASSETS_ALLOW_PROD_FALLBACK === '1';
const FIXTURE_MODE = process.env.ASSETS_FIXTURE_MODE === '1';
const FIXTURE_IMAGE = path.join(
  repoRoot,
  'web/public/assets/landing/hero-backtracking-quest.webp',
);
const FIXTURE_VIDEO = path.join(
  repoRoot,
  'web/public/assets/landing/hero-backtracking-quest.mp4',
);

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error('ASSETS_CDN_PORT must be between 0 and 65535');
}

function loadKeyIndex() {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  /** @type {Map<string, string>} key -> logical path */
  const byKey = new Map();
  for (const [logical, entry] of Object.entries(manifest.assets || {})) {
    byKey.set(entry.key, logical);
  }
  return byKey;
}

const byKey = loadKeyIndex();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...CORS, ...headers });
  res.end(body);
}

async function proxyProd(req, res, pathname) {
  const upstream = `${PROD_BASE}${pathname}`;
  try {
    const remote = await fetch(upstream, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      signal: AbortSignal.timeout(30_000),
    });
    const headers = { ...CORS };
    const ct = remote.headers.get('content-type');
    const cc = remote.headers.get('cache-control');
    const cl = remote.headers.get('content-length');
    if (ct) headers['Content-Type'] = ct;
    if (cc) headers['Cache-Control'] = cc;
    if (cl) headers['Content-Length'] = cl;
    headers['X-Assets-Proxy'] = 'prod';
    if (req.method === 'HEAD' || !remote.body) {
      send(res, remote.status, null, headers);
      return;
    }
    const buf = Buffer.from(await remote.arrayBuffer());
    headers['Content-Length'] = String(buf.length);
    res.writeHead(remote.status, headers);
    res.end(buf);
  } catch (err) {
    send(res, 502, `upstream failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function contentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case '.gif':
      return 'image/gif';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.mp4':
      return 'video/mp4';
    case '.png':
      return 'image/png';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'image/webp';
  }
}

function serveFile(req, res, filePath, source, immutable = true) {
  const st = statSync(filePath);
  const headers = {
    'Content-Type': contentType(filePath),
    'Content-Length': String(st.size),
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
    'X-Assets-Proxy': source,
  };
  if (req.method === 'HEAD') {
    send(res, 200, null, headers);
    return;
  }
  res.writeHead(200, { ...CORS, ...headers });
  res.end(readFileSync(filePath));
}

const server = createServer((req, res) => {
  void (async () => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

    if (req.method === 'OPTIONS') {
      send(res, 204, null);
      return;
    }

    if (url.pathname === '/health' || url.pathname === '/healthz') {
      send(
        res,
        200,
        JSON.stringify({
          ok: true,
          service: 'assets-cdn-local',
          count: byKey.size,
          productionFallback: ALLOW_PROD_FALLBACK,
          proxy: ALLOW_PROD_FALLBACK ? PROD_BASE : null,
          fixtureMode: FIXTURE_MODE,
        }),
        { 'Content-Type': 'application/json; charset=utf-8' },
      );
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD, OPTIONS' });
      return;
    }

    if (!url.pathname.startsWith('/catalog/') || url.pathname.endsWith('/')) {
      send(res, 404, 'Not Found');
      return;
    }

    const key = url.pathname.slice('/catalog/'.length);
    if (!key || key.includes('..') || key.includes('\\')) {
      send(res, 404, 'Not Found');
      return;
    }

    const logical = byKey.get(key);
    const filePath = logical ? localFileForLogicalPath(logical) : null;
    if (filePath && existsSync(filePath)) {
      serveFile(req, res, filePath, 'disk');
      return;
    }

    if (logical && FIXTURE_MODE) {
      serveFile(
        req,
        res,
        path.extname(key).toLowerCase() === '.mp4' ? FIXTURE_VIDEO : FIXTURE_IMAGE,
        'fixture',
        false,
      );
      return;
    }
    if (ALLOW_PROD_FALLBACK) {
      await proxyProd(req, res, url.pathname);
      return;
    }
    send(res, 404, 'Catalog asset unavailable locally');
  })().catch((err) => {
    // Without this, one malformed URL or unreadable file ended the process.
    console.error(`[assets-serve] ${req.method} ${req.url}: ${err instanceof Error ? err.message : String(err)}`);
    if (res.headersSent) res.destroy();
    else send(res, err?.code === 'ERR_INVALID_URL' ? 400 : 500, 'Request failed');
  });
});

server.listen(PORT, '127.0.0.1', () => {
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : PORT;
  console.log(`[assets-serve] http://127.0.0.1:${port} (${byKey.size} catalog keys)`);
  console.log(
    ALLOW_PROD_FALLBACK
      ? `[assets-serve] disk miss → proxy ${PROD_BASE}`
      : `[assets-serve] production fallback disabled${FIXTURE_MODE ? '; committed keys use local fixtures' : ''}`,
  );
  console.log(`[assets-serve] Set VITE_ASSETS_URL=http://localhost:${port} only while authoring.`);
});
