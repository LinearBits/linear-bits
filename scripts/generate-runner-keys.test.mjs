import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { createJudgeHandler } from '../web/scripts/judgeServer.mjs';
import { createPublicRequestHandler } from '../web/scripts/productionServer.mjs';
import { judgeArtifacts } from '../web/test-fixtures/judgeArtifacts.mjs';

const script = fileURLToPath(new URL('./release/generate-runner-keys.mjs', import.meta.url));

function publicKeyFromSeed(seed) {
  const raw = Buffer.from(seed, 'base64');
  assert.equal(raw.length, 32);
  const key = createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), raw]),
    type: 'pkcs8',
    format: 'der',
  });
  return createPublicKey(key)
    .export({ type: 'spki', format: 'der' })
    .subarray(-32)
    .toString('base64');
}

test('creates separate private files that configure the API and production Learn judge', async (t) => {
  const parent = mkdtempSync(path.join(tmpdir(), 'runner-key-test-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const destination = path.join(parent, 'keys');
  const result = spawnSync(process.execPath, [script, destination], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'Created pad-api.env and learn-hub.env.\n');
  assert.equal(statSync(destination).mode & 0o777, 0o700);

  const apiPath = path.join(destination, 'pad-api.env');
  const hubPath = path.join(destination, 'learn-hub.env');
  assert.equal(statSync(apiPath).mode & 0o777, 0o600);
  assert.equal(statSync(hubPath).mode & 0o777, 0o600);
  const apiText = readFileSync(apiPath, 'utf8');
  const hubText = readFileSync(hubPath, 'utf8');
  const api = parseEnv(apiText);
  const hub = parseEnv(hubText);
  assert.equal(api.RUN_RESULT_SIGNING_KEY, undefined);
  assert.equal(hub.RUN_CHALLENGE_SIGNING_KEY, undefined);
  assert.ok(
    api.RUN_CHALLENGE_SIGNING_KEY !== hub.RUN_RESULT_SIGNING_KEY,
    'The signing seeds differ',
  );
  assert.notEqual(api.RUN_CHALLENGE_SIGNING_KID, hub.RUN_RESULT_SIGNING_KID);
  assert.equal(
    hub.RUN_CHALLENGE_VERIFY_KEYS,
    `${api.RUN_CHALLENGE_SIGNING_KID}:${publicKeyFromSeed(api.RUN_CHALLENGE_SIGNING_KEY)}`,
  );
  assert.equal(
    api.RUN_RESULT_VERIFY_KEYS,
    `${hub.RUN_RESULT_SIGNING_KID}:${publicKeyFromSeed(hub.RUN_RESULT_SIGNING_KEY)}`,
  );
  assert.match(api.RUNNER_SESSION_SECRET, /^[a-f0-9]{64}$/);
  assert.ok(hub.RUNNER_SESSION_SECRET === api.RUNNER_SESSION_SECRET, 'The session secret matches');

  const staticServer = createServer((_request, response) => {
    response.setHeader('Content-Type', 'text/html');
    response.end('<div id="root"></div>');
  });
  staticServer.listen(0, '127.0.0.1');
  await once(staticServer, 'listening');
  t.after(() => new Promise((resolve) => staticServer.close(resolve)));
  const staticPort = staticServer.address().port;
  const env = {
    ...hub,
    NODE_ENV: 'production',
    PAD_API_UPSTREAM: `http://127.0.0.1:${staticPort}`,
    CODE_RUNNER_URL: 'https://runner.example.invalid/api/v2',
    CODE_RUNNER_AUTH_TOKEN: 'synthetic-gateway-token',
  };
  const publicServer = createServer(
    createPublicRequestHandler({
      env,
      staticPort,
      trustedJudge: createJudgeHandler({ env, artifacts: judgeArtifacts }),
    }),
  );
  publicServer.listen(0, '127.0.0.1');
  await once(publicServer, 'listening');
  t.after(() => new Promise((resolve) => publicServer.close(resolve)));
  const origin = `http://127.0.0.1:${publicServer.address().port}`;
  const probe = await fetch(`${origin}/readyz`);
  assert.equal(probe.status, 200);
  const readiness = await probe.json();
  assert.equal(readiness.ok, true);
  assert.equal(readiness.judge.configured, true);
  assert.equal(readiness.runner.configured, true);
  const runner = await fetch(`${origin}/__runner/status`);
  assert.equal(runner.status, 200);
  const publicStatus = JSON.stringify([readiness, await runner.json()]);
  for (const secret of [
    hub.RUN_RESULT_SIGNING_KEY,
    hub.RUNNER_SESSION_SECRET,
    env.CODE_RUNNER_AUTH_TOKEN,
  ]) {
    assert.ok(!publicStatus.includes(secret), 'Readiness responses omit private credentials');
  }

  const retry = spawnSync(process.execPath, [script, destination], { encoding: 'utf8' });
  assert.equal(retry.status, 1);
  assert.match(retry.stderr, /EEXIST/);
  assert.ok(readFileSync(apiPath, 'utf8') === apiText, 'The existing API file is preserved');
  assert.ok(readFileSync(hubPath, 'utf8') === hubText, 'The existing Learn file is preserved');
});
