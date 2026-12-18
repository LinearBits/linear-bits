#!/usr/bin/env node
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import {
  assessReplayAb,
  isRecorderAssetUrl,
  REPLAY_RECORDER_BLOCK_PATTERNS,
} from '../lib/replay-ab-gate-contract.mjs';

const DEFAULT_ROUTES = [
  'learn/memory/rooms',
  'learn/memory/worlds',
  'learn/map',
  'learn/memory/recall',
];

const baseUrl = parseBaseUrl(process.env.LONG_SESSION_BASE_URL);
assertDirectDevelopmentQaOrigin(baseUrl, 'LONG_SESSION_BASE_URL');
const armMinutes = positiveNumber(process.env.REPLAY_AB_ARM_MINUTES, 30);
const armDurationMs = armMinutes * 60_000;
const sampleIntervalMs = positiveNumber(process.env.REPLAY_AB_SAMPLE_SECONDS, 300) * 1_000;
const warmupTours = positiveInteger(process.env.REPLAY_AB_WARMUP_TOURS, 1);
const outputDir = process.env.REPLAY_AB_OUTPUT_DIR?.trim()
  ? resolve(process.env.REPLAY_AB_OUTPUT_DIR)
  : await mkdtemp(join(tmpdir(), 'linear-learn-replay-ab-'));
const routes = parseRoutes(process.env.REPLAY_AB_ROUTES);

function parseBaseUrl(value) {
  const parsed = new URL(value?.trim() || 'http://localhost:4321/');
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('LONG_SESSION_BASE_URL must use http or https.');
  }
  return parsed;
}

function positiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseRoutes(value) {
  const configured = value
    ?.split(',')
    .map((route) => route.trim().replace(/^\/+/, ''))
    .filter(Boolean);
  return configured?.length ? configured : DEFAULT_ROUTES;
}

function parseCredential(value) {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed.name !== 'string' || typeof parsed.value !== 'string') {
      throw new Error('LONG_SESSION_SMOKE_CREDENTIAL JSON needs string name and value fields.');
    }
    return { name: parsed.name, value: parsed.value };
  }
  const split = trimmed.indexOf('=');
  if (split <= 0) {
    throw new Error('LONG_SESSION_SMOKE_CREDENTIAL must be name=value or JSON.');
  }
  return { name: trimmed.slice(0, split), value: trimmed.slice(split + 1) };
}

function subscribe(session, method, listener) {
  const listeners = session.listeners.get(method) ?? new Set();
  listeners.add(listener);
  session.listeners.set(method, listeners);
  return () => listeners.delete(listener);
}

async function persistentNavigate(session, route) {
  const target = new URL(route, baseUrl).href;
  await session.evaluate(String.raw`(() => {
    const target = ${JSON.stringify(target)};
    const previous = location.href;
    history.pushState({ replayAb: true }, '', target);
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    if (new URL(previous).hash !== new URL(target).hash) {
      dispatchEvent(new HashChangeEvent('hashchange', { oldURL: previous, newURL: target }));
    }
  })()`);

  const deadline = Date.now() + 10_000;
  let previous = '';
  let stable = 0;
  while (Date.now() < deadline) {
    const current = await session.evaluate(`(() => {
      const root = document.getElementById('root');
      const bootError = Boolean(document.querySelector('[aria-label="LinearBits could not start"]'));
      return {
        bootError,
        signature: [
          location.pathname,
          location.search,
          root?.childElementCount ?? 0,
          root?.innerText?.length ?? 0,
          document.querySelectorAll('[aria-busy="true"]').length,
        ].join('|'),
      };
    })()`);
    if (current?.bootError) throw new Error(`App boot failed while touring /${route}.`);
    stable = current?.signature === previous ? stable + 1 : 0;
    previous = current?.signature ?? '';
    if (stable >= 2) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
  }
  throw new Error(`Route /${route} did not settle within ten seconds.`);
}

async function runTour(session) {
  for (const route of routes) await persistentNavigate(session, route);
  await persistentNavigate(session, 'home');
}

async function forceGc(session) {
  await session.send('HeapProfiler.collectGarbage');
  await session.send('HeapProfiler.collectGarbage');
}

async function performanceMetrics(session) {
  const result = await session.send('Performance.getMetrics');
  return Object.fromEntries(result.metrics.map(({ name, value }) => [name, value]));
}

async function sample(session, cycle) {
  await forceGc(session);
  const [heap, metrics] = await Promise.all([
    session.send('Runtime.getHeapUsage'),
    performanceMetrics(session),
  ]);
  return {
    cycle,
    atMs: Date.now(),
    heapMiB: heap.usedSize / 1024 / 1024,
    taskDurationSeconds: metrics.TaskDuration ?? 0,
  };
}

async function runArm({ blockRecorder, name }) {
  return withBrowser(async (session) => {
    await session.send('Performance.enable');
    await session.send('HeapProfiler.enable');
    await session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        try {
          localStorage.setItem('linear-pad:consent', JSON.stringify({
            v: 1,
            analytics: true,
            ts: Date.now(),
          }));
          globalThis.__REPLAY_AB_EXPLICIT_CONSENT__ = true;
        } catch {}
      })()`,
    });
    if (blockRecorder) {
      await session.send('Network.setBlockedURLs', { urls: REPLAY_RECORDER_BLOCK_PATTERNS });
    }

    const recorderRequestIds = new Set();
    let recorderAttempts = 0;
    let recorderResponses = 0;
    let recorderBlocks = 0;
    const unsubscribes = [
      subscribe(session, 'Network.requestWillBeSent', ({ request, requestId }) => {
        if (!isRecorderAssetUrl(request?.url)) return;
        recorderAttempts += 1;
        recorderRequestIds.add(requestId);
      }),
      subscribe(session, 'Network.responseReceived', ({ requestId }) => {
        if (recorderRequestIds.has(requestId)) recorderResponses += 1;
      }),
      subscribe(session, 'Network.loadingFailed', ({ blockedReason, requestId }) => {
        if (recorderRequestIds.has(requestId) && blockedReason) recorderBlocks += 1;
      }),
    ];

    const credential = parseCredential(process.env.LONG_SESSION_SMOKE_CREDENTIAL);
    if (credential) {
      await session.send('Network.setCookie', {
        name: credential.name,
        value: credential.value,
        url: baseUrl.origin,
        secure: baseUrl.protocol === 'https:',
        httpOnly: true,
        sameSite: 'Lax',
      });
    }

    try {
      await session.navigate(baseUrl.href);
      const consented = await session.evaluate(
        `globalThis.__REPLAY_AB_EXPLICIT_CONSENT__ === true && globalThis.__lpConsent?.get()?.analytics === true`,
      );
      if (!consented) throw new Error('The explicit analytics-consent bootstrap was not applied.');
      for (let index = 0; index < warmupTours; index += 1) await runTour(session);

      const samples = [await sample(session, 0)];
      const baselineTaskDuration = samples[0]?.taskDurationSeconds ?? 0;
      const startedAt = Date.now();
      const deadline = startedAt + armDurationMs;
      let nextSampleAt = startedAt + sampleIntervalMs;
      let tours = 0;
      while (Date.now() < deadline) {
        await runTour(session);
        tours += 1;
        if (Date.now() >= nextSampleAt) {
          samples.push(await sample(session, tours));
          nextSampleAt = Date.now() + sampleIntervalMs;
        }
      }
      const finalSample = await sample(session, tours);
      samples.push(finalSample);
      return {
        name,
        blockRecorder,
        durationMs: Date.now() - startedAt,
        tours,
        samples,
        taskDurationSeconds: Math.max(0, finalSample.taskDurationSeconds - baselineTaskDuration),
        recorderAttempts,
        recorderResponses,
        recorderBlocks,
      };
    } finally {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    }
  });
}

await mkdir(outputDir, { recursive: true });
const blocked = await runArm({ blockRecorder: true, name: 'recorder-blocked' });
const enabled = await runArm({ blockRecorder: false, name: 'replay-enabled' });
const assessment = assessReplayAb(enabled, blocked);
const report = {
  app: 'learn',
  baseUrl: `${baseUrl.origin}${baseUrl.pathname}`,
  generatedAt: new Date().toISOString(),
  authenticated: Boolean(process.env.LONG_SESSION_SMOKE_CREDENTIAL?.trim()),
  explicitAnalyticsConsent: true,
  armMinutes,
  sampleIntervalSeconds: sampleIntervalMs / 1_000,
  warmupTours,
  routes,
  assessment,
};
const reportPath = join(outputDir, 'learn-replay-ab.json');
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);

console.log(`check:replay-ab report ${reportPath}`);
console.log(
  `replay-enabled: ${enabled.tours} tours, ${enabled.taskDurationSeconds.toFixed(3)} task seconds, ` +
    `${assessment.enabled.steadyHeapMiB.toFixed(1)} MiB steady post-GC heap`,
);
console.log(
  `recorder-blocked: ${blocked.tours} tours, ${blocked.taskDurationSeconds.toFixed(3)} task seconds, ` +
    `${assessment.blocked.steadyHeapMiB.toFixed(1)} MiB steady post-GC heap`,
);
const taskOverhead = assessment.taskOverheadUnbounded
  ? 'unbounded'
  : `${((assessment.taskOverheadFraction ?? 0) * 100).toFixed(1)}%`;
console.log(
  `A/B ${assessment.passed ? 'PASS' : 'FAIL'}: task overhead ${taskOverhead}; ` +
    `heap overhead ${assessment.addedHeapMiB.toFixed(1)} MiB.`,
);
console.log(`Recommendation: ${assessment.recommendation}`);
if (!assessment.passed) process.exitCode = 1;
