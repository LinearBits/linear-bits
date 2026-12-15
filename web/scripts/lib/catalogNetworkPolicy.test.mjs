import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loopbackNetworkViolation,
  parseLocalCatalogTarget,
  rewriteCatalogRequestUrl,
} from './catalogNetworkPolicy.mjs';

test('accepts only a credential-free loopback catalog target', () => {
  assert.equal(parseLocalCatalogTarget('http://127.0.0.1:4390').href, 'http://127.0.0.1:4390/');
  assert.equal(parseLocalCatalogTarget('http://[::1]:4390').href, 'http://[::1]:4390/');
  assert.equal(loopbackNetworkViolation('http://[::1]:4321/app.js', { required: true }), null);
  assert.throws(() => parseLocalCatalogTarget('https://assets.linearbits.com'), /loopback HTTP/);
  assert.throws(() => parseLocalCatalogTarget('http://user:secret@127.0.0.1:4390'), /credentials/);
});

test('rewrites only canonical catalog requests to the isolated fixture', () => {
  const target = parseLocalCatalogTarget('http://127.0.0.1:4390');
  assert.equal(
    rewriteCatalogRequestUrl(
      'https://assets.linearbits.com/catalog/memory-scenes/example.123.webp?x=1',
      target,
    ),
    'http://127.0.0.1:4390/catalog/memory-scenes/example.123.webp?x=1',
  );
  assert.equal(rewriteCatalogRequestUrl('https://example.com/catalog/x.webp', target), null);
});

test('fails every non-loopback request except an actively intercepted catalog request', () => {
  const target = parseLocalCatalogTarget('http://localhost:4390');
  assert.equal(
    loopbackNetworkViolation('http://127.0.0.1:4321/app.js', {
      required: true,
      catalogTarget: target,
    }),
    null,
  );
  assert.equal(
    loopbackNetworkViolation('https://assets.linearbits.com/catalog/example.webp', {
      required: true,
      catalogTarget: target,
    }),
    null,
  );
  assert.equal(
    loopbackNetworkViolation('https://analytics.example.test/collect', {
      required: true,
      catalogTarget: target,
    }),
    'non-loopback network request: https://analytics.example.test/collect',
  );
});
