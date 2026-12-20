import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  FREE_PRACTICE_ITEM_IDS,
  MEMORY_ROOM_ROW_COUNT,
  REQUIRED_MIGRATION,
} from './release/backend-release-readiness.mjs';

import {
  completionMode,
  hocusToken,
  judgeProbeTarget,
  mintCollabToken,
  mintRunnerExecutionToken,
  probeAssetRuntime,
  probeHocuspocus,
  probeJudgeRoundTrip,
  validatePadMLCodelang,
  validatePadMLReadiness,
  validatePadReadiness,
  validateSandboxReadiness,
} from './qa/learn-doctor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const learnRequire = createRequire(path.join(ROOT, 'web/package.json'));

function response(status = 200) {
  return { ok: status >= 200 && status < 300, status };
}

function readinessBody() {
  return {
    ok: true,
    database: 'ok',
    migration: {
      current: true,
      requiredMax: REQUIRED_MIGRATION,
      appliedMax: REQUIRED_MIGRATION,
      databaseMax: REQUIRED_MIGRATION,
      requiredCount: 227,
      appliedCount: 227,
      checksumTracking: true,
      pending: [],
      drifted: [],
      unverified: [],
      unexpected: [],
    },
    requiredSeeds: {
      achievements: { current: true },
      content: { current: true },
      content_enrichment: { current: true },
      memory_rooms: { current: true, rowCount: MEMORY_ROOM_ROW_COUNT },
    },
    freePractice: {
      current: true,
      itemCount: FREE_PRACTICE_ITEM_IDS.length,
      uniqueCount: FREE_PRACTICE_ITEM_IDS.length,
      publishedCount: FREE_PRACTICE_ITEM_IDS.length,
      itemIds: FREE_PRACTICE_ITEM_IDS,
    },
  };
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

async function close(server) {
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
}

async function freePort() {
  const server = net.createServer();
  const url = await listen(server);
  const port = Number(new URL(url).port);
  await close(server);
  return port;
}

describe('Learn doctor readiness validators', () => {
  test('keeps checking migrations and seeds with a custom free-practice policy', () => {
    const body = readinessBody();
    body.freePractice.current = false;
    assert.equal(validatePadReadiness(response(), body).ok, false);
    body.freePracticeReferenceRequired = false;
    assert.equal(validatePadReadiness(response(), body).ok, true);
    body.requiredSeeds.content.current = false;
    assert.equal(validatePadReadiness(response(), body).ok, false);
  });

  test('checks the canonical migration instead of accepting an older healthy schema', () => {
    const body = readinessBody();
    assert.equal(validatePadReadiness(response(), body).ok, true);
    for (const field of ['requiredMax', 'appliedMax', 'databaseMax']) {
      body.migration[field] = '001_arcade_schema';
    }
    assert.equal(validatePadReadiness(response(), body).ok, false);
  });

  test('requires concrete integer migration counts', () => {
    const valid = readinessBody();
    assert.equal(validatePadReadiness(response(), valid).ok, true);

    for (const value of [undefined, null, '227', 227.5]) {
      const missingRequired = readinessBody();
      missingRequired.migration.requiredCount = value;
      assert.equal(validatePadReadiness(response(), missingRequired).ok, false);

      const missingApplied = readinessBody();
      missingApplied.migration.appliedCount = value;
      assert.equal(validatePadReadiness(response(), missingApplied).ok, false);
    }
  });

  test('requires deterministic PadML readiness with capabilities', () => {
    const ready = { ready: true, mode: 'deterministic', trained: [], capabilities: ['codelang'] };
    assert.equal(validatePadMLReadiness(response(), ready).ok, true);
    assert.equal(validatePadMLReadiness(response(), { ...ready, capabilities: [] }).ok, false);
    assert.equal(validatePadMLReadiness(response(), { ...ready, mode: 'trained' }).ok, false);
  });

  test('requires the PadML codelang rules to identify TypeScript', () => {
    assert.equal(
      validatePadMLCodelang(response(), { lang: 'typescript', engine: 'rules' }).ok,
      true,
    );
    assert.equal(validatePadMLCodelang(response(), { lang: 'unknown', engine: 'rules' }).ok, false);
  });

  test('requires token minting by default and permits an explicit non-completion opt-out', () => {
    assert.equal(completionMode({}), true);
    assert.equal(completionMode({ LEARN_DOCTOR_COMPLETION: '1' }), true);
    assert.equal(completionMode({ LEARN_DOCTOR_COMPLETION: 'false' }), false);
  });
});

test('runner token probe authenticates with the Pad API and uses a fresh nonce', async () => {
  const nonces = new Set();
  const server = http.createServer((request, reply) => {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/api/learning/run-token');
    assert.equal(request.headers.cookie, 'linear_pad_session=doctor-session-cookie');
    assert.equal(request.headers.origin, 'https://learn.example.test');
    assert.match(request.headers['content-type'], /application\/json/);
    let raw = '';
    request.on('data', (chunk) => {
      raw += chunk;
    });
    request.on('end', () => {
      const body = JSON.parse(raw);
      assert.equal(body.action, 'run');
      assert.match(body.nonce, /^[0-9a-f]{32}$/);
      nonces.add(body.nonce);
      reply.writeHead(200, { 'Content-Type': 'application/json' });
      reply.end(JSON.stringify({ token: 'test-token-that-is-longer-than-twenty-bytes' }));
    });
  });
  const base = await listen(server);
  try {
    for (let index = 0; index < 2; index += 1) {
      const minted = await mintRunnerExecutionToken(
        base,
        'doctor-session-cookie',
        'https://learn.example.test',
      );
      assert.equal(minted.ok, true);
    }
    assert.equal(nonces.size, 2);
    await assert.rejects(
      mintRunnerExecutionToken(base, '', 'https://learn.example.test'),
      /authenticated Learn session cookie/,
    );
  } finally {
    await close(server);
  }
});

describe('authenticated Hocuspocus readiness', () => {
  const secret = 'doctor-hocus-secret';
  const documentName = 'LEARN-DOCTOR-ROOM';
  let server;
  let port;

  before(async () => {
    const { Server } = learnRequire('@hocuspocus/server');
    port = await freePort();
    const expected = mintCollabToken(secret, documentName);
    server = new Server({
      port,
      address: '127.0.0.1',
      async onAuthenticate({ token, documentName: receivedDocument }) {
        if (receivedDocument !== documentName || token !== expected) {
          throw new Error('unauthorized');
        }
        return { user: { id: 'learn-doctor' } };
      },
    });
    await server.listen();
  });

  after(async () => {
    await server.destroy();
  });

  test('synchronizes a document with a valid document-scoped token', async () => {
    const result = await probeHocuspocus({
      url: `ws://127.0.0.1:${port}`,
      documentName,
      token: mintCollabToken(secret, documentName),
      limitMs: 5_000,
    });
    assert.deepEqual(result, { ok: true, detail: 'authenticated document synchronized' });
  });

  test('does not treat a TCP/WebSocket listener as ready when authentication fails', async () => {
    const result = await probeHocuspocus({
      url: `ws://127.0.0.1:${port}`,
      documentName,
      token: 'invalid-token',
      limitMs: 5_000,
    });
    assert.equal(result.ok, false);
    assert.match(result.detail, /authentication failed/i);
  });
});

test('collab probe mints through the Pad API session before signing a synthetic subject', async () => {
  const minted = [];
  const server = http.createServer((request, reply) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      minted.push([request.method, request.url, request.headers.cookie, JSON.parse(body)]);
      reply.setHeader('Content-Type', 'application/json');
      reply.end(JSON.stringify({ token: 'api-minted' }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const api = `http://127.0.0.1:${server.address().port}`;
  const secret = { LEARN_DOCTOR_HOCUS_SECRET: 'doctor-hocus-secret' };
  try {
    assert.deepEqual(
      await hocusToken(api, 'https://learn.example.test', 'ROOM', {
        ...secret,
        LEARN_DOCTOR_SESSION_COOKIE: 'session-value',
      }),
      { ok: true, token: 'api-minted' },
    );
    assert.deepEqual(minted, [
      ['POST', '/api/collab/token', 'linear_pad_session=session-value', { documentName: 'ROOM' }],
    ]);
    const signed = await hocusToken(api, 'https://learn.example.test', 'ROOM', secret);
    assert.equal(signed.ok, true);
    assert.equal(signed.token.split('.').length, 2);
    assert.deepEqual(await hocusToken(api, 'https://learn.example.test', 'ROOM', {}), {
      ok: false,
      token: '',
    });
    assert.equal(minted.length, 1);
  } finally {
    await close(server);
  }
});

test('catalog readiness verifies committed images and permits only explicit local fixtures', async () => {
  const image = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 fake-image', 'latin1');
  const sample = {
    key: 'test/sample.webp',
    bytes: image.length,
    sha256: createHash('sha256').update(image).digest('hex'),
  };
  let payload = image;
  let contentType = 'image/webp';
  let fixture = false;
  const server = http.createServer((request, reply) => {
    if (new URL(request.url, 'http://catalog.test').pathname !== '/catalog/test/sample.webp') {
      reply.writeHead(404).end();
      return;
    }
    reply.writeHead(200, {
      'Content-Type': contentType,
      ...(fixture ? { 'X-Assets-Proxy': 'fixture' } : {}),
    });
    reply.end(payload);
  });
  const base = await listen(server);
  try {
    const options = { sample };
    assert.deepEqual(await probeAssetRuntime(base, 5_000, options), {
      ok: true,
      detail: 'catalog image served (manifest match)',
    });

    payload = Buffer.concat([image, Buffer.from('stale')]);
    assert.match((await probeAssetRuntime(base, 5_000, options)).detail, /does not match/);

    payload = image;
    contentType = 'text/html';
    assert.match((await probeAssetRuntime(base, 5_000, options)).detail, /content type/);

    contentType = 'image/webp';
    fixture = true;
    assert.match(
      (await probeAssetRuntime(base, 5_000, options)).detail,
      /outside an isolated audit/,
    );
    assert.deepEqual(await probeAssetRuntime(base, 5_000, { sample, allowFixture: true }), {
      ok: true,
      detail: 'catalog image served (fixture)',
    });
  } finally {
    await close(server);
  }
});

test('sandbox readiness fails on a missing runtime or an unreachable sandbox', () => {
  const ok = { status: 200 };
  assert.deepEqual(
    validateSandboxReadiness(ok, { runner: { sandbox: { reachable: true, status: 'ok' } } }),
    { ok: true, detail: 'HTTP 200; sandbox ok' },
  );
  assert.equal(
    validateSandboxReadiness(ok, {
      runner: { sandbox: { reachable: true, status: 'runtime-missing', missing: ['java'] } },
    }).detail,
    'HTTP 200; sandbox runtime-missing; missing java',
  );
  assert.equal(
    validateSandboxReadiness(ok, { runner: { sandbox: { reachable: false, status: 'http-401' } } })
      .ok,
    false,
  );
  assert.equal(validateSandboxReadiness({ status: 503 }, { runner: {} }).ok, false);
});

test('judge round trip mints a source-bound challenge, judges it, and redeems it once', async () => {
  const target = judgeProbeTarget({});
  const sourceSha256 = createHash('sha256').update(target.source).digest('hex');
  const seen = [];
  const server = http.createServer((request, reply) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += chunk;
    });
    request.on('end', () => {
      seen.push(`${request.method} ${request.url}`);
      const body = raw ? JSON.parse(raw) : null;
      const json = (status, value) => {
        reply.writeHead(status, { 'Content-Type': 'application/json' });
        reply.end(JSON.stringify(value));
      };
      if (request.url === '/__runner/judge/v1?problem_id=binary-search') {
        return json(200, { problem_id: 'binary-search' });
      }
      if (request.url === '/api/learning/run-challenges') {
        assert.equal(request.headers.cookie, 'linear_pad_session=pro');
        assert.equal(body.sourceSha256, sourceSha256);
        assert.equal(body.contentVersion, '1.0.0');
        return json(201, { challenge: 'opaque-challenge' });
      }
      if (request.url === '/__runner/judge/v1') {
        assert.deepEqual(body, { challenge: 'opaque-challenge', source: target.source });
        return json(200, { accepted: true, result: 'opaque-result' });
      }
      if (request.url === '/api/learning/verify-run-v2') {
        assert.deepEqual(body, { result: 'opaque-result' });
        return json(200, {
          ok: true,
          runPassed: true,
          problemId: 'binary-search',
          sourceSha256,
        });
      }
      json(404, {});
    });
  });
  const base = await listen(server);
  try {
    const validation = await probeJudgeRoundTrip({
      apiUrl: base,
      learnUrl: base,
      sessionCookie: 'pro',
      target,
    });
    assert.equal(validation.ok, true, validation.detail);
    assert.deepEqual(seen, [
      'GET /__runner/judge/v1?problem_id=binary-search',
      'POST /api/learning/run-challenges',
      'POST /__runner/judge/v1',
      'POST /api/learning/verify-run-v2',
    ]);
    assert.equal(
      (await probeJudgeRoundTrip({ apiUrl: base, learnUrl: base, sessionCookie: '', target })).ok,
      false,
    );
  } finally {
    await close(server);
  }
});

test('judge round trip stops before any charge when the judge cannot certify the problem', async () => {
  const seen = [];
  const server = http.createServer((request, reply) => {
    seen.push(request.url);
    reply.writeHead(503, { 'Content-Type': 'application/json' });
    reply.end(JSON.stringify({ error: { code: 'judge-hidden-unavailable' } }));
  });
  const base = await listen(server);
  try {
    const validation = await probeJudgeRoundTrip({
      apiUrl: base,
      learnUrl: base,
      sessionCookie: 'pro',
      target: judgeProbeTarget({}),
    });
    assert.equal(validation.ok, false);
    assert.match(validation.detail, /judge-hidden-unavailable/);
    assert.deepEqual(seen, ['/__runner/judge/v1?problem_id=binary-search']);
  } finally {
    await close(server);
  }
});
