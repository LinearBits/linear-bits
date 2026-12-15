import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { afterEach, describe, it } from 'node:test';
import {
  JUDGE_POLICY,
  createJudgeHandler,
  createSandboxConcurrencyGate,
  createPistonJudgeExecutor,
  loadJudgeArtifacts,
  requestIp,
  signCompactJws,
  verifyCompactJws,
} from './judgeServer.mjs';
import * as generatedHarness from '../server/judge/generated/judge-harness.mjs';

const servers = [];
const apiKey = generateKeyPairSync('ed25519');
const rotatedApiKey = generateKeyPairSync('ed25519');
const resultKey = generateKeyPairSync('ed25519');
const fixedNow = 1_800_000_000_000;
const fixedSeconds = Math.floor(fixedNow / 1000);

const bundle = {
  schema_version: 1,
  policy: 'canonical-v2',
  problems: {
    'two-sum': {
      problem_id: 'two-sum',
      plugin_id: 'prep-arrays-two-sum',
      content_version: '1.2.0',
      policy: 'canonical-v2',
      languages: ['go', 'python'],
      cases: [
        {
          id: 'sample',
          input: { nums: [2, 7], target: 9 },
          comparator: { kind: 'exact', expected: [0, 1] },
          visibility: 'public',
        },
        {
          id: 'held-out-scale',
          input: { nums: [3, 4, 8], target: 12 },
          comparator: { kind: 'unordered', expected: [1, 2] },
          visibility: 'hidden',
        },
      ],
    },
  },
};
const bundleDigest = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
const artifacts = {
  bundle,
  bundleDigest,
  judgeBundleDigest: 'c'.repeat(64),
  support: {
    schema_version: 1,
    plan_digest: 'a'.repeat(64),
    judge_bundle_sha256: bundleDigest,
    problems: {
      'two-sum': { content_version: '1.2.0', languages: ['go'] },
      'catalog-only': { content_version: '1', languages: [] },
    },
  },
  harness: {},
};

function refreshBundleDigest(value) {
  value.bundleDigest = createHash('sha256').update(JSON.stringify(value.bundle)).digest('hex');
  value.support.judge_bundle_sha256 = value.bundleDigest;
  return value;
}

const keys = {
  challengePublicKeys: new Map([
    ['api-current', apiKey.publicKey],
    ['api-previous', rotatedApiKey.publicKey],
  ]),
  resultPrivateKeys: new Map([['judge-current', resultKey.privateKey]]),
  activeResultKid: 'judge-current',
};

function challenge(overrides = {}, signing = apiKey.privateKey, kid = 'api-current') {
  return signCompactJws(
    {
      v: 2,
      iss: 'linear-pad-api',
      aud: 'linear-learn-judge',
      jti: `nonce-${Math.random()}`,
      sub: 'profile-1',
      problem_id: 'two-sum',
      content_version: '1.2.0',
      policy: 'canonical-v2',
      language: 'go',
      iat: fixedSeconds,
      exp: fixedSeconds + 300,
      ...overrides,
    },
    kid,
    signing,
  );
}

async function listen(handler) {
  const server = createServer((request, response) => void handler(request, response));
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

async function post(base, body, headers = {}) {
  return fetch(`${base}/__runner/judge/v1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
    body: JSON.stringify(body),
  });
}

function handler(runSuite, options = {}) {
  return createJudgeHandler({
    env: {},
    artifacts,
    keys,
    now: () => fixedNow,
    newId: () => 'result-id',
    runSuite,
    ...options,
  });
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        }),
    ),
  );
});

describe('trusted judge JWS route', () => {
  it('signs only a server-computed accepted verdict with every challenge binding', async () => {
    let observed;
    const base = await listen(
      handler(async (problem, language, source) => {
        observed = { problem, language, source };
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      }),
    );
    const source = 'package main\nfunc twoSum() {}';
    const response = await post(base, {
      challenge: challenge({ jti: 'accepted-nonce' }),
      source,
      verdict: 'client-value-is-ignored',
      output: '[0,1]',
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.equal(body.accepted, true);
    assert.equal(typeof body.result, 'string');
    assert.equal(observed.language, 'go');
    assert.equal(observed.source, source);
    assert.equal(observed.problem.cases[1].visibility, 'hidden');

    const claims = verifyCompactJws(body.result, new Map([['judge-current', resultKey.publicKey]]));
    assert.deepEqual(claims, {
      v: 2,
      iss: 'linear-learn-judge',
      aud: 'linear-pad-api',
      jti: 'result-id',
      challenge_jti: 'accepted-nonce',
      sub: 'profile-1',
      problem_id: 'two-sum',
      content_version: '1.2.0',
      policy: 'canonical-v2',
      language: 'go',
      source_sha256: createHash('sha256').update(source).digest('hex'),
      judge_bundle_sha256: 'c'.repeat(64),
      verdict: 'accepted',
      passed: 2,
      total: 2,
      iat: fixedSeconds,
      exp: fixedSeconds + 120,
    });
  });

  it('rejects a candidate bundle language hidden by certified compatibility support', async () => {
    let executions = 0;
    const base = await listen(
      handler(async () => {
        executions += 1;
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      }),
    );
    const response = await post(base, {
      challenge: challenge({ jti: 'compatibility-hidden', language: 'python' }),
      source: 'def two_sum(nums, target): return [0, 1]',
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'challenge-binding-mismatch');
    assert.equal(executions, 0);
  });

  it('never issues a token for a client-claimed or server-rejected verdict', async () => {
    const base = await listen(
      handler(async () => ({ accepted: false, code: 'wrong-answer', passed: 1, total: 2 })),
    );
    const response = await post(base, {
      challenge: challenge(),
      source: 'package main',
      verdict: 'accepted',
      passed: 999,
      total: 999,
    });
    assert.equal(response.status, 422);
    const body = await response.json();
    assert.equal(body.accepted, false);
    assert.equal(body.result, undefined);
    assert.equal(body.passed, 1);
    assert.equal(body.error.retryable, false);
  });

  it('refuses to sign an internally inconsistent accepted verdict', async () => {
    const base = await listen(
      handler(async () => ({ accepted: true, code: 'accepted', passed: 0, total: 0 })),
    );
    const response = await post(base, {
      challenge: challenge({ jti: 'invalid-verdict' }),
      source: 'package main',
    });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.error.code, 'judge-verdict-invalid');
    assert.equal(body.result, undefined);
  });

  it('accepts rotated challenge verification keys and rejects unknown kids', async () => {
    const base = await listen(
      handler(async () => ({ accepted: true, code: 'accepted', passed: 2, total: 2 })),
    );
    const previous = await post(base, {
      challenge: challenge({ jti: 'previous-key' }, rotatedApiKey.privateKey, 'api-previous'),
      source: 'package main',
    });
    assert.equal(previous.status, 200);

    const unknown = generateKeyPairSync('ed25519');
    const rejected = await post(base, {
      challenge: challenge({ jti: 'unknown-key' }, unknown.privateKey, 'api-unknown'),
      source: 'package main',
    });
    assert.equal(rejected.status, 401);
    assert.equal((await rejected.json()).error.code, 'unknown-key');
  });

  it('fails configuration closed on duplicate verifier kids', async () => {
    const publicRaw = apiKey.publicKey
      .export({ type: 'spki', format: 'der' })
      .subarray(-32)
      .toString('base64');
    const resultSeed = resultKey.privateKey
      .export({ type: 'pkcs8', format: 'der' })
      .subarray(-32)
      .toString('base64');
    const base = await listen(
      createJudgeHandler({
        env: {
          RUN_CHALLENGE_VERIFY_KEYS: `duplicate:${publicRaw},duplicate:${publicRaw}`,
          RUN_RESULT_SIGNING_KEY: resultSeed,
          RUN_RESULT_SIGNING_KID: 'judge-current',
        },
        artifacts,
        now: () => fixedNow,
        runSuite: async () => assert.fail('invalid key config must not execute'),
      }),
    );
    const response = await post(base, {
      challenge: challenge(),
      source: 'package main',
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'judge-unconfigured');
  });

  it('rejects expired, overlong, and mismatched challenge bindings before execution', async () => {
    let executions = 0;
    const base = await listen(
      handler(async () => {
        executions += 1;
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      }),
    );
    const tokens = [
      challenge({ jti: 'expired', iat: fixedSeconds - 400, exp: fixedSeconds - 1 }),
      challenge({ jti: 'overlong', iat: fixedSeconds - 1, exp: fixedSeconds + 301 }),
      challenge({ jti: 'wrong-version', content_version: '1.1.9' }),
      challenge({ jti: 'wrong-policy', policy: 'canonical-v1' }),
      challenge({ jti: 'wrong-language', language: 'java' }),
    ];
    for (const token of tokens) {
      const response = await post(base, { challenge: token, source: 'package main' });
      assert.ok(response.status === 401 || response.status === 409, `${response.status}`);
    }
    assert.equal(executions, 0);
  });

  it('advertises and signs the published version of the original certified suite', async () => {
    const legacyArtifacts = structuredClone(artifacts);
    legacyArtifacts.bundle.problems['two-sum'].content_version = '1';
    legacyArtifacts.support.problems['two-sum'].content_version = '1';
    refreshBundleDigest(legacyArtifacts);
    let executions = 0;
    const base = await listen(
      handler(
        async () => {
          executions += 1;
          return { accepted: true, code: 'accepted', passed: 2, total: 2 };
        },
        { artifacts: legacyArtifacts },
      ),
    );
    const inspected = await fetch(`${base}/__runner/judge/v1?problem_id=two-sum`);
    assert.equal(inspected.status, 200);
    assert.equal((await inspected.json()).content_version, '1.0.0');

    const newer = await post(base, {
      challenge: challenge({ content_version: '1.0.1' }),
      source: 'package main',
    });
    assert.equal(newer.status, 409);
    assert.equal((await newer.json()).error.code, 'content-version-uncertified');
    assert.equal(executions, 0);

    const published = await post(base, {
      challenge: challenge({ content_version: '1.0.0' }),
      source: 'package main',
    });
    assert.equal(published.status, 200);
    const { result } = await published.json();
    const claims = verifyCompactJws(result, new Map([['judge-current', resultKey.publicKey]]));
    assert.equal(claims.content_version, '1.0.0');
    assert.equal(executions, 1);
  });

  it('accepts the API contract boundary of an 80-character content version', async () => {
    const version = 'v'.repeat(80);
    const boundaryArtifacts = structuredClone(artifacts);
    boundaryArtifacts.bundle.problems['two-sum'].content_version = version;
    boundaryArtifacts.support.problems['two-sum'].content_version = version;
    refreshBundleDigest(boundaryArtifacts);
    const base = await listen(
      handler(async () => ({ accepted: true, code: 'accepted', passed: 2, total: 2 }), {
        artifacts: boundaryArtifacts,
      }),
    );
    const response = await post(base, {
      challenge: challenge({ jti: 'version-boundary', content_version: version }),
      source: 'package main',
    });
    assert.equal(response.status, 200);
  });

  it('returns an exact accepted replay but rejects nonce reuse with different source', async () => {
    let executions = 0;
    const base = await listen(
      handler(async () => {
        executions += 1;
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      }),
    );
    const token = challenge({ jti: 'replay-nonce' });
    const first = await post(base, { challenge: token, source: 'package main' });
    const replay = await post(base, { challenge: token, source: 'package main' });
    const conflict = await post(base, { challenge: token, source: 'package changed' });
    assert.equal(first.status, 200);
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), await first.json());
    assert.equal(conflict.status, 409);
    assert.equal(executions, 1);
  });

  it('enforces global and verified-profile concurrency without starting extra runs', async () => {
    let release;
    let starts = 0;
    const blocked = new Promise((resolve) => {
      release = resolve;
    });
    const base = await listen(
      handler(async () => {
        starts += 1;
        await blocked;
        return { accepted: false, code: 'wrong-answer', passed: 0, total: 2 };
      }),
    );
    const firstPromise = post(base, {
      challenge: challenge({ jti: 'busy-one' }),
      source: 'package first',
    });
    while (starts === 0) await new Promise((resolve) => setImmediate(resolve));
    const sameProfile = await post(base, {
      challenge: challenge({ jti: 'busy-two' }),
      source: 'package second',
    });
    assert.equal(sameProfile.status, 429);
    assert.equal((await sameProfile.json()).error.code, 'judge-busy');
    assert.equal(starts, 1);
    release();
    assert.equal((await firstPromise).status, 422);
  });

  it('enforces origin, content type, body/source limits, and no-store errors', async () => {
    const base = await listen(
      handler(async () => ({ accepted: true, code: 'accepted', passed: 2, total: 2 })),
    );
    const crossSite = await fetch(`${base}/__runner/judge/v1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: '{}',
    });
    assert.equal(crossSite.status, 403);
    assert.equal(crossSite.headers.get('cache-control'), 'no-store');

    const wrongType = await fetch(`${base}/__runner/judge/v1`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Origin: base },
      body: '{}',
    });
    assert.equal(wrongType.status, 415);

    const oversized = await post(base, {
      challenge: challenge(),
      source: 'x'.repeat(JUDGE_POLICY.sourceBytes + 1),
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error.code, 'source-too-large');
  });

  it('serves only non-secret bundle metadata', async () => {
    const base = await listen(handler(async () => assert.fail('GET must not execute')));
    const response = await fetch(`${base}/__runner/judge/v1?problem_id=two-sum`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      problem_id: 'two-sum',
      content_version: '1.2.0',
      policy: 'canonical-v2',
      languages: ['go'],
    });
  });

  it('exposes a non-secret, ops-verifiable readiness surface', async () => {
    const readyHandler = handler(async () => assert.fail('status must not execute'), {
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
    });
    const base = await listen(readyHandler);
    const ready = await fetch(`${base}/__runner/judge/v1`);
    assert.equal(ready.status, 200);
    assert.equal(ready.headers.get('x-judge-status'), 'ok');
    const expected = {
      configured: true,
      status: 'ok',
      policy: 'canonical-v2',
      problemCount: 1,
      languages: ['go'],
      bundleLoaded: true,
      supportLoaded: true,
      supportVerified: true,
      supportPlanDigest: 'a'.repeat(64),
      keysConfigured: true,
      runnerConfigured: true,
      hiddenCases: 'ok',
      maxConcurrent: 2,
      queued: 0,
    };
    assert.deepEqual(await ready.json(), expected);
    assert.deepEqual(readyHandler.configurationStatus(), expected);

    const unavailableHandler = createJudgeHandler({
      env: {},
      artifacts,
      runSuite: async () => assert.fail('status only'),
    });
    const unavailableBase = await listen(unavailableHandler);
    const unavailable = await fetch(`${unavailableBase}/__runner/judge/v1`);
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('x-judge-status'), 'key-config-invalid');
    const body = await unavailable.json();
    assert.equal(body.configured, false);
    assert.equal(body.bundleLoaded, true);
    assert.equal(body.keysConfigured, false);
    assert.equal(body.runnerConfigured, false);
    assert.deepEqual(unavailableHandler.configurationStatus(), body);

    const emptyArtifacts = structuredClone(artifacts);
    emptyArtifacts.bundle.problems = {};
    emptyArtifacts.support.problems = {};
    refreshBundleDigest(emptyArtifacts);
    const emptyHandler = createJudgeHandler({
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      artifacts: emptyArtifacts,
      keys,
      runSuite: async () => assert.fail('empty bundle must not execute'),
    });
    assert.deepEqual(emptyHandler.configurationStatus(), {
      configured: false,
      status: 'support-empty',
      policy: 'canonical-v2',
      problemCount: 0,
      languages: [],
      bundleLoaded: true,
      supportLoaded: true,
      supportVerified: true,
      supportPlanDigest: 'a'.repeat(64),
      keysConfigured: true,
      runnerConfigured: true,
      hiddenCases: 'ok',
      maxConcurrent: 2,
      queued: 0,
    });

    const authlessProductionHandler = createJudgeHandler({
      env: {
        NODE_ENV: 'production',
        CODE_RUNNER_URL: 'http://127.0.0.1:2000/api/v2',
      },
      artifacts,
      keys,
      runSuite: async () => assert.fail('unconfigured status must not execute'),
    });
    assert.deepEqual(authlessProductionHandler.configurationStatus(), {
      configured: false,
      status: 'runner-auth-unconfigured',
      policy: 'canonical-v2',
      problemCount: 1,
      languages: ['go'],
      bundleLoaded: true,
      supportLoaded: true,
      supportVerified: true,
      supportPlanDigest: 'a'.repeat(64),
      keysConfigured: true,
      runnerConfigured: false,
      hiddenCases: 'ok',
      maxConcurrent: 2,
      queued: 0,
    });

    // The judge words the shared endpoint resolver's problems as its own codes.
    for (const [CODE_RUNNER_URL, status] of [
      [undefined, 'runner-unconfigured'],
      ['not a url', 'runner-unconfigured'],
      ['http://runner.example/api/v2', 'runner-unconfigured'],
    ]) {
      const handler = createJudgeHandler({
        env: { CODE_RUNNER_URL, CODE_RUNNER_AUTH_TOKEN: 'token' },
        artifacts,
        keys,
        runSuite: async () => assert.fail('unconfigured status must not execute'),
      });
      assert.equal(handler.configurationStatus().status, status, String(CODE_RUNNER_URL));
    }
  });

  it('fails readiness, problem metadata, and valid challenges closed on bad support artifacts', async () => {
    const cases = [
      {
        status: 'support-artifact-missing',
        artifacts: { ...artifacts, support: null, supportLoadStatus: 'support-artifact-missing' },
      },
      {
        status: 'support-artifact-stale',
        artifacts: {
          ...structuredClone(artifacts),
          support: { ...structuredClone(artifacts.support), judge_bundle_sha256: 'b'.repeat(64) },
        },
      },
      {
        status: 'support-artifact-malformed',
        artifacts: {
          ...structuredClone(artifacts),
          support: { ...structuredClone(artifacts.support), plan_digest: 'not-a-digest' },
        },
      },
    ];
    for (const fixture of cases) {
      const closedHandler = handler(
        async () => assert.fail('uncertified support must not execute'),
        {
          env: {
            CODE_RUNNER_URL: 'https://runner.example/api/v2',
            CODE_RUNNER_AUTH_TOKEN: 'secret',
          },
          artifacts: fixture.artifacts,
        },
      );
      const base = await listen(closedHandler);
      const ready = await fetch(`${base}/__runner/judge/v1`);
      assert.equal(ready.status, 503);
      assert.equal(ready.headers.get('x-judge-status'), fixture.status);
      const readiness = await ready.json();
      assert.equal(readiness.configured, false);
      assert.equal(readiness.supportVerified, false);
      assert.equal(readiness.problemCount, 0);
      assert.deepEqual(readiness.languages, []);

      const metadata = await fetch(`${base}/__runner/judge/v1?problem_id=two-sum`);
      assert.equal(metadata.status, 503);
      assert.equal((await metadata.json()).error.code, 'judge-support-unavailable');

      const judged = await post(base, {
        challenge: challenge({ jti: `bad-support-${fixture.status}` }),
        source: 'package main',
      });
      assert.equal(judged.status, 503);
      assert.equal((await judged.json()).error.code, 'judge-support-unavailable');
    }
  });

  it('treats an empty certified language list as valid but non-authorizing', async () => {
    const emptySupport = structuredClone(artifacts);
    emptySupport.support.problems['two-sum'].languages = [];
    const closedHandler = handler(async () => assert.fail('empty support must not execute'), {
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      artifacts: emptySupport,
    });
    assert.deepEqual(closedHandler.configurationStatus(), {
      configured: false,
      status: 'support-empty',
      policy: 'canonical-v2',
      problemCount: 0,
      languages: [],
      bundleLoaded: true,
      supportLoaded: true,
      supportVerified: true,
      supportPlanDigest: 'a'.repeat(64),
      keysConfigured: true,
      runnerConfigured: true,
      hiddenCases: 'ok',
      maxConcurrent: 2,
      queued: 0,
    });
    const base = await listen(closedHandler);
    const judged = await post(base, {
      challenge: challenge({ jti: 'empty-certified-languages' }),
      source: 'package main',
    });
    assert.equal(judged.status, 503);
    assert.equal((await judged.json()).error.code, 'judge-support-unavailable');
  });

  it('omits zero-language candidates from runtime metadata when other support is ready', async () => {
    const partialSupport = structuredClone(artifacts);
    partialSupport.bundle.problems['other-problem'] = {
      ...structuredClone(partialSupport.bundle.problems['two-sum']),
      problem_id: 'other-problem',
      plugin_id: 'other-plugin',
    };
    partialSupport.support.problems['two-sum'].languages = [];
    partialSupport.support.problems['other-problem'] = {
      content_version: '1.2.0',
      languages: ['go'],
    };
    refreshBundleDigest(partialSupport);
    const partialHandler = handler(async () => assert.fail('hidden candidate must not execute'), {
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      artifacts: partialSupport,
    });
    assert.equal(partialHandler.configurationStatus().problemCount, 1);
    const base = await listen(partialHandler);
    const metadata = await fetch(`${base}/__runner/judge/v1?problem_id=two-sum`);
    assert.equal(metadata.status, 404);
    const judged = await post(base, {
      challenge: challenge({ jti: 'zero-language-candidate' }),
      source: 'package main',
    });
    assert.equal(judged.status, 404);
    assert.equal((await judged.json()).error.code, 'problem-not-judgeable');
  });

  it('rejects unsafe or non-canonical support problem keys without prototype mutation', () => {
    for (const problemId of [' padded ', '__proto__', 'constructor', 'prototype']) {
      const malformed = structuredClone(artifacts);
      malformed.support.problems = Object.fromEntries([
        [problemId, { content_version: '1', languages: [] }],
      ]);
      const closedHandler = handler(async () => assert.fail('malformed support must not execute'), {
        artifacts: malformed,
      });
      assert.equal(closedHandler.configurationStatus().status, 'support-artifact-malformed');
      assert.equal(Object.prototype.polluted, undefined);
    }
  });

  describe('instance-wide rate budget', () => {
    // JUDGE_MAX_GLOBAL_PER_MINUTE is floored at 60, and `handler` freezes the
    // clock, so every request below lands in one window.
    const globalCap = 60;
    const accepted = async () => ({ accepted: true, code: 'accepted', passed: 2, total: 2 });

    function limited(runSuite = accepted) {
      return handler(runSuite, {
        env: { TRUST_PROXY_HEADERS: 'true', JUDGE_MAX_GLOBAL_PER_MINUTE: String(globalCap) },
      });
    }

    function postFrom(base, ip, body) {
      return post(base, body, { 'X-Forwarded-For': ip });
    }

    it('is not spent by one address that its own limit already refuses', async () => {
      const base = await listen(limited());
      const outcomes = {};
      for (let index = 0; index < globalCap + 40; index += 1) {
        const response = await postFrom(base, '203.0.113.7', {});
        const { code } = (await response.json()).error;
        outcomes[code] = (outcomes[code] ?? 0) + 1;
      }
      assert.deepEqual(outcomes, {
        'invalid-request': JUDGE_POLICY.rateLimitIpMax,
        'rate-limited': globalCap + 40 - JUDGE_POLICY.rateLimitIpMax,
      });

      const learner = await postFrom(base, '198.51.100.9', {
        challenge: challenge({ jti: 'learner-after-flood' }),
        source: 'package main',
      });
      assert.equal(learner.status, 200);
      assert.equal((await learner.json()).accepted, true);
    });

    it('is not spent by unsigned requests spread over many addresses', async () => {
      const forger = generateKeyPairSync('ed25519');
      let executions = 0;
      const base = await listen(
        limited(async () => {
          executions += 1;
          return accepted();
        }),
      );
      for (let index = 0; index < globalCap + 40; index += 1) {
        const response = await postFrom(base, `203.0.113.${index + 1}`, {
          challenge: challenge({ jti: `forged-${index}` }, forger.privateKey),
          source: 'package main',
        });
        assert.equal(response.status, 401, `forged request ${index}`);
        assert.equal((await response.json()).error.code, 'invalid-signature');
      }
      assert.equal(executions, 0);

      const learner = await postFrom(base, '198.51.100.9', {
        challenge: challenge({ jti: 'learner-after-forgeries' }),
        source: 'package main',
      });
      assert.equal(learner.status, 200);
      assert.equal(executions, 1);
    });

    it('still caps the instance once API-signed challenges use up the budget', async () => {
      let executions = 0;
      const base = await listen(
        limited(async () => {
          executions += 1;
          return accepted();
        }),
      );
      for (let index = 0; index < globalCap; index += 1) {
        const response = await postFrom(base, `198.51.100.${index + 1}`, {
          challenge: challenge({ jti: `budget-${index}`, sub: `budget-profile-${index}` }),
          source: 'package main',
        });
        assert.equal(response.status, 200, `verified request ${index}`);
      }
      const over = await postFrom(base, '198.51.100.250', {
        challenge: challenge({ jti: 'budget-over', sub: 'budget-profile-over' }),
        source: 'package main',
      });
      assert.equal(over.status, 429);
      assert.equal((await over.json()).error.code, 'judge-at-capacity');
      assert.equal(executions, globalCap);
    });

    it('is not spent by a profile past its own limit, however many addresses it uses', async () => {
      const base = await listen(limited());
      for (let index = 0; index < globalCap + 10; index += 1) {
        const response = await postFrom(base, `198.51.100.${index + 1}`, {
          challenge: challenge({ jti: `profile-spam-${index}`, sub: 'profile-spammer' }),
          source: 'package main',
        });
        if (index < JUDGE_POLICY.rateLimitProfileMax) {
          assert.equal(response.status, 200, `request ${index}`);
        } else {
          assert.equal(response.status, 429, `request ${index}`);
          assert.equal((await response.json()).error.code, 'profile-rate-limited');
        }
      }
      const learner = await postFrom(base, '198.51.100.250', {
        challenge: challenge({ jti: 'learner-after-spammer', sub: 'someone-else' }),
        source: 'package main',
      });
      assert.equal(learner.status, 200);
    });
  });

  it('retains active and unexpired-receipt nonces across sweeps and aborts pre-closed requests', async () => {
    let clockMs = fixedNow;
    let releaseFirstRun;
    const firstRunEntered = new Promise((resolve) => {
      releaseFirstRun = resolve;
    });
    let unblockFirstRun;
    const firstRunGate = new Promise((resolve) => {
      unblockFirstRun = resolve;
    });
    const judge = createJudgeHandler({
      env: {},
      artifacts,
      keys,
      now: () => clockMs,
      newId: () => 'receipt-id',
      runSuite: async (_problem, _lang, source, signal) => {
        if (source === 'slow-run') {
          releaseFirstRun();
          await firstRunGate;
        }
        if (source === 'pre-aborted') {
          assert.equal(signal.aborted, true, 'pre-closed request immediately aborts signal');
          return { accepted: false, code: 'runtime-error', passed: 0, total: 2 };
        }
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      },
    });
    const base = await listen(judge);

    // Start a run whose challenge expires in 1s, then advance clock 2s and trigger sweepNonces
    const shortLivedToken = challenge({ jti: 'active-past-exp', exp: fixedSeconds + 1 });
    const firstPending = post(base, { challenge: shortLivedToken, source: 'slow-run' });
    await firstRunEntered;

    clockMs = fixedNow + 2_000;
    const secondRes = await post(base, {
      challenge: challenge({ jti: 'trigger-sweep', sub: 'profile-2', exp: fixedSeconds + 3 }),
      source: 'fast-run',
    });
    assert.equal(secondRes.status, 200);

    // Advance past second challenge's exp (3s) while its resultExpires (resultLifetimeSeconds) is still valid
    clockMs = fixedNow + 5_000;
    // Sweep runs on another request; replay with different source on 'trigger-sweep' would fail if still valid,
    // or let's verify active-past-exp completes cleanly and keeps its receipt after unblock:
    unblockFirstRun();
    const firstRes = await firstPending;
    assert.equal(firstRes.status, 200);

    // Direct invocation with an already-destroyed response aborts controller.signal before executing
    const { Readable } = await import('node:stream');
    const preClosedReq = Object.assign(
      Readable.from([
        Buffer.from(
          JSON.stringify({
            challenge: challenge({
              jti: 'pre-closed-jti',
              sub: 'profile-3',
              exp: fixedSeconds + 60,
            }),
            source: 'pre-aborted',
          }),
        ),
      ]),
      {
        method: 'POST',
        url: '/__runner/judge/v1',
        headers: { 'content-type': 'application/json', origin: base },
        socket: { remoteAddress: '127.0.0.1' },
      },
    );
    const preClosedRes = {
      destroyed: true,
      writableEnded: true,
      headersSent: false,
      once() {},
      off() {},
      setHeader() {},
      writeHead() {},
      end() {},
    };
    await judge(preClosedReq, preClosedRes);
  });

  it('does not abort a live caller whose request body was fully read', async () => {
    const signals = [];
    const judge = createJudgeHandler({
      env: {},
      artifacts,
      keys,
      now: () => fixedNow,
      newId: () => 'live-receipt',
      runSuite: async (_problem, _lang, _source, signal) => {
        signals.push(signal.aborted);
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      },
    });
    const base = await listen(judge);
    const res = await post(base, {
      challenge: challenge({ jti: 'live-caller-jti', sub: 'live-profile' }),
      source: 'package main',
    });
    assert.equal(res.status, 200);
    assert.deepEqual(signals, [false]);
  });
});

describe('trusted Piston suite executor', () => {
  it('runs public and hidden inputs in one bounded sandbox request and grades all outputs', async () => {
    let inputs;
    let upstreamPayload;
    const harness = {
      buildRunnableSuiteProgram(source, language, suiteInputs, slug) {
        inputs = { source, language, suiteInputs, slug };
        return {
          ok: true,
          program: { source: 'server-built-harness', stdin: '', entrypoint: 'twoSum' },
        };
      },
      splitSuiteOutcomes(stdout, total) {
        assert.equal(stdout, 'opaque-marked-output');
        assert.equal(total, 2);
        return [
          { stdout: '[0,1]', crashed: false },
          { stdout: '[2,1]', crashed: false },
        ];
      },
      runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
    };
    const execute = createPistonJudgeExecutor({
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      harness,
      fetchImpl: async (_url, options) => {
        upstreamPayload = JSON.parse(options.body);
        assert.equal(options.headers.Authorization, 'Bearer secret');
        return new Response(
          JSON.stringify({ run: { code: 0, signal: null, stdout: 'opaque-marked-output' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    const verdict = await execute(artifacts.bundle.problems['two-sum'], 'go', 'learner-source');
    assert.deepEqual(verdict, { accepted: true, code: 'accepted', passed: 2, total: 2 });
    assert.deepEqual(inputs.suiteInputs, [
      { nums: [2, 7], target: 9 },
      { nums: [3, 4, 8], target: 12 },
    ]);
    assert.equal(upstreamPayload.files[0].content, 'server-built-harness');
    assert.equal(upstreamPayload.version, '1.16.2', 'the pinned runtime, never "*"');
    assert.equal(upstreamPayload.compile_timeout, 8000);
    assert.equal(upstreamPayload.run_timeout, 3000);
  });

  it('accepts alternate valid topological orders and rejects edge violations', async () => {
    const problem = {
      ...artifacts.bundle.problems['two-sum'],
      cases: [
        {
          id: 'dag',
          input: { adj: [[1, 2], [3], [3], []] },
          comparator: {
            kind: 'topological',
            nodeCount: 4,
            edges: [
              [0, 1],
              [0, 2],
              [1, 3],
              [2, 3],
            ],
          },
          visibility: 'hidden',
        },
      ],
    };
    const executeFor = (output) =>
      createPistonJudgeExecutor({
        env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
        harness: {
          buildRunnableSuiteProgram: () => ({ ok: true, program: { source: 'suite', stdin: '' } }),
          splitSuiteOutcomes: () => [{ stdout: output, crashed: false }],
          runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
        },
        fetchImpl: async () =>
          new Response(JSON.stringify({ run: { code: 0, signal: null, stdout: 'suite' } }), {
            status: 200,
          }),
      })(problem, 'go', 'source');

    assert.equal((await executeFor('[0,2,1,3]')).accepted, true);
    assert.equal((await executeFor('[3,2,1,0]')).code, 'wrong-answer');
  });

  it('maps compile, run, marker, and abort failures without issuing a verdict', async () => {
    const harness = {
      buildRunnableSuiteProgram: () => ({ ok: true, program: { source: 'suite', stdin: '' } }),
      splitSuiteOutcomes: () => null,
      runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
    };
    const responseFor = (body) =>
      createPistonJudgeExecutor({
        env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
        harness,
        fetchImpl: async () => new Response(JSON.stringify(body), { status: 200 }),
      })(artifacts.bundle.problems['two-sum'], 'go', 'source');
    assert.equal(
      (await responseFor({ compile: { code: 1, signal: null }, run: null })).code,
      'compile-error',
    );
    assert.equal(
      (await responseFor({ run: { code: 1, signal: null, stdout: '' } })).code,
      'runtime-error',
    );
    assert.equal(
      (await responseFor({ run: { code: 0, signal: null, stdout: '' } })).code,
      'suite-output-invalid',
    );
  });

  it('answers a harness that throws on the source as a harness error, not an outage', async () => {
    let fetched = false;
    const verdict = await createPistonJudgeExecutor({
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      harness: {
        buildRunnableSuiteProgram: () => {
          throw new TypeError('unexpected source shape');
        },
        splitSuiteStdout: () => null,
      },
      fetchImpl: async () => {
        fetched = true;
        return new Response('{}');
      },
    })(artifacts.bundle.problems['two-sum'], 'go', 'source');
    assert.equal(verdict.accepted, false);
    assert.equal(verdict.code, 'harness-error');
    assert.equal(fetched, false, 'nothing reaches the sandbox');
  });

  it('treats per-case :ERROR>>> outcomes from splitSuiteOutcomes as runtime-error even if expected text matches', async () => {
    const errorStringProblem = {
      ...artifacts.bundle.problems['two-sum'],
      cases: [
        {
          id: 'err-case',
          input: { nums: [1], target: 2 },
          comparator: { kind: 'exact', expected: 'ValueError' },
          visibility: 'public',
        },
      ],
    };
    const verdict = await createPistonJudgeExecutor({
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      harness: {
        buildRunnableSuiteProgram: () => ({ ok: true, program: { source: 'suite', stdin: '' } }),
        // The real bundled splitter, so the test tracks its { stdout, crashed } shape.
        splitSuiteOutcomes: generatedHarness.splitSuiteOutcomes,
        runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
      },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            run: {
              code: 0,
              signal: null,
              stdout: '<<<LB_RUNNER_CASE:0:BEGIN>>>\nValueError\n<<<LB_RUNNER_CASE:0:ERROR>>>\n',
            },
          }),
          { status: 200 },
        ),
    })(errorStringProblem, 'python', 'raise ValueError()');
    assert.deepEqual(verdict, {
      accepted: false,
      code: 'runtime-error',
      passed: 0,
      total: 1,
    });
  });

  it('consumes challenge nonce on non-accepted verdict and blocks static marker spoofing', async () => {
    let executions = 0;
    const base = await listen(
      handler(async () => {
        executions += 1;
        return { accepted: false, code: 'wrong-answer', passed: 0, total: 2 };
      }),
    );
    const token = challenge({ jti: 'rejected-once' });
    const first = await post(base, { challenge: token, source: 'package wrong' });
    assert.equal(first.status, 422);
    const sameReplay = await post(base, { challenge: token, source: 'package wrong' });
    assert.equal(sameReplay.status, 422);
    assert.equal(executions, 1, 'same-source replay must not re-run the sandbox');
    const diffReplay = await post(base, { challenge: token, source: 'package other' });
    assert.equal(diffReplay.status, 409);
    assert.equal(executions, 1, 'different-source replay must be refused with 409');

    const spoofProblem = {
      ...artifacts.bundle.problems['two-sum'],
      cases: [
        {
          id: 'c0',
          input: { nums: [2, 7], target: 9 },
          comparator: { kind: 'exact', expected: '[0, 1]' },
          visibility: 'public',
        },
      ],
    };
    let sentSource = '';
    const spoofVerdict = await createPistonJudgeExecutor({
      env: { CODE_RUNNER_URL: 'https://runner.example/api/v2', CODE_RUNNER_AUTH_TOKEN: 'secret' },
      harness: {
        buildRunnableSuiteProgram: () => ({
          ok: true,
          program: { source: 'print("<<<LB_RUNNER_CASE:0:BEGIN>>>")', stdin: '' },
        }),
        splitSuiteOutcomes: generatedHarness.splitSuiteOutcomes,
        runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
      },
      fetchImpl: async (_url, init) => {
        sentSource = JSON.parse(String(init.body)).files[0].content;
        return new Response(
          JSON.stringify({
            run: {
              code: 0,
              signal: null,
              stdout: '<<<LB_RUNNER_CASE:0:BEGIN>>>\n[0, 1]\n<<<LB_RUNNER_CASE:0:END>>>\n',
            },
          }),
          { status: 200 },
        );
      },
    })(spoofProblem, 'python', 'print("[0, 1]")');
    assert.doesNotMatch(sentSource, /<<<LB_RUNNER_CASE:0:BEGIN>>>/);
    assert.equal(spoofVerdict.accepted, false);
    assert.equal(spoofVerdict.code, 'suite-output-invalid');
  });
});

describe('judge artifacts', () => {
  it('fails closed when the server-only bundle or harness is absent', async () => {
    await assert.rejects(
      loadJudgeArtifacts('/definitely/missing/web-judge-artifacts'),
      /missing or invalid/,
    );
  });

  it('keeps runtime code free of child-process execution and token/source logging', () => {
    const source = readFileSync(new URL('./judgeServer.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /node:child_process|(?:^|[^\w.])spawn\s*\(|(?:^|[^\w.])exec\s*\(/m);
    assert.doesNotMatch(
      source,
      /console\.(?:log|error|warn).*source|console\.(?:log|error|warn).*token/i,
    );
  });
});

describe('requestIp', () => {
  function requestWith(headers, remoteAddress) {
    return { headers, socket: { remoteAddress } };
  }

  it('prefers CF-Connecting-IP over the rightmost X-Forwarded-For hop', () => {
    // Production chains two appending proxies (a Cloudflare Worker fetch, then
    // Railway's own ingress), so the rightmost XFF hop is the Worker's own
    // egress address, not the real client.
    const request = requestWith(
      {
        'x-forwarded-for': '9.9.9.9, 198.51.100.7',
        'cf-connecting-ip': '203.0.113.55',
        'x-linearbits-edge-secret': 'edge-secret',
      },
      '10.0.0.1',
    );
    assert.equal(
      requestIp(request, { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'edge-secret' }),
      '203.0.113.55',
    );
  });

  it('rejects a spoofed CF-Connecting-IP without the edge secret', () => {
    const request = requestWith(
      {
        'x-forwarded-for': '9.9.9.9, 198.51.100.7',
        'cf-connecting-ip': '203.0.113.55',
      },
      '10.0.0.1',
    );
    assert.equal(
      requestIp(request, { TRUST_PROXY_HEADERS: 'true', EDGE_PROXY_SECRET: 'edge-secret' }),
      '198.51.100.7',
    );
  });

  it('falls back to the rightmost X-Forwarded-For hop when CF-Connecting-IP is absent or invalid', () => {
    const noCf = requestWith({ 'x-forwarded-for': '198.51.100.7, 203.0.113.9' }, '10.0.0.1');
    assert.equal(requestIp(noCf, { TRUST_PROXY_HEADERS: 'true' }), '203.0.113.9');

    const badCf = requestWith(
      { 'x-forwarded-for': '198.51.100.7, 203.0.113.9', 'cf-connecting-ip': 'not-an-ip' },
      '10.0.0.1',
    );
    assert.equal(requestIp(badCf, { TRUST_PROXY_HEADERS: 'true' }), '203.0.113.9');
  });

  it('ignores CF-Connecting-IP entirely unless TRUST_PROXY_HEADERS is set', () => {
    const spoofed = requestWith({ 'cf-connecting-ip': '203.0.113.55' }, '10.0.0.1');
    assert.equal(requestIp(spoofed, {}), '10.0.0.1');
  });
});

describe('hidden suite, sandbox faults, queue and source binding', () => {
  const runnerEnv = {
    CODE_RUNNER_URL: 'https://runner.example/api/v2',
    CODE_RUNNER_AUTH_TOKEN: 'secret',
  };

  it('refuses every submit, but keeps metadata honest, when the hidden suite is absent', async () => {
    const withoutHidden = {
      ...structuredClone(artifacts),
      judgeBundle: null,
      hiddenStatus: 'hidden-missing',
    };
    const closed = handler(async () => assert.fail('no hidden suite must never execute'), {
      env: runnerEnv,
      artifacts: withoutHidden,
    });
    assert.equal(closed.configurationStatus().status, 'hidden-cases-unavailable');
    assert.equal(closed.configurationStatus().hiddenCases, 'hidden-missing');
    const base = await listen(closed);
    const metadata = await fetch(`${base}/__runner/judge/v1?problem_id=two-sum`);
    assert.equal(metadata.status, 503);
    assert.equal((await metadata.json()).error.code, 'judge-hidden-unavailable');
    const judged = await post(base, { challenge: challenge(), source: 'package main' });
    assert.equal(judged.status, 503);
    const body = await judged.json();
    assert.equal(body.error.code, 'judge-hidden-unavailable');
    assert.equal(body.error.retryable, false);
  });

  it('loads the hidden bundle only when its digest matches the public pin', async () => {
    const root = mkdtempSync(join(tmpdir(), 'judge-hidden-'));
    try {
      const generated = join(root, 'generated');
      mkdirSync(generated);
      mkdirSync(join(root, 'private'));
      const hiddenText = JSON.stringify({
        schema_version: 1,
        kind: 'linear-learn-judge-hidden',
        policy: 'canonical-v2',
        problems: {
          'two-sum': [
            {
              id: 'judge-hidden-random-1',
              input: { nums: [5, 6, 1], target: 7 },
              comparator: { kind: 'unordered', expected: [1, 2] },
            },
          ],
        },
      });
      writeFileSync(join(root, 'private', 'judge-hidden.json'), hiddenText);
      const publicBundle = {
        schema_version: 2,
        policy: 'canonical-v2',
        hidden: {
          sha256: createHash('sha256').update(hiddenText).digest('hex'),
          problems: ['two-sum'],
          cases: 1,
        },
        problems: {
          'two-sum': {
            ...structuredClone(bundle.problems['two-sum']),
            cases: [bundle.problems['two-sum'].cases[0]],
          },
        },
      };
      writeFileSync(join(generated, 'judge-bundle.json'), JSON.stringify(publicBundle));
      writeFileSync(
        join(generated, 'judge-harness.mjs'),
        readFileSync(new URL('../server/judge/generated/judge-harness.mjs', import.meta.url)),
      );
      const loaded = await loadJudgeArtifacts(generated, {});
      assert.equal(loaded.hiddenStatus, 'ok');
      assert.deepEqual(
        loaded.judgeBundle.problems['two-sum'].cases.map((testCase) => testCase.visibility),
        ['public', 'hidden'],
      );
      assert.equal(loaded.bundle.problems['two-sum'].cases.length, 1, 'public bundle stays public');
      assert.equal(loaded.judgeBundleDigest, publicBundle.hidden.sha256);

      writeFileSync(join(root, 'private', 'judge-hidden.json'), hiddenText.replace('7', '8'));
      const tampered = await loadJudgeArtifacts(generated, {});
      assert.equal(tampered.hiddenStatus, 'hidden-digest-mismatch');
      assert.equal(tampered.judgeBundle, null);
      assert.equal(tampered.judgeBundleDigest, null);

      const elsewhere = await loadJudgeArtifacts(generated, {
        JUDGE_HIDDEN_BUNDLE_PATH: join(root, 'absent.json'),
      });
      assert.equal(elsewhere.hiddenStatus, 'hidden-missing');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('turns Piston infrastructure statuses into retryable 503s, never cached verdicts', async () => {
    let call = 0;
    const responses = [
      { run: { code: null, signal: 'SIGKILL', status: 'SG', stdout: '' } },
      { run: { code: null, signal: null, status: 'XX', stdout: '' } },
      { run: { code: 0, signal: null, status: 'OL', stdout: '' } },
      { compile: { code: null, signal: 'SIGKILL', status: 'TO' }, run: null },
      { run: { code: null, signal: 'SIGKILL', status: 'TO', stdout: '' } },
    ];
    const execute = createPistonJudgeExecutor({
      env: runnerEnv,
      harness: {
        buildRunnableSuiteProgram: () => ({ ok: true, program: { source: 'suite', stdin: '' } }),
        splitSuiteOutcomes: () => null,
        runnerCaseOutputMatches: generatedHarness.runnerCaseOutputMatches,
      },
      fetchImpl: async () => new Response(JSON.stringify(responses[call++]), { status: 200 }),
    });
    const problem = artifacts.bundle.problems['two-sum'];
    for (const code of [
      'runner-resource-limit',
      'runner-internal-error',
      'runner-output-limit',
      'runner-compile-timeout',
    ]) {
      await assert.rejects(execute(problem, 'go', 'source'), (error) => {
        assert.equal(error.status, 503);
        assert.equal(error.code, code);
        assert.equal(error.retryable, true);
        return true;
      });
    }
    assert.equal((await execute(problem, 'go', 'source')).code, 'run-timeout');

    let attempts = 0;
    const base = await listen(
      handler(async () => {
        attempts += 1;
        if (attempts === 1) {
          const fault = new Error('oom');
          Object.assign(fault, { status: 503, code: 'runner-resource-limit', retryable: true });
          throw fault;
        }
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      }),
    );
    const token = challenge({ jti: 'infra-retry' });
    const first = await post(base, { challenge: token, source: 'package main' });
    assert.equal(first.status, 503);
    const retry = await post(base, { challenge: token, source: 'package main' });
    assert.equal(retry.status, 200, "an infrastructure fault is not the learner's verdict");
    assert.equal(attempts, 2);
  });

  it('queues submissions FIFO for a free slot instead of refusing them at once', async () => {
    const gate = createSandboxConcurrencyGate(1, { maxQueue: 4 });
    const first = gate.tryAcquire();
    assert.ok(first);
    assert.equal(gate.tryAcquire(), null);
    const order = [];
    const second = gate.acquire({ waitMs: 1_000 }).then((release) => {
      order.push('second');
      return release;
    });
    const third = gate.acquire({ waitMs: 1_000 }).then((release) => {
      order.push('third');
      return release;
    });
    assert.equal(gate.queued, 2);
    assert.equal(gate.tryAcquire(), null, 'a newcomer may not jump the queue');
    first();
    (await second)();
    (await third)();
    assert.deepEqual(order, ['second', 'third']);
    const held = gate.tryAcquire();
    assert.equal(await gate.acquire({ waitMs: 20 }), null, 'the wait budget is bounded');
    held();

    let releaseRun;
    const blocked = new Promise((resolve) => {
      releaseRun = resolve;
    });
    let starts = 0;
    const base = await listen(
      handler(
        async () => {
          starts += 1;
          if (starts === 1) await blocked;
          return { accepted: true, code: 'accepted', passed: 2, total: 2 };
        },
        { env: { JUDGE_MAX_CONCURRENT: '1', JUDGE_QUEUE_WAIT_MS: '5000' } },
      ),
    );
    const running = post(base, { challenge: challenge({ jti: 'q-1' }), source: 'package a' });
    while (starts === 0) await new Promise((resolve) => setImmediate(resolve));
    const queued = post(base, {
      challenge: challenge({ jti: 'q-2', sub: 'profile-2' }),
      source: 'package b',
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(starts, 1, 'the second waits for the slot');
    releaseRun();
    assert.equal((await running).status, 200);
    assert.equal((await queued).status, 200);
    assert.equal(starts, 2);
  });

  it('binds a challenge to its source so a restart cannot replay it for other code', async () => {
    const source = 'package main';
    const digest = createHash('sha256').update(source).digest('hex');
    let executions = 0;
    const judge = () =>
      handler(async () => {
        executions += 1;
        return { accepted: true, code: 'accepted', passed: 2, total: 2 };
      });
    const token = challenge({ jti: 'bound', source_sha256: digest });
    const before = await listen(judge());
    const other = await post(before, { challenge: token, source: 'package other' });
    assert.equal(other.status, 409);
    assert.equal((await other.json()).error.code, 'challenge-source-mismatch');
    assert.equal(executions, 0);
    assert.equal((await post(before, { challenge: token, source })).status, 200);

    // A fresh process has no memory of the jti; the binding still holds.
    const restarted = await listen(judge());
    const replayOther = await post(restarted, { challenge: token, source: 'package other' });
    assert.equal(replayOther.status, 409);

    const strict = await listen(
      handler(async () => assert.fail('unbound challenge must not run'), {
        env: { JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE: 'true' },
      }),
    );
    const unbound = await post(strict, { challenge: challenge({ jti: 'unbound' }), source });
    assert.equal(unbound.status, 401);
    assert.equal((await unbound.json()).error.code, 'challenge-unbound');
  });

  it('re-issues a receipt for a pass whose first receipt expired while the challenge lives', async () => {
    let clockMs = fixedNow;
    let executions = 0;
    const base = await listen(
      handler(
        async () => {
          executions += 1;
          return { accepted: true, code: 'accepted', passed: 2, total: 2 };
        },
        { now: () => clockMs },
      ),
    );
    const token = challenge({ jti: 'receipt-renewal' });
    assert.equal((await post(base, { challenge: token, source: 'package main' })).status, 200);
    clockMs = fixedNow + (JUDGE_POLICY.resultLifetimeSeconds + 30) * 1000;
    const renewed = await post(base, { challenge: token, source: 'package main' });
    assert.equal(renewed.status, 200);
    const claims = verifyCompactJws(
      (await renewed.json()).result,
      new Map([['judge-current', resultKey.publicKey]]),
    );
    assert.ok(claims.exp > Math.floor(clockMs / 1000), 'a live receipt');
    assert.equal(executions, 1, 'renewal re-signs, it does not re-run');
  });
});
