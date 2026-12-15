import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  EDGE_SETTINGS,
  SINGLE_UNIT_REQUIRED_SECRETS,
  SINGLE_UNIT_RUN_ATTESTATION_SECRETS,
  edgeConfigProblems,
  loadEdgeConfig,
  productionDeploy,
} from './config.mjs';

const HERE = new URL('./', import.meta.url);
const SCRIPTS = new URL('../', import.meta.url);

/** The edge server's own modules: entry points plus production-server/. */
function edgeModules() {
  const own = readdirSync(HERE)
    .filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'))
    .map((name) => new URL(name, HERE));
  return [...own, new URL('productionServer.mjs', SCRIPTS), new URL('judgeServer.mjs', SCRIPTS)];
}

const productionEnv = (extra = {}) => ({
  APP_ENV: 'production',
  PAD_API_UPSTREAM: 'http://pad.railway.internal:8080',
  CODE_RUNNER_URL: 'https://runner.example.test/api/v2',
  CODE_RUNNER_AUTH_TOKEN: 'sentinel-token',
  RUNNER_SESSION_SECRET: 'sentinel-secret',
  ...extra,
});

describe('edge server configuration', () => {
  it('is the only edge module that reads process.env', () => {
    for (const url of edgeModules()) {
      const file = fileURLToPath(url);
      if (file.endsWith('/config.mjs')) continue;
      assert.doesNotMatch(readFileSync(url, 'utf8'), /\bprocess\.env\b/, file);
    }
  });

  it('lists every variable an edge module reads', () => {
    const known = new Set([
      ...Object.values(EDGE_SETTINGS).flat(),
      ...SINGLE_UNIT_REQUIRED_SECRETS,
      ...SINGLE_UNIT_RUN_ATTESTATION_SECRETS,
    ]);
    const unlisted = new Set();
    for (const url of edgeModules()) {
      const source = readFileSync(url, 'utf8');
      for (const [, name] of source.matchAll(/\b(?:env|rawEnv|next)\??\.([A-Z][A-Z0-9_]+)\b/g)) {
        if (!known.has(name)) unlisted.add(`${fileURLToPath(url)}: ${name}`);
      }
    }
    assert.deepEqual([...unlisted], []);
  });

  it('starts a complete production edge and reports its settings', () => {
    const config = loadEdgeConfig(productionEnv({ PORT: '8080', BIND_ADDRESS: ' ::1 ' }));
    assert.equal(config.production, true);
    assert.equal(config.publicPort, 8080);
    assert.equal(config.staticPort, 4456);
    assert.equal(config.bindAddress, '::1');
    assert.equal(config.singleUnit, false);
    assert.equal(config.startBackend, true);
  });

  it('refuses production without a usable Pad API upstream, naming no value', () => {
    for (const [upstream, reason] of [
      [undefined, /PAD_API_UPSTREAM is not set/],
      ['ftp://pad.internal', /PAD_API_UPSTREAM is rejected \(unsupported-scheme\)/],
      ['https://linearbits.com', /PAD_API_UPSTREAM is rejected \(public-host\)/],
    ]) {
      const env = productionEnv({ PAD_API_UPSTREAM: upstream });
      assert.throws(() => loadEdgeConfig(env), reason);
    }
    assert.throws(
      () => loadEdgeConfig(productionEnv({ PAD_API_UPSTREAM: '' })),
      (error) => !/sentinel/.test(error.message),
    );
  });

  it('refuses production with an armed but unconfigured code runner', () => {
    assert.throws(
      () => loadEdgeConfig(productionEnv({ CODE_RUNNER_URL: '' })),
      /code runner is not configured \(missing-url\)/,
    );
    assert.throws(
      () => loadEdgeConfig(productionEnv({ CODE_RUNNER_AUTH_TOKEN: '' })),
      /missing-auth-token/,
    );
    assert.throws(
      () => loadEdgeConfig(productionEnv({ RUNNER_SESSION_SECRET: ' ' })),
      /RUNNER_SESSION_SECRET is required/,
    );
    const disabled = productionEnv({ CODE_RUNNER_DISABLED: 'true', CODE_RUNNER_URL: '' });
    assert.doesNotThrow(() => loadEdgeConfig(disabled));
  });

  it('reports every production problem at once', () => {
    const problems = edgeConfigProblems({ APP_ENV: 'production' });
    assert.equal(problems.length, 2);
  });

  it('lets a single unit without CODE_RUNNER_URL run without the runner', () => {
    const env = productionEnv({ SINGLE_UNIT: 'true', CODE_RUNNER_URL: '' });
    assert.doesNotThrow(() => loadEdgeConfig(env));
  });

  it('stays lenient outside production and for an explicit non-production APP_ENV', () => {
    for (const env of [
      {},
      { APP_ENV: 'development', NODE_ENV: 'production' },
      { APP_ENV: 'preview' },
    ]) {
      assert.equal(productionDeploy(env), false, JSON.stringify(env));
      assert.doesNotThrow(() => loadEdgeConfig(env));
    }
    assert.equal(productionDeploy({ NODE_ENV: 'production' }), true);
    assert.equal(productionDeploy({ RAILWAY_ENVIRONMENT_ID: 'env-1', APP_ENV: 'preview' }), true);
  });

  it('refuses equal public and static ports everywhere', () => {
    assert.throws(() => loadEdgeConfig({ PORT: '5000', STATIC_PORT: '5000' }), /must be different/);
  });
});
