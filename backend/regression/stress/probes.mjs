import crypto from 'node:crypto';
import { percentile } from './metrics.mjs';
import { request } from './http.mjs';

function digest(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export async function runColdCacheProbe(config, concurrency = 32) {
  const requests = [];
  for (const path of ['/api/content/catalog', '/api/content/browse']) {
    for (let index = 0; index < concurrency; index++) {
      requests.push(request({ ...config, path, ip: `198.25.${path.endsWith('browse') ? 1 : 0}.${index + 1}` }).then((response) => ({ path, ...response })));
    }
  }
  const responses = await Promise.all(requests);
  const groups = Object.fromEntries(['/api/content/catalog', '/api/content/browse'].map((path) => {
    const rows = responses.filter((response) => response.path === path);
    return [path, {
      requests: rows.length,
      statuses: [...new Set(rows.map((response) => response.status))],
      contentTypes: [...new Set(rows.map((response) => response.contentType))],
      bodyHashes: [...new Set(rows.map((response) => digest(response.body)))],
      p99Ms: percentile(rows.map((response) => response.durationMs), 0.99)
    }];
  }));
  const p99Ms = percentile(responses.map((response) => response.durationMs), 0.99);
  return {
    concurrency,
    requests: responses.length,
    p99Ms,
    groups,
    passed: responses.every((response) => response.status === 200 && response.contentType.includes('application/json'))
      && Array.isArray(responses.find((response) => response.path === '/api/content/catalog')?.body)
      && Array.isArray(responses.find((response) => response.path === '/api/content/browse')?.body?.tracks)
      && Array.isArray(responses.find((response) => response.path === '/api/content/browse')?.body?.categories)
      && Object.values(groups).every((group) => group.bodyHashes.length === 1)
  };
}

export async function runHotRowProbe(config, bootstrap, concurrency = 16) {
  const account = bootstrap.accounts[0];
  const before = await request({ ...config, path: '/api/progress?limit=100', cookie: account.cookie, ip: '198.26.0.1' });
  const previous = before.body?.problems?.find((row) => row.problemId === bootstrap.learningProblemId);
  const baseline = previous?.attempts ?? 0;
  const writes = await Promise.all(Array.from({ length: concurrency }, (_, index) => request({
    ...config,
    path: '/api/progress',
    method: 'PUT',
    cookie: account.cookie,
    ip: `198.26.1.${index + 1}`,
    body: { problems: [{
      problemId: bootstrap.learningProblemId,
      attempts: baseline + index + 1,
      correct: baseline + index + 1,
      streak: baseline + index + 1,
      bestStreak: baseline + index + 1,
      mastered: false,
      lastAttemptAt: new Date(Date.now() + index).toISOString(),
      updatedAt: new Date().toISOString()
    }] }
  })));
  const after = await request({ ...config, path: '/api/progress?limit=100', cookie: account.cookie, ip: '198.26.0.2' });
  const final = after.body?.problems?.find((row) => row.problemId === bootstrap.learningProblemId);
  const finalAttempts = final?.attempts ?? -1;
  return {
    concurrency,
    baselineAttempts: baseline,
    finalAttempts,
    writeStatuses: Object.fromEntries([...new Set(writes.map((response) => response.status))].map((status) => [status, writes.filter((response) => response.status === status).length])),
    passed: before.status === 200
      && writes.every((response) => response.status === 200)
      && after.status === 200
      && finalAttempts >= baseline + 1
      && finalAttempts <= baseline + concurrency
      && (final?.correct ?? 0) <= finalAttempts
  };
}

export function roomCountFromHealth(body) {
  return Number.isInteger(body?.rooms) && body.rooms >= 0 ? body.rooms : null;
}

export async function runRecoveryProbe(config, count = 10) {
  const responses = [];
  for (let index = 0; index < count; index++) {
    responses.push(await request({ ...config, path: '/readyz' }));
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  // /healthz shows the room count only to a direct loopback caller.
  const roomHealth = await request({ ...config, path: '/healthz' });
  const successes = responses.filter((response) => response.status === 200 && response.body?.ok === true && response.body?.database === 'ok').length;
  return {
    requests: count,
    successes,
    successRate: successes / count,
    roomsAfter: roomHealth.status === 200 ? roomCountFromHealth(roomHealth.body) : null,
    p95Ms: percentile(responses.map((response) => response.durationMs), 0.95),
    p99Ms: percentile(responses.map((response) => response.durationMs), 0.99)
  };
}
