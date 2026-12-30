import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';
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

export function resolveChromiumExecutable() {
  for (const envPath of [process.env.CHROME_PATH, process.env.GOOGLE_CHROME_BIN].filter(Boolean)) {
    if (existsSync(envPath)) return envPath;
  }
  const managed = chromium.executablePath();
  if (managed && existsSync(managed)) return undefined;
  const fallback = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (fallback) return fallback;
  throw new Error(
    'Chrome is required for browser smoke checks. Install Playwright Chromium or set CHROME_PATH.',
  );
}

class CdpListenerRegistry extends Map {
  constructor(subscribeSource) {
    super();
    this.subscribeSource = subscribeSource;
    this.bridged = new Set();
  }

  ensureBridged(method) {
    if (this.bridged.has(method)) return;
    this.bridged.add(method);
    this.subscribeSource(method, (params) => {
      const set = super.get(method);
      if (!set) return;
      for (const listener of [...set]) listener(params ?? {});
    });
  }

  get(method) {
    this.ensureBridged(method);
    return super.get(method);
  }

  set(method, listeners) {
    this.ensureBridged(method);
    return super.set(method, listeners);
  }
}

class BaseCdpSession {
  constructor(listeners = new Map()) {
    this.listeners = listeners;
  }

  dispatch(method, params = {}) {
    const listeners = this.listeners.get(method);
    if (!listeners) return;
    for (const listener of [...listeners]) listener(params);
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

  send(_method, _params = {}, _timeoutMs = 20_000) {
    return Promise.reject(new Error('CDP session transport does not implement send().'));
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
}

export class CdpSession extends BaseCdpSession {
  constructor(socket) {
    super();
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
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
      this.dispatch(message.method, message.params ?? {});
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

  async close() {
    this.socket.close?.();
  }
}

export class PlaywrightCdpSession extends BaseCdpSession {
  constructor(cdp) {
    super(new CdpListenerRegistry((method, handler) => cdp.on(method, handler)));
    this.cdp = cdp;
  }

  async send(method, params = {}, timeoutMs = 20_000) {
    let timer;
    try {
      const result = await Promise.race([
        this.cdp.send(method, params),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Timed out waiting for Chrome command ${method}.`));
          }, timeoutMs);
        }),
      ]);
      return result ?? {};
    } finally {
      clearTimeout(timer);
    }
  }

  async close() {
    await this.cdp.detach().catch(() => {});
  }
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
  const executablePath = resolveChromiumExecutable();
  const chromeArgs = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (!enableGpu) chromeArgs.push('--disable-gpu');
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless,
    args: chromeArgs,
  });
  let context;
  let session;
  let networkPolicy;
  try {
    context = await browser.newContext();
    const page = await context.newPage();
    const rawCdp = await context.newCDPSession(page);
    session = new PlaywrightCdpSession(rawCdp);
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('Network.enable');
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
    if (networkFailure && !(error instanceof Error && error.message === networkFailure)) {
      throw new Error(detail);
    }
    throw error;
  } finally {
    networkPolicy?.close();
    await session?.close();
    await context?.close().catch(() => {});
    await browser.close().catch(() => {});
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
