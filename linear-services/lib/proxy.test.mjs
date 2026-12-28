import assert from 'node:assert/strict';
import test from 'node:test';
import { configuredHttpsUrl } from './proxy.mjs';

test('configuredHttpsUrl accepts public HTTPS origins and optional paths', () => {
  assert.equal(configuredHttpsUrl('https://origin.example.test')?.origin, 'https://origin.example.test');
  assert.equal(configuredHttpsUrl('  https://origin.example.test/  ')?.pathname, '/');
  assert.equal(configuredHttpsUrl('https://origin.example.test/catalog', { allowPath: true })?.pathname, '/catalog');
  assert.equal(configuredHttpsUrl('https://origin.example.test/catalog'), null);
});

test('configuredHttpsUrl rejects non-HTTPS, credentials, query, hash, and empty inputs', () => {
  for (const bad of [
    undefined,
    null,
    '',
    '   ',
    42,
    'not-a-url',
    'http://origin.example.test',
    'https://user:pass@origin.example.test',
    'https://origin.example.test?foo=bar',
    'https://origin.example.test#frag',
  ]) {
    assert.equal(configuredHttpsUrl(bad, { allowPath: true }), null, `expected reject for ${String(bad)}`);
  }
});

test('configuredHttpsUrl rejects loopback, internal, private IPv4, and restricted IPv6 hosts', () => {
  for (const host of [
    'localhost',
    'app.local',
    'postgres.railway.internal',
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '[::]',
    '[::1]',
    '[fe80::1]',
    '[fc00::1]',
    '[fd12:3456::1]',
    '[::ffff:127.0.0.1]',
  ]) {
    assert.equal(configuredHttpsUrl(`https://${host}`), null, `expected reject for ${host}`);
  }
});
