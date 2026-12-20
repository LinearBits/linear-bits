import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import {
  CATALOG_FETCH_PATTERN,
  isExpectedInterceptionCancellation,
  loopbackNetworkViolation,
  parseLocalCatalogTarget,
  rewriteCatalogRequestUrl,
} from './catalogNetworkPolicy.mjs';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.GOOGLE_CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function chromeExecutable() {
  const configured = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (configured) return configured;
  throw new Error(
    'Chrome is required for browser smoke checks. Set CHROME_PATH or GOOGLE_CHROME_BIN.',
  );
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise((resolve) => server.close(resolve));
  if (!port) throw new Error('Unable to allocate a Chrome debugging port.');
  return port;
}

async function waitForJson(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(
    `Chrome DevTools did not start within ${timeoutMs}ms${
      lastError instanceof Error ? `: ${lastError.message}` : ''
    }`,
  );
}

export class CdpSession {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    socket.on('message', (raw) => {
      const message = JSON.parse(String(raw));
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result ?? {});
        return;
      }
      const listeners = this.listeners.get(message.method);
      if (!listeners) return;
      for (const listener of [...listeners]) listener(message.params ?? {});
    });
    socket.on('close', () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Chrome DevTools connection closed.'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 20_000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out waiting for Chrome command ${method}.`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitFor(method, timeoutMs = 20_000) {
    return new Promise((resolve, reject) => {
      const listeners = this.listeners.get(method) ?? new Set();
      const done = (params) => {
        clearTimeout(timer);
        listeners.delete(done);
        resolve(params);
      };
      listeners.add(done);
      this.listeners.set(method, listeners);
      const timer = setTimeout(() => {
        listeners.delete(done);
        reject(new Error(`Timed out waiting for Chrome event ${method}.`));
      }, timeoutMs);
    });
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) ?? new Set();
    listeners.add(listener);
    this.listeners.set(method, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.listeners.delete(method);
    };
  }

  async navigate(url, timeoutMs = 25_000) {
    const loaded = this.waitFor('Page.loadEventFired', timeoutMs);
    const navigated = this.send('Page.navigate', { url }, timeoutMs).then((result) => {
      if (result.errorText) throw new Error(`Navigation failed: ${result.errorText}`);
    });
    await Promise.all([navigated, loaded]);
  }

  async evaluate(expression, { awaitPromise = true, timeoutMs = 20_000 } = {}) {
    const result = await this.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise,
        returnByValue: true,
        userGesture: true,
      },
      timeoutMs,
    );
    if (result.exceptionDetails) {
      const detail =
        result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        'Browser evaluation failed.';
      throw new Error(detail);
    }
    return result.result?.value;
  }

  async close() {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.close();
  }
}

async function connectCdp(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  const session = new CdpSession(socket);
  await session.send('Page.enable');
  await session.send('Runtime.enable');
  await session.send('Network.enable');
  return session;
}

/**
 * The header's star count. GitHub allows 60 anonymous calls an hour, so a long
 * run would fail on its 403s; answer it here instead.
 */
const GITHUB_STARS_PATTERN = 'https://api.github.com/repos/*';

async function installNetworkPolicy(session) {
  const catalogTarget = parseLocalCatalogTarget(process.env.LINEAR_LEARN_LOCAL_CATALOG_URL);
  const rawLocalOnly = process.env.LINEAR_LEARN_REQUIRE_LOOPBACK_NETWORK?.trim() || '0';
  if (rawLocalOnly !== '0' && rawLocalOnly !== '1') {
    throw new Error('LINEAR_LEARN_REQUIRE_LOOPBACK_NETWORK must be 0 or 1');
  }
  const localOnly = rawLocalOnly === '1';
  const failures = [];
  const paused = session.listeners.get('Fetch.requestPaused') ?? new Set();
  const onPaused = (event) => {
    void (async () => {
      const requestedUrl = event.request?.url ?? '';
      const rewritten = rewriteCatalogRequestUrl(requestedUrl, catalogTarget);
      const violation = loopbackNetworkViolation(requestedUrl, {
        required: localOnly,
        catalogTarget,
      });
      try {
        if (requestedUrl.startsWith(GITHUB_STARS_PATTERN.slice(0, -1))) {
          await session.send('Fetch.fulfillRequest', {
            requestId: event.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Access-Control-Allow-Origin', value: '*' },
              { name: 'Content-Type', value: 'application/json' },
            ],
            body: globalThis.Buffer.from('{"stargazers_count":1}').toString('base64'),
          });
        } else if (violation) {
          failures.push(violation);
          await session.send('Fetch.failRequest', {
            requestId: event.requestId,
            errorReason: 'BlockedByClient',
          });
        } else {
          await session.send('Fetch.continueRequest', {
            requestId: event.requestId,
            ...(rewritten ? { url: rewritten } : {}),
          });
        }
      } catch (error) {
        if (!isExpectedInterceptionCancellation(error)) {
          failures.push(
            `catalog/network interception failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    })();
  };
  paused.add(onPaused);
  session.listeners.set('Fetch.requestPaused', paused);

  const patterns = localOnly
    ? ['*']
    : [GITHUB_STARS_PATTERN, ...(catalogTarget ? [CATALOG_FETCH_PATTERN] : [])];
  await session.send('Fetch.enable', {
    patterns: patterns.map((urlPattern) => ({ urlPattern, requestStage: 'Request' })),
  });

  return {
    failure() {
      const unique = [...new Set(failures)];
      return unique.length ? `browser network policy failed: ${unique.join('; ')}` : null;
    },
    close() {
      paused.delete(onPaused);
    },
  };
}

export async function withBrowser(run, { headless = true, enableGpu = false } = {}) {
  const executable = chromeExecutable();
  const port = await availablePort();
  const profile = mkdtempSync(join(tmpdir(), 'linear-learn-smoke-chrome-'));
  const chromeArgs = [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ];
  if (!enableGpu) chromeArgs.push('--disable-gpu');
  if (headless) chromeArgs.unshift('--headless=new');
  const process = spawn(executable, chromeArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  process.stderr.on('data', (chunk) => {
    if (stderr.length < 8_000) stderr += String(chunk);
  });
  let session;
  let networkPolicy;
  try {
    await waitForJson(`http://127.0.0.1:${port}/json/version`);
    const targetResponse = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`,
      { method: 'PUT' },
    );
    if (!targetResponse.ok) {
      throw new Error(`Chrome target creation failed with HTTP ${targetResponse.status}.`);
    }
    const target = await targetResponse.json();
    session = await connectCdp(target.webSocketDebuggerUrl);
    networkPolicy = await installNetworkPolicy(session);
    const result = await run(session);
    await delay(0);
    const networkFailure = networkPolicy.failure();
    if (networkFailure) throw new Error(networkFailure);
    return result;
  } catch (error) {
    const networkFailure = networkPolicy?.failure();
    const detail = [error instanceof Error ? error.message : String(error), networkFailure]
      .filter(Boolean)
      .join(' ');
    if (process.exitCode !== null && stderr.trim()) {
      throw new Error(`${detail} Chrome: ${stderr.trim()}`);
    }
    if (networkFailure && !(error instanceof Error && error.message === networkFailure)) {
      throw new Error(detail);
    }
    throw error;
  } finally {
    networkPolicy?.close();
    await session?.close();
    if (process.exitCode === null && process.signalCode === null) {
      const exited = new Promise((resolve) => process.once('exit', resolve));
      process.kill('SIGTERM');
      await Promise.race([exited, delay(2_000)]);
      if (process.exitCode === null && process.signalCode === null) {
        process.kill('SIGKILL');
        await Promise.race([exited, delay(2_000)]);
      }
    }
    process.stderr?.destroy();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export async function runWorkerSmoke(session) {
  const result = await session.evaluate(`new Promise((resolve) => {
    const expected = "linear-learn-runner-ok";
    const source = "self.postMessage({ ok: true, value: 6 * 7, output: '" + expected + "' });";
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    let worker;
    const timer = setTimeout(() => {
      if (worker) worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ ok: false, error: "worker timeout" });
    }, 5000);
    try {
      worker = new Worker(url);
      worker.onmessage = (event) => {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve(event.data);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve({ ok: false, error: event.message || "worker error" });
      };
    } catch (error) {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve({ ok: false, error: String(error) });
    }
  })`);
  if (!result?.ok || result.value !== 42 || result.output !== 'linear-learn-runner-ok') {
    throw new Error(`JavaScript worker runner failed: ${result?.error ?? 'unexpected result'}`);
  }
}

export async function installAndUpdateServiceWorker(session) {
  const result = await session.evaluate(`(async () => {
    if (!("serviceWorker" in navigator)) return { ok: false, error: "unsupported" };
    let registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) {
      registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    }
    registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("service worker ready timeout")), 20000)
      ),
    ]);
    await registration.update();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const current = (await navigator.serviceWorker.getRegistration()) ?? registration;
    return {
      ok: true,
      active: current.active?.scriptURL ?? "",
      waiting: current.waiting?.scriptURL ?? "",
      installing: current.installing?.scriptURL ?? "",
      controller: navigator.serviceWorker.controller?.scriptURL ?? "",
    };
  })()`);
  if (
    !result?.ok ||
    !/\/sw\.js(?:$|\?)/.test(
      result.active || result.waiting || result.installing || result.controller,
    )
  ) {
    throw new Error(
      `Service worker did not install/update: ${result?.error ?? JSON.stringify(result)}`,
    );
  }

  if (!(await session.evaluate('Boolean(navigator.serviceWorker.controller)'))) {
    const loaded = session.waitFor('Page.loadEventFired');
    await session.send('Page.reload', { ignoreCache: true });
    await loaded;
  }
  if (!(await session.evaluate('Boolean(navigator.serviceWorker.controller)'))) {
    throw new Error('Service worker installed but does not control the app.');
  }
}

export async function verifyOfflineNavigation(session, url, productName) {
  await session.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
    connectionType: 'none',
  });
  try {
    await session.navigate(url);
    const deadline = Date.now() + 15_000;
    let state;
    do {
      state = await session.evaluate(`({
        title: document.title,
        hasRoot: Boolean(document.querySelector("#root")),
        bootShell: Boolean(document.querySelector("main.boot-shell")),
        bootError: Boolean(document.querySelector('main.boot-shell .boot-card__reload')),
        appMain: Boolean(document.querySelector("main#main-content[data-route]")),
        route: document.querySelector("main#main-content")?.getAttribute("data-route") ?? "",
        dashboard: Boolean(
          document.querySelector('#learning-dashboard-title')
        ),
        bodyLength: document.body?.textContent?.trim().length ?? 0,
      })`);
      if (!state?.bootShell && state?.appMain && state?.dashboard) break;
      await delay(100);
    } while (Date.now() < deadline);
    const title = String(state?.title ?? '');
    const hasBrand = title.endsWith(`· ${productName}`);
    if (
      !state?.hasRoot ||
      state.bootShell ||
      state.bootError ||
      !state.appMain ||
      state.route !== 'learn' ||
      !state.dashboard ||
      state.bodyLength < 10 ||
      !hasBrand
    ) {
      throw new Error(`Offline navigation did not mount the dashboard: ${JSON.stringify(state)}`);
    }
  } finally {
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
      connectionType: 'wifi',
    });
  }
}
