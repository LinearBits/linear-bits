import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolveClientIp } from './clientIp.mjs';
import { isPadApiProxyPath } from './padApiProxy.mjs';
import { pathRedirect } from './redirects.mjs';
import { createCodeRunnerHandler } from './runner.mjs';
import { contentSecurityPolicy, staticSecurityHeaders } from './securityHeaders.mjs';
import {
  SINGLE_UNIT_REQUIRED_SECRETS,
  SINGLE_UNIT_RUN_ATTESTATION_SECRETS,
  prepareSingleUnitEnv,
} from './singleUnit.mjs';
import { isApiPath } from './spaShell.mjs';
import { productionReadinessState } from '../productionServer.mjs';
import { createJudgeHandler } from '../judgeServer.mjs';
import { judgeArtifacts } from '../../test-fixtures/judgeArtifacts.mjs';

describe('Step 3 runtime and proxy hardening', () => {
  it('forwards migration approval and persistent ERP signing keys from Compose', () => {
    const compose = readFileSync(new URL('../../../docker-compose.yml', import.meta.url), 'utf8');
    for (const variable of ['MIGRATIONS_APPROVED_THROUGH', 'JWT_PRIVATE_KEY', 'JWT_PUBLIC_KEY']) {
      assert.ok(compose.includes(variable + ': ${' + variable + ':-}'), variable);
    }
  });

  it('proxies ERP OpenAPI, docs, health, and file endpoints without capturing /erp/docs', () => {
    for (const p of [
      '/v1/files/t1/doc.pdf',
      '/v1/objects/public',
      '/v1/plugins/t1/p1/a.js',
      '/openapi.json',
      '/docs',
      '/docs/index.html',
      '/workerz',
      '/startupz',
    ]) {
      assert.equal(isPadApiProxyPath(p), true, `${p} must proxy to Pad/ERP`);
      assert.equal(isApiPath(p), true, `${p} must not fall back to SPA shell`);
    }
    assert.equal(isPadApiProxyPath('/erp/docs'), false);
    assert.equal(isApiPath('/erp/docs'), false);
  });

  it('never walks left past an invalid rightmost X-Forwarded-For hop', () => {
    const req = {
      headers: { 'x-forwarded-for': '203.0.113.10, not-an-ip' },
      socket: { remoteAddress: '10.0.0.5' },
    };
    assert.equal(resolveClientIp(req, { TRUST_PROXY_HEADERS: 'true' }), '10.0.0.5');
  });

  it('fails 503 immediately without rate-limiting when CODE_RUNNER_URL is unset', async () => {
    const handler = createCodeRunnerHandler({
      env: { CODE_RUNNER_RATE_LIMIT_MAX: '1', RUNNER_REQUIRE_SAME_ORIGIN: 'false' },
    });
    const server = createServer((req, res) => void handler(req, res));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      for (let i = 0; i < 3; i++) {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
        });
        assert.equal(res.status, 503);
      }
    } finally {
      server.close();
      await once(server, 'close');
    }
  });

  it('preserves named CSP hosts when VITE_API_SERVER_URL is "/" and suppresses HSTS on HTTP single-unit', () => {
    const csp = contentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_API_SERVER_URL: '/',
      VITE_SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1',
    });
    const connectSrc = csp.split(';').find((d) => d.trim().startsWith('connect-src')) ?? '';
    assert.match(connectSrc, /https:\/\/o0\.ingest\.sentry\.io/);
    assert.doesNotMatch(connectSrc, /\bhttps:\b/);

    const singleHeaders = staticSecurityHeaders({
      NODE_ENV: 'production',
      SINGLE_UNIT: 'true',
      VITE_API_SERVER_URL: '/',
    });
    assert.equal(singleHeaders['Strict-Transport-Security'], undefined);
  });

  it('redirects /home to / regardless of casing or session cookie while keeping query and hash', () => {
    assert.equal(pathRedirect({ method: 'GET', url: '/home', headers: {} }), '/');
    assert.equal(
      pathRedirect({
        method: 'GET',
        url: '/Home?tab=learn#hero',
        headers: { cookie: 'theme=dark; linear_pad_session=abc123' },
      }),
      '/?tab=learn#hero',
    );
  });

  it('auto-coordinates valid Ed25519 keypairs for judge in SINGLE_UNIT mode and gates /readyz on padApi.healthy', () => {
    const env = prepareSingleUnitEnv({
      SINGLE_UNIT: 'true',
      NODE_ENV: 'production',
      APP_ENV: 'development',
      PORT: '4455',
    });
    assert.equal(env.PAD_API_UPSTREAM, 'http://127.0.0.1:8070');
    assert.ok(env.RUN_CHALLENGE_VERIFY_KEYS);
    assert.ok(env.RUN_RESULT_SIGNING_KEY);
    assert.ok(env.APP_ENCRYPTION_KEY?.length === 64);

    const armedJudge = createJudgeHandler({
      artifacts: judgeArtifacts,
      env: {
        ...env,
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'tok',
      },
    });
    assert.equal(armedJudge.configurationStatus().configured, true);

    const optionalJudge = createJudgeHandler({ env, artifacts: judgeArtifacts });
    const unhealthy = productionReadinessState(
      true,
      optionalJudge.configurationStatus(),
      'single-unit',
      true,
      { configured: false },
      { configured: true, healthy: false },
      false,
    );
    assert.equal(unhealthy.ok, false);

    const healthy = productionReadinessState(
      true,
      optionalJudge.configurationStatus(),
      'single-unit',
      true,
      { configured: false },
      { configured: true, healthy: true },
      false,
    );
    assert.equal(healthy.ok, true);
  });
});

describe('single-unit secrets in production', () => {
  const ALL_SECRETS = [...SINGLE_UNIT_REQUIRED_SECRETS, ...SINGLE_UNIT_RUN_ATTESTATION_SECRETS];
  const sentinel = (key) => `sentinel-value-for-${key.toLowerCase()}`;
  const fullProductionEnv = () => ({
    SINGLE_UNIT: 'true',
    NODE_ENV: 'production',
    APP_ENV: 'production',
    ...Object.fromEntries(ALL_SECRETS.map((key) => [key, sentinel(key)])),
  });

  it('refuses to start when a required secret is missing, naming it but no value', () => {
    for (const key of ALL_SECRETS) {
      const env = { ...fullProductionEnv(), [key]: '  ' };
      assert.throws(
        () => prepareSingleUnitEnv(env),
        (error) => {
          assert.match(error.message, new RegExp(`\\b${key}\\b`));
          assert.doesNotMatch(error.message, /sentinel-value/);
          return true;
        },
        key,
      );
    }
  });

  it('treats Railway or NODE_ENV=production without APP_ENV as production', () => {
    for (const marker of [
      { RAILWAY_ENVIRONMENT_ID: 'env-1', APP_ENV: 'preview' },
      { NODE_ENV: 'production' },
    ]) {
      assert.throws(() => prepareSingleUnitEnv({ SINGLE_UNIT: 'true', ...marker }), /JWT_SECRET/);
    }
  });

  it('exits non-zero before starting any child process', () => {
    const env = { ...fullProductionEnv(), PATH: process.env.PATH, PORT: '0' };
    delete env.SECRETS_ENCRYPTION_KEY;
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('../productionServer.mjs', import.meta.url))],
      { env, encoding: 'utf8', timeout: 20_000 },
    );
    assert.notEqual(result.status, 0);
    assert.notEqual(result.status, null, 'the server started instead of exiting');
    assert.match(
      result.stderr,
      /Refusing to start in production without persistent secrets: SECRETS_ENCRYPTION_KEY\./,
    );
    assert.doesNotMatch(result.stderr + result.stdout, /sentinel-value/);
  });

  it('passes with every secret set, keeps them, and stops trusting proxy headers by default', () => {
    const input = fullProductionEnv();
    const env = prepareSingleUnitEnv(input);
    for (const key of ALL_SECRETS) assert.equal(env[key], input[key], key);
    assert.equal(env.TRUST_PROXY_HEADERS, 'false');
    assert.equal(env.METRICS_BEARER_TOKEN, undefined);
    assert.equal(
      prepareSingleUnitEnv({ ...input, TRUST_PROXY_HEADERS: 'true' }).TRUST_PROXY_HEADERS,
      'true',
    );
  });

  it('does not require run-attestation keys while the code runner is disabled', () => {
    const env = Object.fromEntries(
      Object.entries(fullProductionEnv()).filter(([key]) => !key.startsWith('RUN_')),
    );
    assert.doesNotThrow(() => prepareSingleUnitEnv({ ...env, CODE_RUNNER_DISABLED: 'true' }));
    assert.throws(() => prepareSingleUnitEnv(env), /RUN_CHALLENGE_SIGNING_KEY/);
  });

  it('still generates ephemeral keys for local and preview runs', () => {
    for (const appEnv of [undefined, 'development', 'preview']) {
      const env = prepareSingleUnitEnv({ SINGLE_UNIT: 'true', APP_ENV: appEnv });
      for (const key of [...ALL_SECRETS, 'METRICS_BEARER_TOKEN'])
        assert.ok(env[key], `${appEnv}: ${key}`);
      assert.equal(env.TRUST_PROXY_HEADERS, 'true');
    }
  });
});
