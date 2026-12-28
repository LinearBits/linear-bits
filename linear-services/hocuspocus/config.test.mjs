import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { RELAY_SETTINGS, loadRelayConfig, readRelayConfig } from './config.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const runtimeModules = () =>
  readdirSync(HERE).filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'));

const SECRET = 'sentinel-relay-secret';
const deployed = (extra = {}) => ({
  HOCUSPOCUS_AUTH_SECRET: SECRET,
  HOCUSPOCUS_ALLOWED_ORIGINS: 'https://linearbits.example',
  HOCUSPOCUS_AUTHZ_URL: 'http://pad.internal/api/collab/authz',
  DATABASE_URL: 'postgres://relay.internal/pad',
  HOCUSPOCUS_HOSTED: '1',
  ...extra,
});

test('config.mjs is the only relay module that reads process.env', () => {
  for (const name of runtimeModules()) {
    if (name === 'config.mjs') continue;
    const source = readFileSync(new URL(name, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bprocess\.env\b/, name);
  }
});

test('RELAY_SETTINGS lists every variable config.mjs reads', () => {
  const source = readFileSync(new URL('config.mjs', import.meta.url), 'utf8');
  const read = new Set([...source.matchAll(/\benv\.([A-Z][A-Z0-9_]+)\b/g)].map((m) => m[1]));
  for (const name of read) assert.ok(RELAY_SETTINGS.includes(name), name);
});

test('a complete hosted relay loads with its defaults', () => {
  const config = loadRelayConfig(deployed({ PORT: '8080' }));
  assert.equal(config.port, 8080);
  assert.equal(config.bindAddress, '0.0.0.0');
  assert.equal(config.hostedDeploy, true);
  assert.equal(config.requireDurableStore, true);
  assert.deepEqual(config.allowedOrigins, ['https://linearbits.example']);
  assert.equal(config.authzIntervalMs, 60_000);
  assert.equal(config.storeDebounceMs, 2000);
  assert.equal(config.trustProxyHeaders, false);
  assert.equal(
    loadRelayConfig(deployed({ PORT: '8080', HOCUSPOCUS_TRUST_PROXY_HEADERS: 'true' }))
      .trustProxyHeaders,
    true,
  );
  assert.ok(Object.isFrozen(config));
});

test('local development may run without a secret only when it says so', () => {
  assert.throws(() => loadRelayConfig({}), /HOCUSPOCUS_AUTH_SECRET is not set/);
  const config = loadRelayConfig({ HOCUSPOCUS_ALLOW_INSECURE: 'true' });
  assert.equal(config.bindAddress, '127.0.0.1');
  assert.equal(config.requireDurableStore, false);
});

test('a hosted relay refuses HOCUSPOCUS_ALLOW_INSECURE without a secret', () => {
  const env = deployed({ HOCUSPOCUS_AUTH_SECRET: '', HOCUSPOCUS_ALLOW_INSECURE: 'true' });
  assert.throws(
    () => loadRelayConfig(env),
    /HOCUSPOCUS_ALLOW_INSECURE is for local development only/,
  );
});

test('a deployed relay reports every missing value at once, naming no value', () => {
  const env = { HOCUSPOCUS_AUTH_SECRET: SECRET, RAILWAY_ENVIRONMENT_ID: 'env-1', PORT: 'abc' };
  assert.throws(
    () => loadRelayConfig(env),
    (error) => {
      const lines = error.message.split('\n');
      assert.equal(lines.length, 4, error.message);
      assert.match(error.message, /invalid port: abc/);
      assert.match(error.message, /HOCUSPOCUS_ALLOWED_ORIGINS is required/);
      assert.match(error.message, /HOCUSPOCUS_AUTHZ_URL is required/);
      assert.match(error.message, /DATABASE_URL is required/);
      assert.doesNotMatch(error.message, new RegExp(SECRET));
      return true;
    },
  );
});

test('an origin allowlist alone makes the relay a deployed one', () => {
  const config = readRelayConfig({ HOCUSPOCUS_ALLOWED_ORIGINS: 'https://a.example' });
  assert.equal(config.hostedDeploy, false);
  assert.equal(config.requireDurableStore, true);
});
