import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.join(here, 'worker.js'), 'utf8');

describe('assets-cdn worker source contract', () => {
  it('only serves catalog paths with immutable cache', () => {
    assert.match(source, /CATALOG_PREFIX = 'catalog\/'/);
    assert.match(source, /max-age=31536000, immutable/);
    assert.match(source, /Access-Control-Allow-Origin': '\*'/);
  });

  it('rejects path traversal markers', () => {
    assert.match(source, /includes\('\.\.'\)/);
  });

  it('serves catalog MP4 files with their media type', () => {
    assert.match(source, /endsWith\('\.mp4'\).*'video\/mp4'/s);
  });

  it('serves catalog GIF files with their media type', () => {
    assert.match(source, /endsWith\('\.gif'\).*'image\/gif'/s);
  });
});

const { default: worker } = await import('./worker.js');

function fakeBucket(objects) {
  const calls = [];
  const meta = (key) => ({
    etag: `etag-${key}`,
    httpEtag: `"etag-${key}"`,
    size: objects[key].length,
    httpMetadata: { contentType: key.endsWith('.mp4') ? 'video/mp4' : 'image/webp' },
  });
  return {
    calls,
    async head(key) {
      calls.push(['head', key]);
      return objects[key] ? meta(key) : null;
    },
    async get(key, options) {
      calls.push(options?.range ? ['get', key, options.range] : ['get', key]);
      if (!objects[key]) return null;
      // Like R2: a failed etagMatches precondition comes back without a body.
      if (options?.onlyIf?.etagMatches && options.onlyIf.etagMatches !== `etag-${key}`) {
        return meta(key);
      }
      if (options?.range) {
        const { offset, length } = options.range;
        return {
          ...meta(key),
          range: options.range,
          body: new Blob([objects[key].slice(offset, offset + length)]).stream(),
        };
      }
      const tag = options?.onlyIf?.get?.('If-None-Match');
      if (tag && tag.replace(/^W\//, '') === `"etag-${key}"`) return meta(key);
      // Like R2: a failed If-Match precondition also comes back without a body.
      const match = options?.onlyIf?.get?.('If-Match');
      if (match && match !== `"etag-${key}"`) return meta(key);
      return { ...meta(key), body: new Blob([objects[key]]).stream() };
    },
  };
}

function fakeCache() {
  const store = new Map();
  return {
    store,
    async match(request) {
      const hit = store.get(request.url);
      if (!hit) return undefined;
      const range = request.headers.get('Range');
      if (!range || !hit.headers.has('Content-Length')) return hit.clone();
      const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(range);
      const body = await hit.clone().arrayBuffer();
      const headers = new Headers(hit.headers);
      headers.set('Content-Length', String(Number(end) - Number(start) + 1));
      headers.set('Content-Range', `bytes ${start}-${end}/${body.byteLength}`);
      return new Response(body.slice(Number(start), Number(end) + 1), { status: 206, headers });
    },
    async put(request, response) {
      store.set(request.url, response);
    },
  };
}

const URL_WEBP = 'https://assets.linearbits.com/catalog/plates/room.abc123.webp';
const URL_MP4 = 'https://assets.linearbits.com/catalog/memory-rooms/arrays/two-sum.abc123.mp4';
const KEY_MP4 = 'catalog/memory-rooms/arrays/two-sum.abc123.mp4';
const ETAG_MP4 = `"etag-${KEY_MP4}"`;
const VIDEO = '0123456789abcdefghij';
const URL_PORTRAIT =
  'https://assets.linearbits.com/catalog/pattern-verse/city-cast/portraits/h.abc123.webp';

function fakeImages(calls) {
  return {
    input() {
      return {
        transform({ width }) {
          calls.push(width);
          return {
            async output() {
              return {
                response({ headers }) {
                  return new Response(`resized-${width}`, {
                    headers: { ...headers, 'Content-Type': 'image/webp' },
                  });
                },
              };
            },
          };
        },
      };
    },
  };
}

describe('assets-cdn worker behavior', () => {
  it('serves only fixed portrait widths and caches each transformed response', async () => {
    const bucket = fakeBucket({ 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp': 'original' });
    const calls = [];
    const cache = fakeCache();
    globalThis.caches = { default: cache };
    try {
      const env = { ASSETS: bucket, IMAGES: fakeImages(calls) };
      const first = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512`), env);
      assert.equal(await first.text(), 'resized-512');
      assert.equal(first.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
      const repeated = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512&ignored=1`), env);
      assert.equal(await repeated.text(), 'resized-512');
      const secondWidth = await worker.fetch(new Request(`${URL_PORTRAIT}?w=768`), env);
      assert.equal(await secondWidth.text(), 'resized-768');
      const unsupported = await worker.fetch(new Request(`${URL_PORTRAIT}?w=999`), env);
      assert.equal(await unsupported.text(), 'original');
      assert.deepEqual(calls, [512, 768]);
      assert.equal(bucket.calls.filter(([operation]) => operation === 'get').length, 3);
      assert.equal(cache.store.size, 3);
    } finally {
      delete globalThis.caches;
    }
  });

  it('does not advertise the original content length for a transformed HEAD', async () => {
    const bucket = fakeBucket({ 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp': 'original' });
    const response = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512`, { method: 'HEAD' }), {
      ASSETS: bucket,
      IMAGES: fakeImages([]),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Length'), null);
    assert.equal(response.headers.get('ETag'), null);
    assert.deepEqual(bucket.calls, [['head', 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp']]);
  });

  it('keeps the original portrait available without an Images binding', async () => {
    const bucket = fakeBucket({ 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp': 'original' });
    const response = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512`), { ASSETS: bucket });
    assert.equal(await response.text(), 'original');
  });

  it('falls back without caching when a portrait transform fails', async () => {
    const bucket = fakeBucket({ 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp': 'original' });
    const cache = fakeCache();
    globalThis.caches = { default: cache };
    try {
      const response = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512`), {
        ASSETS: bucket,
        IMAGES: {
          input() {
            throw new Error('temporarily unavailable');
          },
        },
      });
      assert.equal(await response.text(), 'original');
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(cache.store.size, 0);
      assert.equal(bucket.calls.filter(([operation]) => operation === 'get').length, 2);
    } finally {
      delete globalThis.caches;
    }
  });

  it('answers HEAD from object metadata without reading the body', async () => {
    const bucket = fakeBucket({ 'catalog/plates/room.abc123.webp': 'bytes' });
    const response = await worker.fetch(new Request(URL_WEBP, { method: 'HEAD' }), {
      ASSETS: bucket,
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('ETag'), '"etag-catalog/plates/room.abc123.webp"');
    assert.deepEqual(bucket.calls, [['head', 'catalog/plates/room.abc123.webp']]);
  });

  it('answers a matching revalidation with 304 and no body', async () => {
    const bucket = fakeBucket({ 'catalog/plates/room.abc123.webp': 'bytes' });
    const response = await worker.fetch(
      new Request(URL_WEBP, {
        headers: { 'If-None-Match': '"etag-catalog/plates/room.abc123.webp"' },
      }),
      { ASSETS: bucket },
    );
    assert.equal(response.status, 304);
    assert.equal(await response.text(), '');
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  });

  it('never answers 304 to a request whose only precondition is If-Match', async () => {
    const bucket = fakeBucket({ 'catalog/plates/room.abc123.webp': 'bytes' });
    const response = await worker.fetch(
      new Request(URL_WEBP, { headers: { 'If-Match': '"some-other-version"' } }),
      { ASSETS: bucket },
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'bytes');
  });

  it('serves repeat GETs from the edge cache without touching R2', async () => {
    const bucket = fakeBucket({ 'catalog/plates/room.abc123.webp': 'bytes' });
    const cache = fakeCache();
    globalThis.caches = { default: cache };
    try {
      const first = await worker.fetch(new Request(URL_WEBP), { ASSETS: bucket });
      assert.equal(await first.text(), 'bytes');
      const second = await worker.fetch(new Request(URL_WEBP), { ASSETS: bucket });
      assert.equal(second.status, 200);
      assert.equal(await second.text(), 'bytes');
      assert.equal(bucket.calls.filter(([op]) => op === 'get').length, 1);

      const busted = await worker.fetch(new Request(`${URL_WEBP}?v=${Date.now()}`), {
        ASSETS: bucket,
      });
      assert.equal(await busted.text(), 'bytes');
      assert.equal(bucket.calls.filter(([op]) => op === 'get').length, 1);

      const revalidated = await worker.fetch(
        new Request(URL_WEBP, {
          headers: { 'If-None-Match': 'W/"etag-catalog/plates/room.abc123.webp"' },
        }),
        { ASSETS: bucket },
      );
      assert.equal(revalidated.status, 304);
    } finally {
      delete globalThis.caches;
    }
  });

  it('never lets the health answer be cached', async () => {
    const response = await worker.fetch(new Request('https://assets.linearbits.com/healthz'), {
      ASSETS: fakeBucket({}),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });

  it('serves the object when the cache read and write both fail', async () => {
    const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
    globalThis.caches = {
      default: {
        async match() { throw new Error('cache unavailable'); },
        async put() { throw new Error('cache write failed'); },
      },
    };
    try {
      const response = await worker.fetch(new Request(URL_MP4), { ASSETS: bucket });
      assert.equal(response.status, 200);
      assert.equal(await response.text(), VIDEO);
    } finally {
      delete globalThis.caches;
    }
  });

  it('never caches a missing object', async () => {
    const bucket = fakeBucket({});
    const cache = fakeCache();
    globalThis.caches = { default: cache };
    try {
      const response = await worker.fetch(new Request(URL_WEBP), { ASSETS: bucket });
      assert.equal(response.status, 404);
      assert.equal(cache.store.size, 0);
    } finally {
      delete globalThis.caches;
    }
  });

  describe('byte ranges', () => {
    const fetchRange = (bucket, headers, url = URL_MP4) =>
      worker.fetch(new Request(url, { headers }), { ASSETS: bucket });

    it('advertises range support on whole objects and their HEAD', async () => {
      const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
      const whole = await fetchRange(bucket, {});
      assert.equal(whole.status, 200);
      assert.equal(whole.headers.get('Accept-Ranges'), 'bytes');
      assert.equal(whole.headers.get('Content-Range'), null);
      assert.equal(whole.headers.get('Content-Length'), String(VIDEO.length));
      assert.equal(await whole.text(), VIDEO);
      const head = await worker.fetch(new Request(URL_MP4, { method: 'HEAD' }), { ASSETS: bucket });
      assert.equal(head.headers.get('Accept-Ranges'), 'bytes');
    });

    it('answers the three single-range forms with 206 and the matching slice', async () => {
      for (const [range, slice, contentRange] of [
        // Safari's probe, then a mid-file seek, an open end, and a suffix.
        ['bytes=0-1', '01', 'bytes 0-1/20'],
        ['bytes=5-9', '56789', 'bytes 5-9/20'],
        ['bytes=10-', 'abcdefghij', 'bytes 10-19/20'],
        ['bytes=0-', VIDEO, 'bytes 0-19/20'],
        ['bytes=-4', 'ghij', 'bytes 16-19/20'],
        // An end past the object is clamped, not refused.
        ['bytes=15-999', 'fghij', 'bytes 15-19/20'],
        ['bytes=-999', VIDEO, 'bytes 0-19/20'],
      ]) {
        const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
        const response = await fetchRange(bucket, { Range: range });
        assert.equal(response.status, 206, range);
        assert.equal(response.headers.get('Content-Range'), contentRange, range);
        assert.equal(response.headers.get('Content-Length'), String(slice.length), range);
        assert.equal(response.headers.get('Accept-Ranges'), 'bytes', range);
        assert.equal(response.headers.get('Content-Type'), 'video/mp4', range);
        assert.equal(response.headers.get('ETag'), ETAG_MP4, range);
        assert.equal(
          response.headers.get('Cache-Control'),
          'public, max-age=31536000, immutable',
          range,
        );
        assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*', range);
        assert.equal(await response.text(), slice, range);
        // Only the requested bytes are read from R2, never the whole object.
        const reads = bucket.calls.filter(([operation]) => operation === 'get');
        assert.equal(reads.length, 1, range);
        assert.deepEqual(
          reads[0][2],
          { offset: VIDEO.indexOf(slice), length: slice.length },
          range,
        );
      }
    });

    it('answers an unsatisfiable range with 416 and the object size', async () => {
      for (const range of ['bytes=20-', 'bytes=20-25', 'bytes=999-', 'bytes=-0']) {
        const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
        const response = await fetchRange(bucket, { Range: range });
        assert.equal(response.status, 416, range);
        assert.equal(response.headers.get('Content-Range'), 'bytes */20', range);
        assert.equal(await response.text(), '', range);
        assert.doesNotMatch(response.headers.get('Cache-Control') ?? '', /immutable/, range);
        assert.equal(bucket.calls.filter(([operation]) => operation === 'get').length, 0, range);
      }
    });

    it('serves the whole object for a range form it does not support', async () => {
      for (const range of ['bytes=0-1,5-6', 'items=0-1', 'bytes=5-2', 'bytes=-', 'bytes=a-b']) {
        const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
        const response = await fetchRange(bucket, { Range: range });
        assert.equal(response.status, 200, range);
        assert.equal(response.headers.get('Content-Range'), null, range);
        assert.equal(await response.text(), VIDEO, range);
      }
    });

    it('honors If-Range: the range for the same version, the whole object otherwise', async () => {
      const current = await fetchRange(fakeBucket({ [KEY_MP4]: VIDEO }), {
        Range: 'bytes=5-9',
        'If-Range': ETAG_MP4,
      });
      assert.equal(current.status, 206);
      assert.equal(await current.text(), '56789');
      for (const stale of ['"an-older-version"', `W/${ETAG_MP4}`, 'Wed, 21 Oct 2015 07:28:00 GMT']) {
        const response = await fetchRange(fakeBucket({ [KEY_MP4]: VIDEO }), {
          Range: 'bytes=5-9',
          'If-Range': stale,
        });
        assert.equal(response.status, 200, stale);
        assert.equal(await response.text(), VIDEO, stale);
      }
    });

    it('lets a matching If-None-Match win over the range', async () => {
      const response = await fetchRange(fakeBucket({ [KEY_MP4]: VIDEO }), {
        Range: 'bytes=5-9',
        'If-None-Match': ETAG_MP4,
      });
      assert.equal(response.status, 304);
      assert.equal(await response.text(), '');
    });

    it('answers 404 for a range of a missing object', async () => {
      const response = await fetchRange(fakeBucket({}), { Range: 'bytes=0-1' });
      assert.equal(response.status, 404);
    });

    it('serves warm ranges and metadata from a cached whole object without touching R2', async () => {
      const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
      const cache = fakeCache();
      globalThis.caches = { default: cache };
      try {
        const partial = await fetchRange(bucket, { Range: 'bytes=0-1' });
        assert.equal(partial.status, 206);
        assert.equal(await partial.text(), '01');
        assert.equal(cache.store.size, 0, 'a 206 must not become the cached object');

        // The whole object is still cached as before, and still comes back whole.
        const whole = await fetchRange(bucket, {});
        assert.equal(await whole.text(), VIDEO);
        assert.equal(cache.store.size, 1);
        const stored = [...cache.store.values()][0];
        assert.equal(stored.status, 200);
        assert.equal(stored.headers.get('Content-Range'), null);

        const originCalls = bucket.calls.length;
        const seek = await fetchRange(bucket, { Range: 'bytes=10-14' });
        assert.equal(seek.status, 206);
        assert.equal(seek.headers.get('Content-Range'), 'bytes 10-14/20');
        assert.equal(await seek.text(), 'abcde');
        const conditional = await fetchRange(bucket, { Range: 'bytes=10-14', 'If-None-Match': ETAG_MP4 });
        assert.equal(conditional.status, 304);
        const stale = await fetchRange(bucket, { Range: 'bytes=10-14', 'If-Range': '"stale"' });
        assert.equal(stale.status, 200);
        assert.equal(await stale.text(), VIDEO);
        const invalid = await fetchRange(bucket, { Range: 'bytes=99-100' });
        assert.equal(invalid.status, 416);
        const head = await worker.fetch(new Request(URL_MP4, { method: 'HEAD' }), { ASSETS: bucket });
        assert.equal(head.headers.get('Content-Length'), '20');
        assert.equal(await head.text(), '');
        assert.equal(cache.store.size, 1);
        const again = await fetchRange(bucket, {});
        assert.equal(again.status, 200);
        assert.equal(await again.text(), VIDEO);
        assert.equal(bucket.calls.length, originCalls);
      } finally {
        delete globalThis.caches;
      }
    });

    it('serves the whole object when it changes between measuring and reading', async () => {
      const bucket = fakeBucket({ [KEY_MP4]: VIDEO });
      const head = bucket.head.bind(bucket);
      bucket.head = async (key) => ({ ...(await head(key)), etag: 'a-version-since-replaced' });
      const cache = fakeCache();
      await cache.put(
        new Request(URL_MP4, { method: 'GET' }),
        new Response('stale-cached-video', { status: 200 }),
      );
      globalThis.caches = { default: cache };
      try {
        const response = await fetchRange(bucket, { Range: 'bytes=5-9' });
        assert.equal(response.status, 200);
        assert.equal(await response.text(), VIDEO);
      } finally {
        delete globalThis.caches;
      }
    });

    it('enforces extension-based Content-Type and sandboxes SVG responses', async () => {
      const svgKey = 'catalog/plates/diagram.abc123.svg';
      const bucket = fakeBucket({ [svgKey]: '<svg></svg>' });
      const get = bucket.get.bind(bucket);
      bucket.get = async (key, options) => {
        const res = await get(key, options);
        return res ? { ...res, httpMetadata: { contentType: 'text/html' } } : null;
      };
      const response = await worker.fetch(
        new Request(`https://assets.linearbits.com/${svgKey}`),
        { ASSETS: bucket },
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type'), 'image/svg+xml');
      assert.match(response.headers.get('Content-Security-Policy') ?? '', /sandbox/);
    });

    it('ignores a range on a resized portrait', async () => {
      const key = 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp';
      const response = await worker.fetch(
        new Request(`${URL_PORTRAIT}?w=512`, { headers: { Range: 'bytes=0-1' } }),
        { ASSETS: fakeBucket({ [key]: 'original' }), IMAGES: fakeImages([]) },
      );
      assert.equal(response.status, 200);
      assert.equal(await response.text(), 'resized-512');
    });

    it('cancels unconsumed portrait and error transform streams when falling back', async () => {
      const key = 'catalog/pattern-verse/city-cast/portraits/h.abc123.webp';
      let objectCancelled = false;
      let resizedCancelled = false;
      let gets = 0;
      const bucket = {
        async head() {
          return null;
        },
        async get() {
          gets += 1;
          if (gets === 1) {
            return {
              body: new ReadableStream({
                cancel() {
                  objectCancelled = true;
                },
              }),
              size: 8,
              etag: 'e1',
              httpEtag: '"e1"',
            };
          }
          return { body: 'fallback-original', size: 17, etag: 'e1', httpEtag: '"e1"' };
        },
      };
      const images = {
        input() {
          return {
            transform() {
              return {
                async output() {
                  return {
                    response() {
                      return new Response(
                        new ReadableStream({
                          cancel() {
                            resizedCancelled = true;
                          },
                        }),
                        { status: 502 },
                      );
                    },
                  };
                },
              };
            },
          };
        },
      };
      const response = await worker.fetch(new Request(`${URL_PORTRAIT}?w=512`), {
        ASSETS: bucket,
        IMAGES: images,
      });
      assert.equal(response.status, 200);
      assert.equal(await response.text(), 'fallback-original');
      assert.equal(resizedCancelled, true);
      assert.equal(objectCancelled, true);
    });

    it('returns 503 with CORS and request id when R2 throws instead of crashing with 1101', async () => {
      const failingBucket = {
        async head() {
          throw new Error('r2 head outage');
        },
        async get() {
          throw new Error('r2 get outage');
        },
      };
      for (const method of ['GET', 'HEAD']) {
        const response = await worker.fetch(new Request(URL_WEBP, { method }), {
          ASSETS: failingBucket,
        });
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.ok(response.headers.get('x-request-id'));
      }
    });
  });
});
