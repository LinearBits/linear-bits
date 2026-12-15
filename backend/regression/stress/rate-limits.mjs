import WebSocket from 'ws';
import { performance } from 'node:perf_hooks';
import { request } from './http.mjs';

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function statusCounts(responses) {
  return Object.fromEntries([...new Set(responses.map((response) => response.status))].sort((a, b) => a - b).map((status) => [status, responses.filter((response) => response.status === status).length]));
}

export function evaluateBurstBoundary({ limit, requestCount, elapsedMs, statuses, baseStatuses }) {
  const accepted = statuses.filter((status) => baseStatuses.includes(status)).length;
  const throttled = statuses.filter((status) => status === 429).length;
  const unexpected = statuses.filter((status) => status !== 429 && !baseStatuses.includes(status)).length;
  const refillIntervalMs = 60_000 / limit;
  const maximumAccepted = Math.min(requestCount, limit + Math.floor(elapsedMs / refillIntervalMs));
  return {
    accepted,
    throttled,
    unexpected,
    maximumAccepted,
    passed: accepted >= limit
      && accepted <= maximumAccepted
      && throttled === requestCount - accepted
      && unexpected === 0
  };
}

async function runHTTPRateCase(config, test) {
  const burstStartedAt = performance.now();
  const responses = await Promise.all(Array.from({ length: test.requests }, (_, index) => request({
    ...config,
    path: test.path,
    method: test.method ?? 'GET',
    cookie: test.cookie,
    ip: test.ip,
    body: typeof test.body === 'function' ? test.body(index) : test.body,
    headers: test.headers
  })));
  const burstElapsedMs = performance.now() - burstStartedAt;
  const probe = (sequence) => request({
    ...config,
    path: test.path,
    method: test.method ?? 'GET',
    cookie: test.cookie,
    ip: test.ip,
    body: typeof test.body === 'function' ? test.body(sequence) : test.body,
    headers: test.headers
  });
  let drained = false;
  let drainedTokens = 0;
  for (; drainedTokens <= test.limit; drainedTokens++) {
    const response = await probe(test.requests + drainedTokens + 1);
    if (response.status === 429) {
      drained = true;
      break;
    }
    if (!test.baseStatuses.includes(response.status)) break;
  }
  let recovery = { status: 0 };
  let refillProbeRequests = 0;
  const recoveryStartedAt = performance.now();
  while (drained && performance.now() - recoveryStartedAt <= test.recoveryMs) {
    await sleep(Math.min(100, 6000 / test.limit));
    recovery = await probe(test.requests + test.limit + refillProbeRequests + 2);
    refillProbeRequests++;
    if (recovery.status !== 429) break;
  }
  const immediate = await request({
    ...config,
    path: test.path,
    method: test.method ?? 'GET',
    cookie: test.cookie,
    ip: test.ip,
    body: typeof test.body === 'function' ? test.body(test.requests + 2) : test.body,
    headers: test.headers
  });
  const boundary = evaluateBurstBoundary({
    limit: test.limit,
    requestCount: test.requests,
    elapsedMs: burstElapsedMs,
    statuses: responses.map((response) => response.status),
    baseStatuses: test.baseStatuses
  });
  return {
    name: test.name,
    configuredLimit: test.limit,
    requests: test.requests,
    statuses: statusCounts(responses),
    burstElapsedMs,
    accepted: boundary.accepted,
    maximumAccepted: boundary.maximumAccepted,
    throttled: boundary.throttled,
    retryAfterHeaders: responses.filter((response) => response.status === 429 && response.retryAfter !== '').length,
    drainedTokens,
    refillProbeRequests,
    recoveryStatus: recovery.status,
    immediateStatus: immediate.status,
    passed: boundary.passed
      && drained
      && test.baseStatuses.includes(recovery.status)
      && immediate.status === 429
  };
}

async function openRateWebSocket(url, origin, ip) {
  return new Promise((resolve) => {
    const socket = new WebSocket(url, { headers: { Origin: origin, 'X-Forwarded-For': ip }, handshakeTimeout: 5000 });
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      if (socket.readyState === WebSocket.OPEN) socket.close();
      resolve(result);
    };
    socket.on('open', () => done({ status: 101 }));
    socket.on('unexpected-response', (_request, response) => done({ status: response.statusCode, retryAfter: response.headers['retry-after'] ?? '' }));
    socket.on('error', (error) => done({ status: 0, error: error.message }));
  });
}

async function runWebSocketRateCase(config) {
  const room = await request({ ...config, path: '/new', ip: '198.29.9.1' });
  if (room.status !== 200 || !room.body?.code) throw new Error('WebSocket rate probe could not create a room');
  const url = new URL(config.baseUrl);
  url.protocol = 'ws:';
  url.pathname = '/ws';
  url.searchParams.set('room', room.body.code);
  url.searchParams.set('role', 'spectator');
  url.searchParams.set('cap', '8');
  const ip = '198.29.9.2';
  const burstStartedAt = performance.now();
  const responses = await Promise.all(Array.from({ length: 70 }, (_, index) => {
    const target = new URL(url);
    target.searchParams.set('pid', `rate-${index}`);
    target.searchParams.set('name', `Rate ${index}`);
    return openRateWebSocket(target.toString(), config.origin, ip);
  }));
  const burstElapsedMs = performance.now() - burstStartedAt;
  await sleep(1100);
  const recoveryURL = new URL(url);
  recoveryURL.searchParams.set('pid', 'rate-recovery');
  recoveryURL.searchParams.set('name', 'Rate Recovery');
  const recovery = await openRateWebSocket(recoveryURL.toString(), config.origin, ip);
  const boundary = evaluateBurstBoundary({
    limit: 60,
    requestCount: responses.length,
    elapsedMs: burstElapsedMs,
    statuses: responses.map((response) => response.status),
    baseStatuses: [101]
  });
  return {
    name: 'websocket upgrade',
    configuredLimit: 60,
    requests: responses.length,
    statuses: statusCounts(responses),
    burstElapsedMs,
    accepted: boundary.accepted,
    maximumAccepted: boundary.maximumAccepted,
    throttled: boundary.throttled,
    retryAfterHeaders: responses.filter((response) => response.status === 429 && response.retryAfter).length,
    recoveryStatus: recovery.status,
    passed: boundary.passed
      && recovery.status === 101
  };
}

export async function runRateLimitContracts(config, bootstrap) {
  const account = bootstrap.accounts[0];
  const cases = [
    { name: 'general API mutations', limit: 120, requests: 140, recoveryMs: 650, ip: '198.29.0.1', path: '/api/progress', method: 'PUT', body: { problems: [] }, baseStatuses: [401] },
    { name: 'room minting', limit: 20, requests: 30, recoveryMs: 3100, ip: '198.29.1.1', path: '/new', baseStatuses: [200] },
    {
      name: 'company contact', limit: 5, requests: 10, recoveryMs: 12100, ip: '198.29.2.1', path: '/api/company/contact', method: 'POST', baseStatuses: [200],
      body: (index) => ({ name: `Rate ${index}`, email: `rate-${index}@example.invalid`, topic: 'stress', message: 'Local rate limit contract.' })
    },
    {
      name: 'feedback capture', limit: 5, requests: 10, recoveryMs: 12100, ip: '198.29.3.1', path: '/api/feedback', method: 'POST', cookie: account.cookie, baseStatuses: [201],
      body: (index) => ({ kind: 'bug', severity: 'low', subject: `Rate ${index}`, message: 'Local feedback limiter contract.', allowContact: false, app: 'pad', route: '/stress' })
    },
    {
      name: 'client error beacon', limit: 20, requests: 30, recoveryMs: 3100, ip: '198.29.4.1', path: '/api/client-errors', method: 'POST', baseStatuses: [202],
      body: (index) => ({ v: 1, name: 'StressRateError', message: `Local limiter ${index}`, where: 'stress/rate', app: 'learn', at: Date.now() })
    },
    {
      name: 'credential login', limit: 20, requests: 25, recoveryMs: 3100, ip: '198.29.5.1', path: '/api/auth/login', method: 'POST', baseStatuses: [401],
      body: (index) => ({ email: `missing-rate-user-${index}@example.invalid`, password: 'Wrong-Local-Password-2026!' })
    },
    { name: 'guest account creation', limit: 20, requests: 25, recoveryMs: 3100, ip: '198.29.6.1', path: '/api/auth/guest', method: 'POST', baseStatuses: [200], body: {} },
    { name: 'secret token route', limit: 30, requests: 40, recoveryMs: 2100, ip: '198.29.7.1', path: '/api/learning-reminders/unsubscribe?token=local-rate-token', baseStatuses: [200] },
    { name: 'Stripe webhook', limit: 120, requests: 140, recoveryMs: 650, ip: '198.29.8.1', path: '/api/billing/webhook', method: 'POST', baseStatuses: [503], body: {} }
  ];
  const results = await Promise.all([
    ...cases.map((test) => runHTTPRateCase(config, test)),
    runWebSocketRateCase(config)
  ]);
  const throttledResponses = results.reduce((sum, result) => sum + result.throttled, 0);
  const withRetryAfter = results.reduce((sum, result) => sum + result.retryAfterHeaders, 0);
  return {
    cases: results,
    passed: results.every((result) => result.passed) && withRetryAfter === throttledResponses,
    retryAfterCoverage: {
      throttledResponses,
      withRetryAfter
    }
  };
}
