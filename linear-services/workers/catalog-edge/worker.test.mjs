import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './worker.js';

const origin = 'https://learning-hub-production-3554.up.railway.app';
const url = 'https://linearbits.com/catalog/memory-scenes/room.123456789abc.webp';
const env = (object = null) => ({
  HUB_ORIGIN: origin,
  ASSETS: { get: async () => object, head: async () => object },
});

test('serves object bytes without reaching Railway', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Railway must not be called'); });
  const result = await worker.fetch(new Request(url), env({ body: 'picture', size: 7, httpEtag: '"abc"' }));
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'picture');
  assert.match(result.headers.get('cache-control'), /immutable/);
});

test('serves objects even without a configured fallback', async () => {
  const storage = env({ body: 'picture', size: 7, httpEtag: '"abc"' });
  const result = await worker.fetch(new Request(url), { ASSETS: storage.ASSETS });
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'picture');
});

test('uses the fallback on object storage errors and distinguishes misses from outages', async (t) => {
  const storage = env();
  storage.ASSETS.get = async () => { throw new Error('object storage unavailable'); };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response('fallback picture', { headers: { 'content-type': 'image/webp' } }),
  );
  const result = await worker.fetch(new Request(url), storage);
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'fallback picture');
  fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  const unavailable = await worker.fetch(new Request(url), storage);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
});

test('preserves a shipped derivative and strips private headers and query values', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    assert.equal(target, origin + '/catalog/room.w800.webp');
    assert.equal(init.headers.get('cookie'), null);
    assert.equal(init.headers.get('authorization'), null);
    assert.equal(init.headers.get('referer'), null);
    assert.equal(init.headers.get('range'), 'bytes=0-1');
    assert.equal(init.redirect, 'manual');
    return new Response('ab', { status: 206, headers: {
      'content-type': 'image/webp', 'content-range': 'bytes 0-1/100', 'set-cookie': 'secret=value',
    } });
  });
  const result = await worker.fetch(new Request('https://linearbits.com/catalog/room.w800.webp?token=private', {
    headers: { cookie: 'session=private', authorization: 'Bearer private', referer: 'https://linearbits.com/private', range: 'bytes=0-1' },
  }), env());
  assert.equal(result.status, 206);
  assert.equal(result.headers.get('set-cookie'), null);
  assert.equal(result.headers.get('content-range'), 'bytes 0-1/100');
  assert.equal(await result.text(), 'ab');
});

test('does not return an SPA shell or follow a fallback redirect', async (t) => {
  for (const upstream of [
    new Response('<html>app</html>', { headers: { 'content-type': 'text/html' } }),
    new Response(null, { status: 302, headers: { location: 'https://linearbits.com/catalog/loop.webp' } }),
  ]) {
    t.mock.method(globalThis, 'fetch', async () => upstream);
    const result = await worker.fetch(new Request(url), env());
    assert.equal(result.status, 404);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    t.mock.restoreAll();
  }
});

test('origin failures are retryable and never cached as missing', async (t) => {
  for (const fail of [async () => { throw new Error('timeout'); }, async () => new Response('down', { status: 502 })]) {
    t.mock.method(globalThis, 'fetch', fail);
    const result = await worker.fetch(new Request(url), env());
    assert.equal(result.status, 503);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    t.mock.restoreAll();
  }
});

test('uses a configured HTTPS catalog fallback on a self-hosted deployment', async (t) => {
  const host = 'https://hub.example.test';
  t.mock.method(globalThis, 'fetch', async (target) => {
    assert.equal(target, host + new URL(url).pathname);
    return new Response('picture', { headers: { 'content-type': 'image/webp' } });
  });
  const result = await worker.fetch(new Request(url), { ...env(), HUB_ORIGIN: host });
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'picture');
});

test('refuses loopback, credentialed and self-routing origins', async () => {
  for (const HUB_ORIGIN of ['https://linearbits.com', 'http://127.0.0.1', 'https://user:secret@x.up.railway.app', origin + '/api', origin + '?key=secret']) {
    const result = await worker.fetch(new Request(url), { ...env(), HUB_ORIGIN });
    assert.equal(result.status, 503);
  }
});

test('serves byte ranges directly from R2 without buffering a full video', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected Railway call'); });
  const storage = env({ size: 100, httpEtag: '"v1"', etag: 'v1' });
  storage.ASSETS.get = async (key, options) => {
    assert.deepEqual(options.range, { offset: 0, length: 2 });
    return { body: 'ab' };
  };
  const result = await worker.fetch(new Request(url.replace('.webp', '.mp4'), { headers: { range: 'bytes=0-1' } }), storage);
  assert.equal(result.status, 206);
  assert.equal(result.headers.get('content-range'), 'bytes 0-1/100');
  assert.equal(await result.text(), 'ab');
});

test('caches immutable fallback objects so subsequent downloads avoid Railway', async (t) => {
  const stored = new Map();
  const previous = globalThis.caches;
  t.after(() => { if (previous === undefined) delete globalThis.caches; else globalThis.caches = previous; });
  globalThis.caches = { default: {
    put: async (request, response) => stored.set(request.url, response),
    match: async (request) => stored.get(request.url)?.clone(),
  } };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('picture', { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' } });
  });
  for (let i = 0; i < 2; i++) {
    assert.equal(await (await worker.fetch(new Request(url), env())).text(), 'picture');
  }
  assert.equal(calls, 1);
});

test('rejects noncatalog and encoded paths and writes', async () => {
  for (const path of ['/api/resumes/private', '/catalog/a%2fb.webp']) {
    assert.equal((await worker.fetch(new Request('https://linearbits.com' + path), env())).status, 404);
  }
  assert.equal((await worker.fetch(new Request(url, { method: 'POST', body: 'private' }), env())).status, 405);
});

test('cancels 404 catalog body before falling back to Hub', async (t) => {
  const storage = env();
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
    },
    cancel() {
      cancelled = true;
    },
  });
  const catalogWorker = await import('../assets-cdn/worker.js');
  t.mock.method(catalogWorker.default, 'fetch', async () => new Response(body, { status: 404 }));
  t.mock.method(globalThis, 'fetch', async () => new Response('hub-ok', { headers: { 'content-type': 'image/webp' } }));
  const res = await worker.fetch(new Request(url), storage);
  assert.equal(res.status, 200);
  assert.equal(cancelled, true);
  t.mock.restoreAll();
});

test('omits fallback content-length, does not forward Accept, and preserves Vary without caching Vary: Accept', async (t) => {
  const stored = new Map();
  const previous = globalThis.caches;
  t.after(() => { if (previous === undefined) delete globalThis.caches; else globalThis.caches = previous; });
  globalThis.caches = { default: {
    put: async (request, response) => stored.set(request.url, response),
    match: async (request) => stored.get(request.url)?.clone(),
  } };
  t.mock.method(globalThis, 'fetch', async (_target, init) => {
    assert.equal(init.headers.get('accept'), null, 'Accept must not be forwarded to HUB_ORIGIN');
    return new Response('decompressed-picture-bytes', {
      headers: {
        'content-type': 'image/webp',
        'content-length': '12',
        'cache-control': 'public, max-age=31536000, immutable',
        vary: 'Accept, Accept-Encoding',
      },
    });
  });

  const res = await worker.fetch(new Request(url, { headers: { accept: 'image/avif' } }), env());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-length'), null);
  assert.equal(res.headers.get('vary'), 'Accept, Accept-Encoding');
  assert.equal(await res.text(), 'decompressed-picture-bytes');
  assert.equal(stored.size, 0, 'responses with Vary: Accept must not enter shared caches.default');
});

test('falls back to Hub when primary catalog worker returns 503', async (t) => {
  const storage = env();
  storage.ASSETS.get = async () => {
    throw new Error('r2 transient outage');
  };
  t.mock.method(globalThis, 'fetch', async () => new Response('hub-fallback', { headers: { 'content-type': 'image/webp' } }));
  const res = await worker.fetch(new Request(url), storage);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'hub-fallback');
  t.mock.restoreAll();
});
