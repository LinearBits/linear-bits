import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { describe, it } from 'node:test';
import { isPadApiUpgradePath, proxyPadApiRequest } from './padApiProxy.mjs';
import { proxyCatalogRequest } from './catalogProxy.mjs';
import { handleBuildErrorMaps } from './errorMaps.mjs';

describe('pad API WebSocket allowlist', () => {
  it('bridges the embedded ERP realtime socket on its exact path', () => {
    assert.equal(isPadApiUpgradePath('/api/v1/ws'), true);
  });

  it('bridges only the interview canvas socket for a generated guest token', () => {
    const room = '/api/v1/public/interview-canvas/' + 'a'.repeat(64);
    assert.equal(isPadApiUpgradePath(room + '/ws'), true);
    for (const path of [
      room,
      room + '/ws/',
      room + '/ws/extra',
      room + '/notes',
      '/api/v1/public/interview-canvas/invalid/ws',
      '/api/v1/public/interview-canvas/' + 'a'.repeat(63) + '/ws',
      '/api/v1/public/interview-canvas/' + 'a'.repeat(65) + '/ws',
    ]) {
      assert.equal(isPadApiUpgradePath(path), false);
    }
  });

  it('keeps every other ERP and API path off the WebSocket bridge', () => {
    for (const path of [
      '/api/v1/ws/',
      '/api/v1/wss',
      '/api/v1/ws/extra',
      '/api/v1',
      '/api/v1/',
      '/api/platform/ws',
      '/api/ws',
    ]) {
      assert.equal(isPadApiUpgradePath(path), false, path);
    }
  });

  it('still bridges the realtime hub and collab relay', () => {
    assert.equal(isPadApiUpgradePath('/ws'), true);
    assert.equal(isPadApiUpgradePath('/collab'), true);
    assert.equal(isPadApiUpgradePath('/collab/room-1'), true);
  });
});

function rawRequest(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () =>
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        }),
      );
    });
    req.on('error', reject);
    req.end();
  });
}

describe('proxy path traversal rejection and authenticated cache-control', () => {
  it('rejects encoded or raw traversal targets on Pad API and catalog proxies with 400', async () => {
    let upstreamHits = 0;
    const upstream = createServer((_req, res) => {
      upstreamHits += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    upstream.listen(0, '127.0.0.1');
    await once(upstream, 'listening');
    const upAddr = upstream.address();
    assert.ok(upAddr && typeof upAddr === 'object');
    const env = {
      PAD_API_UPSTREAM: `http://127.0.0.1:${upAddr.port}`,
      CATALOG_UPSTREAM: `http://127.0.0.1:${upAddr.port}`,
    };
    const proxy = createServer((req, res) => {
      if (proxyPadApiRequest(req, res, env)) return;
      if (proxyCatalogRequest(req, res, env)) return;
      res.writeHead(404);
      res.end('miss');
    });
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const proxyAddr = proxy.address();
    assert.ok(proxyAddr && typeof proxyAddr === 'object');
    try {
      for (const badPath of [
        '/api/public/..%2fadmin/users',
        '/api/v1/%2e%2e/internal',
        '/api/v1/../internal',
        '/api/v1/foo%5cbar',
        '/catalog/..%2fdownloads/memory-language-book.pdf',
        '/catalog/a/%2e%2e/secret.webp',
      ]) {
        const res = await rawRequest(proxyAddr.port, badPath);
        assert.equal(res.status, 400, badPath);
      }
      assert.equal(upstreamHits, 0);

      // Authenticated request with no upstream Cache-Control gets private, no-store.
      const authed = await rawRequest(proxyAddr.port, '/api/auth/me', {
        cookie: 'linear_pad_session=tok',
      });
      assert.equal(authed.status, 200);
      assert.equal(authed.headers['cache-control'], 'private, no-store');

      // Internal service-to-service endpoints must never be reachable through the public web proxy.
      upstreamHits = 0;
      for (const internalPath of ['/api/internal', '/api/internal/v1/auth/resolve-session']) {
        const res = await rawRequest(proxyAddr.port, internalPath);
        assert.equal(res.status, 404, internalPath);
      }
      assert.equal(upstreamHits, 0);
    } finally {
      proxy.close();
      upstream.close();
    }
  });

  it('forwards resolved client identity headers on build error-map access preflights', async () => {
    let seenHeaders = null;
    const server = createServer((req, res) => {
      handleBuildErrorMaps(
        req,
        res,
        {
          PAD_API_UPSTREAM: 'http://127.0.0.1:1',
          TRUST_PROXY_HEADERS: 'true',
          EDGE_PROXY_SECRET: 'edge-secret-123',
        },
        {
          fetch: async (_url, init) => {
            seenHeaders = init.headers;
            return new Response(null, { status: 403 });
          },
        },
      );
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    try {
      const res = await rawRequest(addr.port, '/api/admin/build-error-maps/manifest', {
        cookie: 'linear_pad_session=tok',
        'x-forwarded-for': '203.0.113.42',
      });
      assert.equal(res.status, 403);
      assert.equal(seenHeaders['x-forwarded-for'], '203.0.113.42');
      assert.equal(seenHeaders['x-linearbits-edge-secret'], 'edge-secret-123');
      assert.equal(seenHeaders.cookie, 'linear_pad_session=tok');
    } finally {
      server.close();
    }
  });
});
