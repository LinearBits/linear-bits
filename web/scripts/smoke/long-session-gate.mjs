#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import {
  isExpectedLongSessionRuntimeIssue,
  loadingFailureIssue,
  longSessionRouteContract,
  longSessionRouteFailures,
  responseFailureIssue,
} from './longSessionGate.lib.mjs';
import { parseSmokeCredential } from './smokeCredential.lib.mjs';

const baseUrl = new URL(process.env.LONG_SESSION_BASE_URL?.trim() || 'http://localhost:4321/');
assertDirectDevelopmentQaOrigin(baseUrl, 'LONG_SESSION_BASE_URL');
const localBase = ['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname);
const warmupCycles = positiveInt(process.env.LONG_SESSION_WARMUP_CYCLES, 5);
const measuredCycles = positiveInt(process.env.LONG_SESSION_CYCLES, 50);
const sampleEvery = positiveInt(process.env.LONG_SESSION_SAMPLE_EVERY, 5);
const hiddenCheckMs = positiveInt(process.env.LONG_SESSION_HIDDEN_MS, 30_000);
const writeSnapshots = process.env.LONG_SESSION_HEAP_SNAPSHOTS !== '0';
const routeSettleTimeoutMs = 45_000;
const viewportNames = (process.env.LONG_SESSION_VIEWPORTS || 'desktop,mobile')
  .split(',')
  .map((value) => value.trim())
  .filter((value) => value === 'desktop' || value === 'mobile');
const outputDir = process.env.LONG_SESSION_OUTPUT_DIR?.trim()
  ? resolve(process.env.LONG_SESSION_OUTPUT_DIR)
  : await mkdtemp(join(tmpdir(), 'linear-learn-long-session-'));
const repoRoot = resolve(import.meta.dirname, '../../..');
const credential = parseSmokeCredential(
  process.env.LONG_SESSION_SMOKE_CREDENTIAL,
  'LONG_SESSION_SMOKE_CREDENTIAL',
);

const VIEWPORTS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  mobile: { width: 390, height: 844, deviceScaleFactor: 1, mobile: true },
};

const ROUTES = [
  '',
  'home',
  'about',
  'pricing',
  'terms',
  'privacy',
  'start',
  'learn',
  'learn/pattern-verse',
  'learn/certifications',
  'learn/memory-language',
  'learn/memory-language/field-signs',
  'learn/problems',
  'learn/problems/binary-search',
  'learn/memory-rooms',
  'learn/memory-rooms#p/two-sum',
  'learn/scenes',
  'learn/map',
  'learn/map/arrays',
  'learn/plans',
  'learn/studio?page=gallery',
  'learn/studio?item=backtracking-pruning',
  'learn/studio?item=n-queens',
  'learn/studio?item=backtracking-checkpoint',
  'learn/studio?mode=visualize&focus=canvas&variant=interview',
  'learn/mobile',
  'learn/dojo',
  'learn/tech',
  'learn/tech/typescript',
  'learn/scratch',
  'learn/mind-maps',
  'admin',
  'profile',
  'store',
  'calendly',
  'interviews',
  'interview',
  'verify',
  'book',
  'manage',
  'reset-password',
];
const ACTION_ROUTES = ROUTES.at(-1) === 'home' ? ROUTES : [...ROUTES, 'home'];

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function percentile(values, fraction) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
}

function median(values) {
  return percentile(values, 0.5);
}

function slope(samples) {
  if (samples.length < 2) return 0;
  const meanX = samples.reduce((sum, sample) => sum + sample.cycle, 0) / samples.length;
  const meanY = samples.reduce((sum, sample) => sum + sample.heapMiB, 0) / samples.length;
  let numerator = 0;
  let denominator = 0;
  for (const sample of samples) {
    numerator += (sample.cycle - meanX) * (sample.heapMiB - meanY);
    denominator += (sample.cycle - meanX) ** 2;
  }
  return denominator === 0 ? 0 : numerator / denominator;
}

function subscribe(session, method, listener) {
  const listeners = session.listeners.get(method) ?? new Set();
  listeners.add(listener);
  session.listeners.set(method, listeners);
  return () => listeners.delete(listener);
}

function remoteObjectText(remoteObject) {
  if (Object.prototype.hasOwnProperty.call(remoteObject ?? {}, 'value')) {
    try {
      return typeof remoteObject.value === 'string'
        ? remoteObject.value
        : JSON.stringify(remoteObject.value);
    } catch {
      return String(remoteObject.value);
    }
  }
  return remoteObject?.description ?? remoteObject?.type ?? 'unknown console value';
}

function createRuntimeRecorder(session) {
  const issues = [];
  let currentRoute = '/';
  const add = (kind, detail) => {
    if (
      detail &&
      !isExpectedLongSessionRuntimeIssue(kind, currentRoute || '/', detail, { localBase })
    ) {
      issues.push({ kind, route: currentRoute || '/', detail });
    }
  };
  const removes = [
    subscribe(session, 'Runtime.consoleAPICalled', (event) => {
      if (event.type !== 'error' && event.type !== 'assert') return;
      add(`console.${event.type}`, event.args.map(remoteObjectText).join(' '));
    }),
    subscribe(session, 'Runtime.exceptionThrown', (event) => {
      const details = event.exceptionDetails ?? {};
      add(
        'page-exception',
        details.exception?.description ??
          details.text ??
          `${details.url ?? 'unknown source'}:${details.lineNumber ?? 0}`,
      );
    }),
    subscribe(session, 'Log.entryAdded', (event) => {
      if (event.entry?.level !== 'error') return;
      add('browser-log', [event.entry.url, event.entry.text].filter(Boolean).join(' '));
    }),
    subscribe(session, 'Network.loadingFailed', (event) => {
      add('network-load', loadingFailureIssue(event, currentRoute));
    }),
    subscribe(session, 'Network.responseReceived', (event) => {
      add('network-response', responseFailureIssue(event, currentRoute));
    }),
  ];
  return {
    setRoute(route) {
      currentRoute = route || '/';
    },
    snapshot() {
      const seen = new Set();
      return issues.filter((issue) => {
        const key = `${issue.kind}:${issue.route}:${issue.detail}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    close() {
      for (const remove of removes) remove();
    },
  };
}

function git(command) {
  try {
    return execFileSync('git', command, { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unavailable';
  }
}

async function buildEvidence() {
  let distTimestamp = null;
  try {
    distTimestamp = (await stat(join(repoRoot, 'web/dist'))).mtime.toISOString();
  } catch {
    distTimestamp = null;
  }
  const assets = [];
  try {
    const html = await (await fetch(baseUrl)).text();
    const paths = [
      ...new Set(
        [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)].map(
          (match) => match[1],
        ),
      ),
    ];
    for (const path of paths) {
      const url = new URL(path, baseUrl);
      const body = Buffer.from(await (await fetch(url)).arrayBuffer());
      assets.push({
        path: url.pathname,
        bytes: body.byteLength,
        sha256: createHash('sha256').update(body).digest('hex'),
      });
    }
  } catch {
    assets.length = 0;
  }
  return {
    sha: git(['rev-parse', 'HEAD']),
    branch: git(['branch', '--show-current']),
    dirty: git(['status', '--short']),
    distTimestamp,
    runtimeAssets: assets,
  };
}

const diagnosticScript = String.raw`(() => {
  const state = {
    longTasks: { count: 0, duration: 0, max: 0 },
    mediaTracks: [],
    audioContexts: [],
    webglContexts: 0,
    webglResources: 0,
  };
  try {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        state.longTasks.count += 1;
        state.longTasks.duration += entry.duration;
        state.longTasks.max = Math.max(state.longTasks.max, entry.duration);
      }
    });
    observer.observe({ type: 'longtask', buffered: true });
  } catch {}
  try {
    const media = navigator.mediaDevices;
    const original = media?.getUserMedia?.bind(media);
    if (original) media.getUserMedia = async (...args) => {
      const stream = await original(...args);
      for (const track of stream.getTracks()) state.mediaTracks.push(new WeakRef(track));
      return stream;
    };
  } catch {}
  for (const key of ['AudioContext', 'webkitAudioContext']) {
    try {
      const Original = globalThis[key];
      if (!Original) continue;
      globalThis[key] = class extends Original {
        constructor(...args) {
          super(...args);
          state.audioContexts.push(new WeakRef(this));
        }
      };
    } catch {}
  }
  try {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const seenContexts = new WeakSet();
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      const context = originalGetContext.call(this, type, ...args);
      if (!context || !String(type).startsWith('webgl') || seenContexts.has(context)) return context;
      seenContexts.add(context);
      state.webglContexts += 1;
      this.addEventListener('webglcontextlost', () => {
        state.webglContexts = Math.max(0, state.webglContexts - 1);
      }, { once: true });
      for (const suffix of ['Buffer', 'Framebuffer', 'Program', 'Query', 'Renderbuffer', 'Sampler', 'Shader', 'Texture', 'TransformFeedback', 'VertexArray']) {
        const createName = 'create' + suffix;
        const deleteName = 'delete' + suffix;
        if (typeof context[createName] !== 'function' || typeof context[deleteName] !== 'function') continue;
        const active = new WeakSet();
        const create = context[createName].bind(context);
        const remove = context[deleteName].bind(context);
        context[createName] = (...createArgs) => {
          const resource = create(...createArgs);
          if (resource) {
            active.add(resource);
            state.webglResources += 1;
          }
          return resource;
        };
        context[deleteName] = (resource) => {
          if (resource && active.has(resource)) {
            active.delete(resource);
            state.webglResources = Math.max(0, state.webglResources - 1);
          }
          return remove(resource);
        };
      }
      return context;
    };
  } catch {}
  globalThis.__LONG_SESSION_DIAGNOSTICS__ = () => {
    state.mediaTracks = state.mediaTracks.filter((ref) => ref.deref());
    state.audioContexts = state.audioContexts.filter((ref) => ref.deref());
    return {
      longTasks: { ...state.longTasks },
      mediaTracks: state.mediaTracks.filter((ref) => ref.deref()?.readyState === 'live').length,
      audioContexts: state.audioContexts.filter((ref) => {
        const value = ref.deref();
        return value && value.state !== 'closed';
      }).length,
      canvases: document.querySelectorAll('canvas').length,
      webglContexts: state.webglContexts,
      webglResources: state.webglResources,
    };
  };
  globalThis.__LONG_SESSION_RESET_LONG_TASKS__ = () => {
    state.longTasks = { count: 0, duration: 0, max: 0 };
  };
})()`;

async function persistentNavigate(session, route) {
  const target = new URL(route, baseUrl).href;
  const duration = await session.evaluate(String.raw`(async () => {
    const started = performance.now();
    const target = ${JSON.stringify(target)};
    const previous = location.href;
    history.pushState({ longSession: true }, '', target);
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    if (new URL(previous).hash !== new URL(target).hash) {
      dispatchEvent(new HashChangeEvent('hashchange', { oldURL: previous, newURL: target }));
    }
    const deadline = performance.now() + ${routeSettleTimeoutMs};
    let prior = '';
    let stable = 0;
    let settledAt = performance.now();
    while (performance.now() < deadline) {
      const root = document.getElementById('root');
      const current = [location.href, root?.childElementCount ?? 0, root?.innerText?.length ?? 0,
        document.querySelectorAll('[aria-busy="true"]').length].join('|');
      if (current === prior) stable += 1;
      else {
        stable = 0;
        settledAt = performance.now();
      }
      prior = current;
      if (stable >= 3) break;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    return settledAt - started;
  })()`);
  const contract = longSessionRouteContract(route);
  if (!contract) return duration;

  const deadline = Date.now() + routeSettleTimeoutMs;
  let failures = [];
  let observedState = null;
  do {
    observedState = await session.evaluate(String.raw`(() => {
      const contract = ${JSON.stringify(contract)};
      const bodyText = document.body?.innerText ?? '';
      return {
        currentUrl: location.href,
        title: document.title,
        main: Boolean(document.querySelector('main#main-content')),
        route: document.querySelector('main#main-content')?.getAttribute('data-route') || '',
        selectorFound: Boolean(document.querySelector(contract.expectedSelector)),
        expectedTextFound: !contract.expectedText || bodyText.includes(contract.expectedText),
        gateFound: Boolean(document.querySelector('.product-auth-gate')),
        forbiddenTextFound: contract.forbiddenText.filter((text) => bodyText.includes(text)),
        headings: [...document.querySelectorAll('h1')]
          .map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .slice(0, 4),
      };
    })()`);
    failures = longSessionRouteFailures(observedState, contract, {
      authenticated: Boolean(credential),
    });
    if (failures.length === 0) return duration;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
  } while (Date.now() < deadline);
  throw new Error(
    `${route || '/'} did not settle on its authenticated surface: ${failures.join('; ')}; observed ${JSON.stringify(observedState)}`,
  );
}

async function forceGc(session) {
  await session.send('HeapProfiler.enable');
  await session.send('HeapProfiler.collectGarbage');
  await session.send('HeapProfiler.collectGarbage');
}

async function sample(session, cycle, counters) {
  const [heap, dom, perf, targets, page] = await Promise.all([
    session.send('Runtime.getHeapUsage'),
    session.send('Memory.getDOMCounters'),
    session.send('Performance.getMetrics'),
    session.send('Target.getTargets'),
    session.evaluate(`globalThis.__LONG_SESSION_DIAGNOSTICS__?.() ?? {}`),
  ]);
  const metrics = Object.fromEntries(perf.metrics.map((item) => [item.name, item.value]));
  const workers = targets.targetInfos.filter((target) =>
    ['worker', 'shared_worker', 'service_worker'].includes(target.type),
  ).length;
  return {
    cycle,
    heapMiB: heap.usedSize / 1024 / 1024,
    documents: dom.documents,
    nodes: dom.nodes,
    listeners: dom.jsEventListeners,
    taskDurationSeconds: metrics.TaskDuration ?? 0,
    requests: counters.requests,
    workers,
    sockets: counters.sockets.size,
    ...page,
  };
}

async function takeHeapSnapshot(session, path) {
  const stream = createWriteStream(path);
  const unsubscribe = subscribe(session, 'HeapProfiler.addHeapSnapshotChunk', ({ chunk }) => {
    stream.write(chunk);
  });
  await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }, 300_000);
  unsubscribe();
  await new Promise((resolveEnd, reject) => {
    stream.on('error', reject);
    stream.end(resolveEnd);
  });
}

async function runTour(session, runtimeRecorder) {
  const durations = [];
  for (const route of ROUTES) {
    runtimeRecorder.setRoute(route);
    durations.push(await persistentNavigate(session, route));
  }
  if (ROUTES.at(-1) !== 'home') {
    runtimeRecorder.setRoute('home');
    durations.push(await persistentNavigate(session, 'home'));
  }
  return durations;
}

function actionRouteSummary(cycleDurations) {
  const finalCycles = cycleDurations.slice(-Math.min(10, cycleDurations.length));
  return ACTION_ROUTES.map((route, index) => {
    const values = finalCycles.flatMap((cycle) =>
      typeof cycle[index] === 'number' ? [cycle[index]] : [],
    );
    return { route: route || '/', medianMs: median(values), p95Ms: percentile(values, 0.95) };
  }).sort((left, right) => right.p95Ms - left.p95Ms);
}

async function hiddenTabCheck(session, counters) {
  const original = await session.send('Target.getTargetInfo');
  const before = await sample(session, -1, counters);
  const requestStart = counters.requests;
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  const auxiliary = await session.send('Target.createTarget', {
    url: baseUrl.href,
    background: false,
  });
  await session.send('Target.activateTarget', { targetId: auxiliary.targetId });
  await new Promise((resolveDelay) => setTimeout(resolveDelay, hiddenCheckMs));
  if (!(await session.evaluate('document.hidden'))) {
    throw new Error('The long-session background check requires a hidden tab.');
  }
  await session.send('Target.activateTarget', { targetId: original.targetInfo.targetId });
  const after = await sample(session, -1, counters);
  await session.send('Target.closeTarget', { targetId: auxiliary.targetId });
  return {
    durationMs: hiddenCheckMs,
    taskSeconds: after.taskDurationSeconds - before.taskDurationSeconds,
    requests: counters.requests - requestStart,
    socketDelta: after.sockets - before.sockets,
  };
}

function assess(baseline, end, samples, cycleDurations, hidden, runtimeIssues) {
  const heapAllowance = Math.max(15, baseline.heapMiB * 0.15);
  const nodeAllowance = Math.max(200, baseline.nodes * 0.1);
  const listenerAllowance = Math.max(20, baseline.listeners * 0.1);
  const first = cycleDurations.slice(0, Math.min(10, cycleDurations.length));
  const last = cycleDurations.slice(-Math.min(10, cycleDurations.length));
  const finalSix = samples.slice(-6);
  const allActions = cycleDurations.flatMap((cycle) => cycle);
  const finalActions = allActions.slice(-Math.min(10 * ACTION_ROUTES.length, allActions.length));
  const ownership = [
    'mediaTracks',
    'audioContexts',
    'workers',
    'sockets',
    'canvases',
    'webglContexts',
    'webglResources',
  ];
  const checks = {
    heapDelta: end.heapMiB - baseline.heapMiB <= heapAllowance,
    heapSlope: slope(finalSix) <= 0.5,
    documents: end.documents <= baseline.documents,
    nodes: end.nodes - baseline.nodes <= nodeAllowance,
    listeners: end.listeners - baseline.listeners <= listenerAllowance,
    ownership: ownership.every((key) => end[key] <= baseline[key]),
    median: median(last.flat()) <= Math.max(1, median(first.flat()) * 1.2),
    p95: percentile(finalActions, 0.95) <= 200,
    longTask: end.longTasks.max <= 500,
    hiddenTask: hidden.taskSeconds <= 1,
    hiddenSockets: hidden.socketDelta <= 0,
    runtimeErrors: runtimeIssues.length === 0,
  };
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    heapAllowanceMiB: heapAllowance,
    nodeAllowance,
    listenerAllowance,
    finalSixSlopeMiBPerCycle: slope(finalSix),
    firstTenMedianMs: median(first.flat()),
    finalTenMedianMs: median(last.flat()),
    finalActionsP95Ms: percentile(finalActions, 0.95),
    slowestActionRoutes: actionRouteSummary(cycleDurations).slice(0, 10),
  };
}

async function runViewport(name) {
  return withBrowser(
    async (session) => {
      await session.send('Performance.enable');
      await session.send('Log.enable');
      await session.send('Target.setDiscoverTargets', { discover: true });
      await session.send('Emulation.setDeviceMetricsOverride', VIEWPORTS[name]);
      await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await session.send('Page.addScriptToEvaluateOnNewDocument', { source: diagnosticScript });
      const counters = { requests: 0, sockets: new Set() };
      const runtimeRecorder = createRuntimeRecorder(session);
      const removes = [
        subscribe(session, 'Network.requestWillBeSent', () => {
          counters.requests += 1;
        }),
        subscribe(session, 'Network.webSocketCreated', ({ requestId }) => {
          counters.sockets.add(requestId);
        }),
        subscribe(session, 'Network.webSocketClosed', ({ requestId }) => {
          counters.sockets.delete(requestId);
        }),
      ];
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
      await session.navigate(baseUrl.href);
      if (await session.evaluate('document.hidden')) {
        throw new Error('The long-session navigation check requires a visible tab.');
      }
      for (let cycle = 1; cycle <= warmupCycles; cycle += 1) {
        await runTour(session, runtimeRecorder);
      }
      await forceGc(session);
      await session.evaluate(`globalThis.__LONG_SESSION_RESET_LONG_TASKS__?.()`);
      const baseline = await sample(session, 0, counters);
      const snapshotPrefix = join(outputDir, `learn-${name}`);
      if (writeSnapshots) {
        await takeHeapSnapshot(session, `${snapshotPrefix}-baseline.heapsnapshot`);
      }
      const samples = [baseline];
      const cycleDurations = [];
      for (let cycle = 1; cycle <= measuredCycles; cycle += 1) {
        cycleDurations.push(await runTour(session, runtimeRecorder));
        if (cycle % sampleEvery === 0 || cycle === measuredCycles) {
          await forceGc(session);
          samples.push(await sample(session, cycle, counters));
        }
      }
      await forceGc(session);
      const end = await sample(session, measuredCycles, counters);
      if (samples.at(-1)?.cycle === measuredCycles) samples[samples.length - 1] = end;
      else samples.push(end);
      if (writeSnapshots) await takeHeapSnapshot(session, `${snapshotPrefix}-end.heapsnapshot`);
      const hidden = await hiddenTabCheck(session, counters);
      removes.forEach((remove) => remove());
      const runtimeIssues = runtimeRecorder.snapshot();
      runtimeRecorder.close();
      return {
        viewport: name,
        baseline,
        end,
        samples,
        hidden,
        runtimeIssues,
        assessment: assess(baseline, end, samples, cycleDurations, hidden, runtimeIssues),
      };
    },
    { enableGpu: true },
  );
}

await mkdir(outputDir, { recursive: true });
const evidence = await buildEvidence();
const results = [];
for (const viewport of viewportNames) results.push(await runViewport(viewport));
const report = {
  app: 'learn',
  baseUrl: baseUrl.origin,
  generatedAt: new Date().toISOString(),
  warmupCycles,
  measuredCycles,
  sampleEvery,
  writeSnapshots,
  routeCount: ROUTES.length,
  authenticated: Boolean(credential),
  evidence,
  results,
};
const reportPath = join(outputDir, 'learn-long-session.json');
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`check:long-session report ${reportPath}`);
for (const result of results) {
  console.log(
    `${result.viewport}: ${result.assessment.passed ? 'PASS' : 'FAIL'} ` +
      `heap ${result.baseline.heapMiB.toFixed(1)}→${result.end.heapMiB.toFixed(1)} MiB ` +
      `slope ${result.assessment.finalSixSlopeMiBPerCycle.toFixed(3)} MiB/cycle`,
  );
  for (const issue of result.runtimeIssues) {
    console.error(`  ${issue.kind} ${issue.route}: ${issue.detail}`);
  }
}
if (results.some((result) => !result.assessment.passed)) process.exitCode = 1;
