import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { request } from './http.mjs';

function hashSeed(value) {
  const hash = crypto.createHash('sha256').update(value).digest();
  return hash.readUInt32LE(0) || 1;
}

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

const operations = [
  { name: 'health', weight: 5, method: 'GET', path: () => '/readyz', authenticated: false, semantic: (body) => body?.ok === true && body?.arcade === true && body?.database === 'ok' },
  { name: 'content_catalog', weight: 10, method: 'GET', path: () => '/api/content/catalog', authenticated: false },
  { name: 'content_browse', weight: 5, method: 'GET', path: () => '/api/content/browse', authenticated: false },
  { name: 'content_item', weight: 8, method: 'GET', path: (ctx) => `/api/content/items/${ctx.itemId}`, semantic: (body, ctx) => body?.id === ctx.itemId },
  { name: 'content_problem', weight: 4, method: 'GET', path: (ctx) => `/api/content/problems/${ctx.problemId}?itemId=${ctx.itemId}`, semantic: (body, ctx) => body?.id === ctx.problemId },
  { name: 'games', weight: 3, method: 'GET', path: () => '/api/games', authenticated: false, semantic: (body) => Array.isArray(body) && body.length > 0 },
  { name: 'game', weight: 3, method: 'GET', path: (ctx) => `/api/games/${encodeURIComponent(ctx.gameId)}`, authenticated: false, semantic: (body, ctx) => body?.id === ctx.gameId },
  { name: 'leaderboard_global', weight: 4, method: 'GET', path: () => '/api/leaderboard/global', authenticated: false },
  { name: 'leaderboard_recent', weight: 4, method: 'GET', path: (ctx) => `/api/leaderboard/recent?since=${encodeURIComponent(ctx.recentSince)}&game=${encodeURIComponent(ctx.gameId)}`, authenticated: false },
  { name: 'stats', weight: 3, method: 'GET', path: () => '/api/stats/me' },
  { name: 'matches', weight: 3, method: 'GET', path: () => '/api/matches/me' },
  { name: 'search', weight: 8, method: 'GET', path: (ctx) => `/api/search?q=${encodeURIComponent(ctx.searchTerm)}&limit=20` },
  { name: 'progress_get', weight: 6, method: 'GET', path: () => '/api/progress?limit=100' },
  { name: 'reviews_due', weight: 4, method: 'GET', path: () => `/api/reviews/due?limit=100&at=${encodeURIComponent(new Date().toISOString())}` },
  { name: 'activity_get', weight: 4, method: 'GET', path: () => '/api/activity?limit=90' },
  { name: 'auth_me', weight: 4, method: 'GET', path: () => '/api/auth/me', semantic: (body, _ctx, account) => body?.id === account.profileId },
  // PadML soft paths — expect 200 with statistical/empty fallback when ML is down.
  { name: 'learning_mastery', weight: 2, method: 'GET', path: () => '/api/learning/mastery', semantic: (body) => Array.isArray(body?.skills) },
  { name: 'learning_recommendations', weight: 2, method: 'GET', path: () => '/api/learning/recommendations', semantic: (body) => Array.isArray(body?.recommendations) },
  { name: 'learning_fsrs', weight: 1, method: 'GET', path: () => '/api/learning/fsrs-params', semantic: (body) => typeof body?.source === 'string' },
  { name: 'learning_similar', weight: 1, method: 'GET', path: (ctx) => `/api/learning/similar?itemId=${encodeURIComponent(ctx.itemId)}&limit=6`, semantic: (body) => Array.isArray(body?.items) },
  {
    name: 'learning_echoes', weight: 1, method: 'POST', path: () => '/api/learning/echoes',
    body: () => ({ code: 'def two_sum(nums, target):\n  seen = {}\n  for i, n in enumerate(nums):\n    if target - n in seen: return [seen[target - n], i]\n    seen[n] = i\n', language: 'python', topK: 3 }),
    semantic: (body) => Array.isArray(body?.hits)
  },
  {
    name: 'progress_put', weight: 4, method: 'PUT', path: () => '/api/progress', write: true,
    body: (ctx, _account, sequence) => ({ problems: [{ problemId: ctx.learningProblemId, attempts: sequence + 1, correct: sequence + 1, streak: sequence + 1, bestStreak: sequence + 1, mastered: false, updatedAt: new Date().toISOString() }] }),
    semantic: (body, ctx) => body?.problems?.some((row) => row.problemId === ctx.learningProblemId) === true
  },
  {
    name: 'attempt_post', weight: 3, method: 'POST', path: () => '/api/progress/attempts', write: true,
    body: (ctx, _account, sequence) => ({ attempts: [{ id: crypto.randomUUID(), problemId: ctx.learningProblemId, kind: 'recall', correct: sequence % 2 === 0, durationMs: 250, detail: { source: 'local-stress' }, createdAt: new Date().toISOString() }] }),
    semantic: (body) => body?.ok === true && Object.hasOwn(body, 'conflicted') && !body.conflicted?.length
  },
  {
    name: 'activity_put', weight: 4, method: 'PUT', path: () => '/api/activity', write: true,
    body: () => ({ days: [{ date: new Date().toISOString().slice(0, 10), count: 1 }] })
  },
  {
    name: 'match_post', weight: 4, method: 'POST', path: () => '/api/matches', write: true,
    body: (ctx, account, sequence) => {
      const peer = ctx.accounts[(account.index + 1) % ctx.accounts.length];
      return {
        gameId: ctx.gameId,
        roomCode: account.roomCode,
        mode: 'duel',
        participants: [
          { profile_id: account.profileId, display_name: `Stress ${account.index}`, placement: 1, score: sequence + 1 },
          { profile_id: peer.profileId, display_name: `Stress ${peer.index}`, placement: 2, score: sequence }
        ],
        metadata: { source: 'local-stress' }
      };
    },
    semantic: (body) => typeof body?.match_id === 'string' && body.match_id.length > 0
  }
];

const totalWeight = operations.reduce((sum, operation) => sum + operation.weight, 0);
if (totalWeight !== 100) throw new Error(`stress operation weights total ${totalWeight}, expected 100`);

export function operationDeck(random) {
  const deck = operations.flatMap((operation) => Array.from({ length: operation.weight }, () => operation));
  for (let index = deck.length - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1));
    [deck[index], deck[target]] = [deck[target], deck[index]];
  }
  return deck;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function executeOperation({ config, context, account, operation, sequence, stage, metrics }) {
  const response = await request({
    ...config,
    path: operation.path(context, account, sequence),
    method: operation.method,
    cookie: operation.authenticated === false ? undefined : account.cookie,
    ip: operation.name === 'health' ? undefined : account.ip,
    body: operation.body?.(context, account, sequence)
  });
  const semantic = response.status === 200 || response.status === 201 || response.status === 204
    ? (operation.semantic?.(response.body, context, account) ?? true)
    : false;
  metrics.record({
    kind: 'http',
    operation: operation.name,
    stage,
    status: response.status,
    durationMs: response.durationMs,
    bytes: response.bytes,
    expected: [200, 201, 204].includes(response.status) && semantic,
    write: operation.write === true,
    error: response.error ?? ''
  });
}

export async function runHTTPWorkload({ config, bootstrap, profile, metrics }) {
  const context = {
    ...bootstrap,
    recentSince: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    searchTerm: 'stress',
    accounts: bootstrap.accounts
  };
  const random = randomGenerator(hashSeed(bootstrap.runId));
  let deck = [];
  let deckIndex = 0;
  const activeTasks = new Set();
  const activeVus = new Set();
  let sequence = 0;
  let monitorExpectedAt = performance.now() + 50;
  const lagMonitor = setInterval(() => {
    const now = performance.now();
    metrics.eventLoopLagMs.push(Math.max(0, now - monitorExpectedAt));
    monitorExpectedAt = now + 50;
  }, 50);

  metrics.startedAt = performance.now();
  try {
    for (const stage of profile.stages) {
      await Promise.allSettled([...activeTasks]);
      const stageStartedAt = performance.now();
      const intervalMs = 1000 / stage.rps;
      let nextAt = stageStartedAt;
      let stageScheduled = 0;
      let stageDropped = 0;
      let stageMaxActiveTasks = 0;
      const expectedScheduled = Math.ceil((stage.rps * stage.durationMs / 1000) - Number.EPSILON);

      if (stage.synchronized) {
        for (let vu = 0; vu < stage.vus; vu++) {
          stageScheduled++;
          metrics.scheduled++;
          metrics.arrivalLatenessMs.push(Math.max(0, performance.now() - stageStartedAt));
          if (activeVus.has(vu)) {
            metrics.dropped++;
            stageDropped++;
          } else {
            dispatch(vu, stage.name);
            stageMaxActiveTasks = Math.max(stageMaxActiveTasks, activeTasks.size);
          }
        }
      }

      const remainingScheduled = Math.max(0, expectedScheduled - stageScheduled);
      for (let arrival = 0; arrival < remainingScheduled; arrival++) {
        nextAt = (stage.synchronized ? stageStartedAt + 1000 : stageStartedAt) + (arrival * intervalMs);
        const wait = nextAt - performance.now();
        if (wait > 0) await sleep(wait);
        const latenessMs = Math.max(0, performance.now() - nextAt);
        metrics.arrivalLatenessMs.push(latenessMs);
        const start = sequence % stage.vus;
        let vu = -1;
        for (let offset = 0; offset < stage.vus; offset++) {
          const candidate = (start + offset) % stage.vus;
          if (!activeVus.has(candidate)) {
            vu = candidate;
            break;
          }
        }
        stageScheduled++;
        metrics.scheduled++;
        if (latenessMs > 1000 || vu < 0) {
          metrics.dropped++;
          stageDropped++;
        } else {
          dispatch(vu, stage.name);
          stageMaxActiveTasks = Math.max(stageMaxActiveTasks, activeTasks.size);
        }
      }

      metrics.stageTimeline.push({
        name: stage.name,
        targetVus: stage.vus,
        targetRps: stage.rps,
        durationMs: performance.now() - stageStartedAt,
        expectedScheduled,
        scheduled: stageScheduled,
        dropped: stageDropped,
        maxActiveTasks: stageMaxActiveTasks
      });
    }
    await Promise.allSettled([...activeTasks]);
  } finally {
    clearInterval(lagMonitor);
    metrics.endedAt = performance.now();
  }

  function dispatch(vu, stage) {
    const currentSequence = sequence++;
    const account = bootstrap.accounts[vu % bootstrap.accounts.length];
    if (deckIndex >= deck.length) {
      deck = operationDeck(random);
      deckIndex = 0;
    }
    const operation = deck[deckIndex++];
    activeVus.add(vu);
    const task = executeOperation({ config, context, account, operation, sequence: currentSequence, stage, metrics })
      .finally(() => {
        activeVus.delete(vu);
        activeTasks.delete(task);
      });
    activeTasks.add(task);
    metrics.maxActiveTasks = Math.max(metrics.maxActiveTasks, activeTasks.size);
  }
}

export { operations };
