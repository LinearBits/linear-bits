import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import { once } from 'node:events';
import {
  createCodeRunnerHandler,
  createDailyRunCounter,
  mintRunnerToken,
  probePistonRuntimes,
  relayableRetryAfter,
} from './runner.mjs';

describe('createDailyRunCounter', () => {
  it('admits up to the ceiling and rolls over at UTC midnight', () => {
    let clock = Date.parse('2026-10-15T23:59:30Z');
    const counter = createDailyRunCounter({ max: 2, now: () => clock });
    assert.equal(counter.take().allowed, true);
    assert.equal(counter.take().allowed, true);
    const refused = counter.take();
    assert.equal(refused.allowed, false);
    assert.equal(refused.limit, 2);
    assert.equal(refused.resetsAt, '2026-10-16T00:00:00.000Z');
    clock = Date.parse('2026-10-16T00:00:01Z');
    assert.equal(counter.take().allowed, true);
    assert.deepEqual(counter.snapshot(), { day: '2026-10-16', count: 1, limit: 2 });
  });

  it('hands a slot back on release and treats 0 as unlimited', () => {
    const counter = createDailyRunCounter({
      max: 1,
      now: () => Date.parse('2026-10-15T12:00:00Z'),
    });
    assert.equal(counter.take().allowed, true);
    assert.equal(counter.take().allowed, false);
    counter.release();
    assert.equal(counter.take().allowed, true);
    const unlimited = createDailyRunCounter({ max: '0' });
    for (let i = 0; i < 20; i += 1) assert.equal(unlimited.take().allowed, true);
    const defaulted = createDailyRunCounter({ max: 'not-a-number' });
    assert.equal(defaulted.snapshot().limit, 5000);
  });
});

describe('code runner daily ceiling', () => {
  it('answers 429 past the ceiling without spending the run token', async () => {
    const spent = [];
    const released = [];
    const sandboxCalls = [];
    const consume = (nonce) => {
      spent.push(nonce);
      return true;
    };
    consume.release = (nonce) => released.push(nonce);
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'runner-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
        CODE_RUNNER_DAILY_MAX: '1',
      },
      fetchImpl: async (_url, init) => {
        sandboxCalls.push(init.body);
        return Response.json({ run: { stdout: 'ok', code: 0 } });
      },
      consumeRunToken: consume,
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const send = () => {
      const { token } = mintRunnerToken('session-secret');
      return fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
    };
    try {
      const first = await send();
      assert.equal(first.status, 200);
      assert.equal(sandboxCalls.length, 1);

      const second = await send();
      assert.equal(second.status, 429);
      assert.equal(second.headers.get('x-runner-status'), 'daily-ceiling');
      assert.ok(Number(second.headers.get('retry-after')) >= 1);
      assert.match(await second.text(), /daily run ceiling/);
      assert.equal(sandboxCalls.length, 1, 'the sandbox must not see a refused run');
      assert.equal(spent.length, 2, 'the token is spent before the gate');
      assert.deepEqual(released, [spent[1]], 'and handed back when the ceiling refuses');
    } finally {
      server.close();
      server.closeAllConnections?.();
      await once(server, 'close');
    }
  });

  it('hands one slot back for a 5xx whose body also overruns the output cap', async () => {
    let releases = 0;
    const dailyRuns = {
      take: () => ({ allowed: true, count: 1, limit: 10, resetsAt: '' }),
      release: () => {
        releases += 1;
      },
    };
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'runner-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
      },
      fetchImpl: async () => new Response('x'.repeat(300 * 1024), { status: 500 }),
      dailyRuns,
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const { token } = mintRunnerToken('session-secret');
      const response = await fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
      assert.equal(response.status, 502);
      await response.text();
      assert.equal(releases, 1);
    } finally {
      server.close();
      server.closeAllConnections?.();
      await once(server, 'close');
    }
  });

  it('charges a run the sandbox answered even when its output overruns the cap', async () => {
    let slotReleases = 0;
    const tokenReleases = [];
    const sandboxCalls = [];
    const spent = new Set();
    const consume = (nonce) => {
      if (spent.has(nonce)) return false;
      spent.add(nonce);
      return true;
    };
    consume.release = (nonce) => {
      tokenReleases.push(nonce);
      spent.delete(nonce);
    };
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'runner-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
      },
      fetchImpl: async (_url, init) => {
        sandboxCalls.push(init.body);
        return new Response('x'.repeat(300 * 1024), { status: 200 });
      },
      consumeRunToken: consume,
      dailyRuns: {
        take: () => ({ allowed: true, count: 1, limit: 10, resetsAt: '' }),
        release: () => {
          slotReleases += 1;
        },
      },
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { token } = mintRunnerToken('session-secret');
    const send = () =>
      fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
    try {
      const first = await send();
      assert.equal(first.status, 502);
      assert.match(await first.text(), /exceeded the output limit/);
      assert.equal(sandboxCalls.length, 1);
      assert.deepEqual(tokenReleases, [], 'the sandbox ran, so the token stays spent');
      assert.equal(slotReleases, 0, 'and the day keeps the slot it used');

      const retry = await send();
      assert.equal(retry.status, 409, 'a retry on the same token is not free');
      await retry.text();
      assert.equal(sandboxCalls.length, 1);
    } finally {
      server.close();
      server.closeAllConnections?.();
      await once(server, 'close');
    }
  });

  it('hands the token back when the sandbox refuses a run with a 4xx', async () => {
    let slotReleases = 0;
    const upstreamStatuses = [401, 429, 200];
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'stale-gateway-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
      },
      fetchImpl: async () => {
        const status = upstreamStatuses.shift();
        if (status === 200) {
          return new Response('{"run":{"stdout":"ok","stderr":"","code":0}}', { status });
        }
        return new Response('{"message":"Unauthorized: gateway detail"}', {
          status,
          headers: status === 429 ? { 'Retry-After': '7' } : {},
        });
      },
      dailyRuns: {
        take: () => ({ allowed: true, count: 1, limit: 10, resetsAt: '' }),
        release: () => {
          slotReleases += 1;
        },
      },
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { token } = mintRunnerToken('session-secret');
    const send = () =>
      fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
    try {
      const refused = await send();
      assert.equal(refused.status, 502, "the gateway's 401 is not the learner's sign-in");
      assert.doesNotMatch(await refused.text(), /gateway detail/);

      const limited = await send();
      assert.equal(limited.status, 429);
      assert.equal(limited.headers.get('retry-after'), '7', "the gateway's Retry-After is relayed");
      await limited.text();

      const retry = await send();
      assert.equal(retry.status, 200, 'the same token still buys the run the sandbox refused');
      assert.match(await retry.text(), /"stdout":"ok"/);
      assert.equal(slotReleases, 2);
    } finally {
      server.close();
      server.closeAllConnections?.();
      await once(server, 'close');
    }
  });

  it('does not refund the run token or daily slot when the caller disconnects mid-run', async () => {
    let slotReleases = 0;
    let tokenReleases = 0;
    const seen = new Set();
    const consume = (nonce) => {
      if (seen.has(nonce)) return false;
      seen.add(nonce);
      return true;
    };
    consume.release = (nonce) => {
      tokenReleases += 1;
      seen.delete(nonce);
    };
    let startedResolve;
    const started = new Promise((resolve) => {
      startedResolve = resolve;
    });
    let abortedResolve;
    const aborted = new Promise((resolve) => {
      abortedResolve = resolve;
    });
    const handler = createCodeRunnerHandler({
      env: {
        CODE_RUNNER_URL: 'https://sandbox.example/api/v2',
        CODE_RUNNER_AUTH_TOKEN: 'test-token',
        RUNNER_SESSION_SECRET: 'session-secret',
        RUNNER_REQUIRE_SAME_ORIGIN: 'false',
      },
      consumeRunToken: consume,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          startedResolve();
          init.signal.addEventListener('abort', () => {
            abortedResolve();
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
      dailyRuns: {
        take: () => ({ allowed: true, count: 1, limit: 10, resetsAt: '' }),
        release: () => {
          slotReleases += 1;
        },
      },
    });
    const server = createServer((request, response) => void handler(request, response));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { token } = mintRunnerToken('session-secret');
    try {
      const req = httpRequest({
        hostname: '127.0.0.1',
        port: server.address().port,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
      });
      req.on('error', () => {});
      req.end(JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }));
      await started;
      req.destroy();
      await aborted;
      await new Promise((resolve) => setTimeout(resolve, 25));

      assert.equal(tokenReleases, 0, 'disconnect must not refund the single-use run token');
      assert.equal(slotReleases, 0, 'disconnect must not refund the daily slot');
      const replay = await fetch(`http://127.0.0.1:${server.address().port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Run-Token': token },
        body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
      });
      assert.equal(replay.status, 409);
      await replay.text();
    } finally {
      server.close();
      server.closeAllConnections?.();
      await once(server, 'close');
    }
  });
});

describe('relayableRetryAfter', () => {
  it('passes seconds and HTTP dates, caps a huge delay and drops anything else', () => {
    assert.equal(relayableRetryAfter('30'), '30');
    assert.equal(relayableRetryAfter(' 5 '), '5');
    assert.equal(relayableRetryAfter('999999'), '86400');
    assert.equal(
      relayableRetryAfter('Wed, 21 Oct 2026 07:28:00 GMT'),
      'Wed, 21 Oct 2026 07:28:00 GMT',
    );
    for (const bad of [null, '', '-1', '1.5', 'soon', 'Wed, 21 Oct 2026 07:28:00 GMT\r\nX: y']) {
      assert.equal(relayableRetryAfter(bad), '', String(bad));
    }
  });
});

describe('probePistonRuntimes', () => {
  const env = {
    CODE_RUNNER_URL: 'https://runner.example/api/v2',
    CODE_RUNNER_AUTH_TOKEN: 'gateway-token',
  };
  const pinned = [
    { language: 'go', version: '1.16.2' },
    { language: 'java', version: '15.0.2' },
    { language: 'python', version: '3.12.0' },
    { language: 'typescript', version: '5.0.3' },
  ];
  const reply = (status, body) => async (url, init) => {
    reply.calls.push({ url: String(url), auth: init.headers.Authorization });
    return new Response(JSON.stringify(body), { status });
  };
  reply.calls = [];

  it('asks the runtimes endpoint with the gateway bearer and reports every pinned runtime', async () => {
    reply.calls = [];
    assert.deepEqual(await probePistonRuntimes(env, reply(200, pinned)), {
      reachable: true,
      status: 'ok',
    });
    assert.deepEqual(reply.calls, [
      { url: 'https://runner.example/api/v2/runtimes', auth: 'Bearer gateway-token' },
    ]);
  });

  it('names a missing or drifted runtime', async () => {
    const drifted = pinned.map((runtime) =>
      runtime.language === 'python' ? { ...runtime, version: '3.10.0' } : runtime,
    );
    assert.deepEqual(await probePistonRuntimes(env, reply(200, drifted)), {
      reachable: true,
      status: 'runtime-missing',
      missing: ['python@3.12.0'],
    });
  });

  it('reports an auth failure, a malformed body and a network fault as unreachable', async () => {
    assert.deepEqual(await probePistonRuntimes(env, reply(401, {})), {
      reachable: false,
      status: 'http-401',
    });
    assert.deepEqual(await probePistonRuntimes(env, reply(200, { runtimes: [] })), {
      reachable: false,
      status: 'runtimes-malformed',
    });
    const offline = async () => {
      throw new TypeError('fetch failed');
    };
    assert.deepEqual(await probePistonRuntimes(env, offline), {
      reachable: false,
      status: 'unreachable',
    });
  });
});
