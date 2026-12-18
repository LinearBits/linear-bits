#!/usr/bin/env node
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import { createAllRoutesBrowserAudit } from '../lib/all-routes-browser-audit.mjs';
import { buildAllSmokeRoutes } from './allRoutesCatalog.mjs';
import {
  acquisitionSeoDetailRoutes,
  assertSemanticRouteContracts,
  uncoveredPageRoutes,
  assertSmokeIdentity,
  collectActionableBrowserErrors,
  collectExpectationIssues,
  collectForbiddenSelectorIssues,
  collectLocationIssues,
  collectStructureIssues,
  elementVisibilityState,
  expectedRoutePath,
  expectedRouteUrl,
  findExpectedVisibleText,
  isAwaitedImageTimedOut,
  isBrokenImageState,
  isImageRectInViewport,
  isVisibleSelectorState,
  isVisibleTextRect,
  matchesExpectedState,
  parseSmokeTimeout,
  requireSiteFeatureFlag,
  resolveSmokeSession,
  shouldAwaitImageState,
  visibleBodyText,
} from '../lib/all-routes-smoke-contract.mjs';

const SMOKE_NAME = 'check:all-routes';

const rawBaseUrl = globalThis.process.env.LINEAR_LEARN_URL?.trim() || 'http://localhost:4321/';
const baseUrl = new globalThis.URL(rawBaseUrl);
assertDirectDevelopmentQaOrigin(baseUrl, 'LINEAR_LEARN_URL');
baseUrl.hash = '';
baseUrl.search = '';
baseUrl.pathname = `${baseUrl.pathname.replace(/\/+$/, '')}/`;
const isLocalBase = baseUrl.hostname === 'localhost' || baseUrl.hostname === '127.0.0.1';
const runnerDisabled = globalThis.process.env.LINEAR_LEARN_SMOKE_RUNNER_DISABLED === '1';
const configuredApiUrl = globalThis.process.env.LINEAR_LEARN_API_URL?.trim();
const apiUrl = configuredApiUrl
  ? new globalThis.URL(configuredApiUrl)
  : isLocalBase
    ? new globalThis.URL(`${baseUrl.protocol}//${baseUrl.hostname}:8070/`)
    : baseUrl;
assertDirectDevelopmentQaOrigin(apiUrl, 'LINEAR_LEARN_API_URL');
if (runnerDisabled && (!isLocalBase || !['localhost', '127.0.0.1'].includes(apiUrl.hostname))) {
  throw new Error('LINEAR_LEARN_SMOKE_RUNNER_DISABLED is only for a loopback stack');
}
const auditedOrigins = new Set([baseUrl.origin, apiUrl.origin]);
const configuredCatalogUrl = globalThis.process.env.LINEAR_LEARN_LOCAL_CATALOG_URL?.trim();
if (configuredCatalogUrl) auditedOrigins.add(new globalThis.URL(configuredCatalogUrl).origin);

const {
  role: smokeRole,
  sessionCookie,
  authenticated,
  canOpenPaidRoutes,
} = resolveSmokeSession(
  globalThis.process.env.LINEAR_LEARN_SMOKE_ROLE,
  globalThis.process.env.LINEAR_LEARN_SMOKE_SESSION_COOKIE,
);

const configuredOutput = globalThis.process.env.LEARN_ALL_ROUTES_SCREENSHOT_DIR?.trim();
const outputDir = configuredOutput
  ? resolve(configuredOutput)
  : await mkdtemp(join(tmpdir(), 'linear-learn-all-routes-'));
const timeoutMs = parseSmokeTimeout(globalThis.process.env.LINEAR_LEARN_SMOKE_TIMEOUT_MS);
const configuredRouteIds = globalThis.process.env.LINEAR_LEARN_SMOKE_ROUTES?.trim();
const checksStudioRun =
  !configuredRouteIds ||
  configuredRouteIds.split(',').some((id) => id.trim() === 'studio-problem-run');
const imageTimeoutMs = Math.min(timeoutMs, 15_000);
const seoRouteShells = JSON.parse(
  await readFile(new globalThis.URL('../../public/seo-route-shells.json', import.meta.url), 'utf8'),
);
const acquisitionRoutes = acquisitionSeoDetailRoutes(seoRouteShells, smokeRole);

// Both smokes drive a REAL running app (dev server or a deployed origin) — the
// route list asserts server-rendered states like "Booking not found", so a bare
// static dist cannot satisfy it. Without this probe an unreachable base URL died
// with "Timed out waiting for Chrome event Page.loadEventFired", which reads as
// a browser bug rather than "nothing is listening".
async function requireReachableApp(url) {
  const target = new globalThis.URL(url);
  try {
    const controller = new globalThis.AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const response = await globalThis.fetch(target, { signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (response.ok || response.status === 304) return;
    globalThis.console.error(`${SMOKE_NAME}: ${target.href} answered HTTP ${response.status}.`);
  } catch (error) {
    globalThis.console.error(`${SMOKE_NAME}: cannot reach ${target.href} (${error.message}).`);
  }
  globalThis.console.error('');
  globalThis.console.error('This smoke needs the app AND its API running. Start one, then re-run:');
  globalThis.console.error(
    '  npm run dev                     # then LINEAR_LEARN_URL=http://localhost:4321/',
  );
  globalThis.console.error('  LINEAR_LEARN_URL=https://linearbits.com/ npm run ' + SMOKE_NAME);
  globalThis.process.exit(1);
}

async function assertSmokeSession(browser) {
  await browser.navigate(baseUrl.href, timeoutMs);
  const identity = await browser.evaluate(`fetch(${JSON.stringify(
    new globalThis.URL('api/auth/me', apiUrl).href,
  )}, {
    credentials: 'include',
    cache: 'no-store',
  }).then(async (response) => ({
    status: response.status,
    body: response.status === 204 ? null : await response.json().catch(() => null),
  }))`);
  assertSmokeIdentity(smokeRole, identity);
}

async function fetchSiteConfig() {
  const target = new globalThis.URL('api/config/site', apiUrl);
  const controller = new globalThis.AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await globalThis.fetch(target, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${target.href} answered HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${SMOKE_NAME}: could not read the authoritative site feature flags (${message})`,
      { cause: error },
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

await requireReachableApp(baseUrl);
const siteConfig = await fetchSiteConfig();
const techEnabled = requireSiteFeatureFlag(siteConfig, 'tech');
const mindMapsEnabled = requireSiteFeatureFlag(siteConfig, 'mind_maps');
const jobsEnabled = requireSiteFeatureFlag(siteConfig, 'jobs');
const jobsOpen = jobsEnabled && requireSiteFeatureFlag(siteConfig, 'jobs_customers');
const feedbackEnabled = requireSiteFeatureFlag(siteConfig, 'feedback');
const jobsClosedTitle = jobsEnabled ? 'This page does not exist' : 'Jobs is unavailable';
let freeQuota;
if (smokeRole === 'free' && checksStudioRun) {
  const response = await globalThis.fetch(new globalThis.URL('api/learning/run-quota', apiUrl), {
    headers: { Cookie: `linear_pad_session=${sessionCookie}` },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Free run allowance answered HTTP ${response.status}`);
  freeQuota = await response.json();
}

const allRoutes = buildAllSmokeRoutes({
  baseUrl,
  isLocalBase,
  smokeRole,
  authenticated,
  canOpenPaidRoutes,
  techEnabled,
  mindMapsEnabled,
  jobsEnabled,
  jobsOpen,
  feedbackEnabled,
  jobsClosedTitle,
  acquisitionRoutes,
  freeQuota,
  checksStudioRun,
  runnerDisabled,
});

// Pages with no bespoke entry above are still visited, by their main region.
allRoutes.push(
  ...uncoveredPageRoutes(
    await readFile(
      new globalThis.URL('../../src/lib/navigation/routeManifest.generated.ts', import.meta.url),
      'utf8',
    ),
    allRoutes,
  ),
);

assertSemanticRouteContracts(allRoutes);

const routes = configuredRouteIds
  ? configuredRouteIds.split(',').map((rawId) => {
      const id = rawId.trim();
      const route = allRoutes.find((candidate) => candidate.id === id);
      if (!route) {
        throw new Error(
          `Unknown LINEAR_LEARN_SMOKE_ROUTES id "${id}". Expected one of: ${allRoutes
            .map((candidate) => candidate.id)
            .join(', ')}`,
        );
      }
      return route;
    })
  : allRoutes;

const viewports = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];
const parsedBrowserBatchSize = Number(globalThis.process.env.LINEAR_LEARN_SMOKE_BROWSER_BATCH_SIZE);
const browserBatchSize =
  Number.isInteger(parsedBrowserBatchSize) && parsedBrowserBatchSize > 0
    ? parsedBrowserBatchSize
    : 8;
const routeBatches = Array.from(
  { length: Math.ceil(routes.length / browserBatchSize) },
  (_, index) => routes.slice(index * browserBatchSize, (index + 1) * browserBatchSize),
);
const parsedBrowserConcurrency = Number(globalThis.process.env.LINEAR_LEARN_SMOKE_CONCURRENCY);
const browserConcurrency =
  Number.isInteger(parsedBrowserConcurrency) &&
  parsedBrowserConcurrency > 0 &&
  parsedBrowserConcurrency <= 8
    ? parsedBrowserConcurrency
    : 1;

const delay = (ms) => new Promise((resolveDelay) => globalThis.setTimeout(resolveDelay, ms));

function subscribeCdp(browser, method, listener) {
  if (!(browser?.listeners instanceof Map)) return () => {};
  const listeners = browser.listeners.get(method) ?? new Set();
  listeners.add(listener);
  browser.listeners.set(method, listeners);
  return () => listeners.delete(listener);
}

function createNavigationRecorder(browser) {
  const urls = [];
  const record = (value) => {
    if (typeof value === 'string' && value) urls.push(value);
  };
  const unsubscribe = [
    subscribeCdp(browser, 'Page.frameRequestedNavigation', (event) => record(event.url)),
    subscribeCdp(browser, 'Network.requestWillBeSent', (event) => {
      if (event.type === 'Document') record(event.request?.url);
    }),
  ];

  return {
    reset() {
      urls.length = 0;
    },
    snapshot() {
      return [...new Set(urls)];
    },
    close() {
      for (const remove of unsubscribe) remove();
    },
  };
}

function findSiblingRedirect(route, requestedUrl, navigationUrls) {
  for (const rawUrl of [...navigationUrls].reverse()) {
    try {
      const candidate = new globalThis.URL(rawUrl);
      const from = candidate.searchParams.get('from');
      if (
        candidate.origin !== baseUrl.origin &&
        candidate.pathname === route.expectedRedirectPath &&
        from === requestedUrl
      ) {
        return candidate.href;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function waitForSiblingRedirect(route, requestedUrl, navigationRecorder) {
  const deadline = Date.now() + Math.min(timeoutMs, 5_000);
  while (Date.now() < deadline) {
    const observed = findSiblingRedirect(route, requestedUrl, navigationRecorder.snapshot());
    if (observed) return observed;
    await delay(50);
  }
  return null;
}

async function waitForStablePage(browser, route, expectedUrl) {
  const deadline = Date.now() + timeoutMs;
  let previousSignature = '';
  let stableSamples = 0;
  let state;
  const expectedAnyText = route.expectedAnyText ?? [];
  const expectedSelector = route.expectedSelector ?? '';
  const expectedStateMode = route.expectedStateMode ?? 'any';
  const allowStateFailure = route.allowStateFailure === true;
  const requireStructure = route.kind !== 'sibling-redirect';

  while (Date.now() < deadline) {
    state = await browser.evaluate(String.raw`(() => {
      const elementVisibilityState = ${elementVisibilityState.toString()};
      const findExpectedVisibleText = ${findExpectedVisibleText.toString()};
      const isVisibleSelectorState = ${isVisibleSelectorState.toString()};
      const isVisibleTextRect = ${isVisibleTextRect.toString()};
      const matchesExpectedState = ${matchesExpectedState.toString()};
      const visibleBodyText = ${visibleBodyText.toString()};
      const expectedAnyText = ${JSON.stringify(expectedAnyText)};
      const expectedSelector = ${JSON.stringify(expectedSelector)};
      const expectedStateMode = ${JSON.stringify(expectedStateMode)};
      const allowStateFailure = ${JSON.stringify(allowStateFailure)};
      const requireStructure = ${JSON.stringify(requireStructure)};
      const root = document.getElementById('root');
      const textLength = root?.innerText?.trim().length ?? 0;
      const visibilityCache = new WeakMap();
      const visible = (element) => {
        const cached = visibilityCache.get(element);
        if (cached !== undefined) return cached;
        const next = isVisibleSelectorState(elementVisibilityState(element));
        visibilityCache.set(element, next);
        return next;
      };
      const selectorMatches = expectedSelector
        ? [...document.querySelectorAll(expectedSelector)]
        : [];
      const selectorVisibleCount = selectorMatches.filter(visible).length;
      const expectedVisibleText = visibleBodyText(visible, isVisibleTextRect);
      const normalizedRootText = root?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
      const statusElements = [...document.querySelectorAll('[role="status"]')].filter(visible);
      const pendingTexts = statusElements.flatMap((element) => {
        const text = element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        const loading = /^Loading(?:…|\.\.\.|\s)/i.test(text);
        const catalogConnecting = text.includes('Connecting…') && text.includes('Retry');
        const busy = element.getAttribute('aria-busy') === 'true';
        return loading || catalogConnecting || busy ? [text] : [];
      });
      const preparingLearn = document.querySelector(
        '[aria-label="Preparing your learning workspace"]',
      );
      if (preparingLearn && visible(preparingLearn)) {
        pendingTexts.push('Preparing your learning workspace');
      }
      const hasExpectedState = expectedAnyText.length > 0 || Boolean(expectedSelector);
      const expectation = {
        expectedAnyText,
        matchedText: findExpectedVisibleText(expectedAnyText, expectedVisibleText),
        expectedSelector,
        expectedStateMode,
        selectorFound: expectedSelector ? selectorVisibleCount > 0 : true,
      };
      const expectedStateReady =
        !hasExpectedState || matchesExpectedState(expectation);
      const pendingStateBlocks =
        pendingTexts.length > 0 && !(allowStateFailure && expectedStateReady);
      const documentReady = document.readyState === 'complete';
      const rootReady = Boolean(root?.firstElementChild);
      const textReady = textLength > 0;
      const structureReady =
        !requireStructure ||
        (document.querySelectorAll('main').length === 1 &&
          document.querySelectorAll('h1').length > 0 &&
          [...document.querySelectorAll('main')].some(
            (main) => (main.textContent?.trim().length ?? 0) > 0,
          ));
      return {
        href: location.href,
        ready:
          documentReady &&
          rootReady &&
          textReady &&
          structureReady &&
          !pendingStateBlocks &&
          expectedStateReady,
        documentReady,
        documentReadyState: document.readyState,
        rootReady,
        textReady,
        expectedStateReady,
        expectation,
        expectedTextDiagnostics: expectedAnyText.map((text) => {
          const normalizedText = String(text ?? '').replace(/\s+/g, ' ').trim();
          return {
            expected: normalizedText,
            rootIncludes: normalizedRootText.includes(normalizedText),
            visibleIncludes: Boolean(findExpectedVisibleText([normalizedText], expectedVisibleText)),
          };
        }),
        pendingTexts,
        signature: [
          location.href,
          document.title,
          root?.childElementCount ?? 0,
          textLength,
          document.images.length,
          document.querySelectorAll('main').length,
          document.querySelectorAll('h1').length,
          selectorMatches.length,
          selectorVisibleCount,
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ].join('|'),
      };
    })()`);

    if (state?.href?.startsWith('chrome-error://')) {
      throw new Error(`navigation reached Chrome error page: ${state.href}`);
    }
    if (
      state?.ready &&
      collectLocationIssues(
        state.href,
        expectedUrl,
        route.expectedHashPrefix,
        route.allowExtraSearchParams,
        route.alternatePath,
      ).length === 0 &&
      state.signature === previousSignature
    )
      stableSamples += 1;
    else stableSamples = 0;
    previousSignature = state?.signature ?? '';
    if (stableSamples >= (route.liveSurface ? 1 : 5)) return;
    await delay(200);
  }

  throw new Error(`page did not settle within ${timeoutMs}ms: ${JSON.stringify(state)}`);
}

async function settleImages(browser) {
  await browser.evaluate(`new Promise((resolve) => {
    const isAwaitedImageTimedOut = ${isAwaitedImageTimedOut.toString()};
    const isImageRectInViewport = ${isImageRectInViewport.toString()};
    const shouldAwaitImageState = ${shouldAwaitImageState.toString()};
    const images = [...document.images];
    const pending = images.filter((image) => {
      const rect = image.getBoundingClientRect();
      return shouldAwaitImageState({
        complete: image.complete,
        loading: image.loading,
        inViewport: isImageRectInViewport(rect, window.innerWidth, window.innerHeight),
      });
    });
    if (!pending.length) {
      resolve();
      return;
    }
    let remaining = pending.length;
    let settled = false;
    let timer = 0;
    const cleanups = [];
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      for (const cleanup of cleanups) cleanup();
      resolve();
    };
    const done = () => {
      if (settled) return;
      remaining -= 1;
      if (remaining === 0) finish();
    };
    timer = window.setTimeout(() => {
      for (const image of pending) {
        if (isAwaitedImageTimedOut(image)) {
          image.dataset.linearLearnSmokeImageError = 'true';
        }
      }
      finish();
    }, ${imageTimeoutMs});
    for (const image of pending) {
      let imageSettled = false;
      const settleImage = () => {
        if (imageSettled) return;
        imageSettled = true;
        done();
      };
      const loaded = () => settleImage();
      const failed = () => {
        image.dataset.linearLearnSmokeImageError = 'true';
        settleImage();
      };
      image.addEventListener('load', loaded, { once: true });
      image.addEventListener('error', failed, { once: true });
      cleanups.push(() => {
        image.removeEventListener('load', loaded);
        image.removeEventListener('error', failed);
      });
      if (image.complete) {
        if (image.naturalWidth === 0) image.dataset.linearLearnSmokeImageError = 'true';
        settleImage();
      }
    }
  })`);
}

async function inspectPage(browser, route) {
  const expectedAnyText = route.expectedAnyText ?? [];
  const expectedSelector = route.expectedSelector ?? '';
  const expectedStateMode = route.expectedStateMode ?? 'any';
  const forbiddenSelector = route.forbiddenSelector ?? '';
  return browser.evaluate(String.raw`(() => {
    const elementVisibilityState = ${elementVisibilityState.toString()};
    const findExpectedVisibleText = ${findExpectedVisibleText.toString()};
    const isBrokenImageState = ${isBrokenImageState.toString()};
    const isVisibleSelectorState = ${isVisibleSelectorState.toString()};
    const isVisibleTextRect = ${isVisibleTextRect.toString()};
    const visibleBodyText = ${visibleBodyText.toString()};
    const expectedAnyText = ${JSON.stringify(expectedAnyText)};
    const expectedSelector = ${JSON.stringify(expectedSelector)};
    const expectedStateMode = ${JSON.stringify(expectedStateMode)};
    const forbiddenSelector = ${JSON.stringify(forbiddenSelector)};
    const shorten = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
    const visibilityCache = new WeakMap();
    const visible = (element) => {
      const cached = visibilityCache.get(element);
      if (cached !== undefined) return cached;
      const next = isVisibleSelectorState(elementVisibilityState(element));
      visibilityCache.set(element, next);
      return next;
    };
    const inspectSelector = (selector) => {
      const matches = selector ? [...document.querySelectorAll(selector)] : [];
      return {
        matchCount: matches.length,
        visibleCount: matches.filter(visible).length,
      };
    };
    const bodyText = document.body?.innerText ?? '';
    const expectedVisibleText = visibleBodyText(visible, isVisibleTextRect);
    const fatalPatterns = [
      /Something went wrong/i,
      /Unexpected Application Error/i,
      /Application error(?::|$)/im,
      /ChunkLoadError/i,
      /Failed to fetch dynamically imported module/i,
      /Minified React error/i,
      /Cannot (?:read|set) properties of (?:undefined|null)/i,
      /(?:ReferenceError|TypeError):/i,
      /Maximum update depth exceeded/i,
      /Rendered (?:more|fewer) hooks/i,
    ];
    const runtimeErrorText = fatalPatterns.flatMap((pattern) => {
      const match = bodyText.match(pattern);
      return match ? [shorten(match[0])] : [];
    });
    const stateFailurePatterns = [
      /Checkpoint could not be refreshed/i,
      /Checkpoint unavailable/i,
      /Lesson could not be loaded/i,
      /Lesson content unavailable/i,
      /Workspace unavailable/i,
      /Page unavailable/i,
      /Page not found/i,
      /This page does not exist/i,
      /Invalid link/i,
      /This link is unavailable/i,
      /Booking not found/i,
    ];
    const stateFailureText = stateFailurePatterns.flatMap((pattern) => {
      const match = bodyText.match(pattern);
      return match ? [shorten(match[0])] : [];
    });
    const viteOverlay = document.querySelector('vite-error-overlay');
    const viteOverlayText = viteOverlay?.shadowRoot?.textContent ?? viteOverlay?.textContent ?? '';
    if (viteOverlayText.trim()) runtimeErrorText.push(shorten(viteOverlayText));

    const brokenImages = [...document.images].flatMap((image) => {
      const source = image.currentSrc || image.getAttribute('src') || '';
      if (!source || !isBrokenImageState({
        complete: image.complete,
        naturalWidth: image.naturalWidth,
        explicitError: image.dataset.linearLearnSmokeImageError === 'true',
      })) return [];
      return [{
        alt: shorten(image.alt || image.getAttribute('aria-label') || '(unlabelled image)'),
        source: shorten(source),
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      }];
    });

    const documentWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth ?? 0,
    );
    const viewportWidth = document.documentElement.clientWidth;
    const expectedSelectorState = inspectSelector(expectedSelector);
    const forbiddenSelectorState = inspectSelector(forbiddenSelector);

    return {
      finalUrl: location.href,
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      title: document.title,
      runtimeErrorText: [...new Set(runtimeErrorText)],
      stateFailureText: [...new Set(stateFailureText)],
      expectation: {
        expectedAnyText,
        matchedText: findExpectedVisibleText(expectedAnyText, expectedVisibleText),
        expectedSelector,
        expectedStateMode,
        selectorFound: expectedSelector ? expectedSelectorState.visibleCount > 0 : true,
        selectorMatchCount: expectedSelectorState.matchCount,
        selectorVisibleCount: expectedSelectorState.visibleCount,
        forbiddenSelector,
        forbiddenSelectorFound: forbiddenSelectorState.matchCount > 0,
        forbiddenSelectorMatchCount: forbiddenSelectorState.matchCount,
        forbiddenSelectorVisibleCount: forbiddenSelectorState.visibleCount,
      },
      brokenImages,
      horizontalOverflow: documentWidth > viewportWidth + 1,
      documentWidth,
      viewportWidth,
      imageCount: document.images.length,
      mainCount: document.querySelectorAll('main').length,
      h1Count: document.querySelectorAll('h1').length,
      mainTextLength: [...document.querySelectorAll('main')]
        .reduce((length, element) => length + (element.innerText?.trim().length ?? 0), 0),
      h1Texts: [...document.querySelectorAll('h1')]
        .map((element) => element.innerText?.replace(/\s+/g, ' ').trim() ?? ''),
    };
  })()`);
}

await mkdir(outputDir, { recursive: true });
const results = [];
const failures = [];

async function inspectBatch(viewport, routeBatch) {
  await withBrowser(async (browser) => {
    await browser.send('Log.enable');
    if (authenticated) {
      const cookie = await browser.send('Network.setCookie', {
        name: 'linear_pad_session',
        value: sessionCookie,
        url: apiUrl.href,
        path: '/',
        sameSite: 'Lax',
      });
      if (!cookie.success) {
        throw new Error(`Unable to install the ${smokeRole} test session.`);
      }
    }
    await assertSmokeSession(browser);
    await browser.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await browser.navigate('about:blank', timeoutMs);
    const browserAudit = createAllRoutesBrowserAudit(browser, {
      auditedOrigins,
      timeoutMs: Math.min(timeoutMs, 10_000),
    });
    const navigationRecorder = createNavigationRecorder(browser);
    let routeBatchError;

    try {
      await browser.send('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: viewport.mobile,
      });

      for (const route of routeBatch) {
        const requestedUrl = new globalThis.URL(route.path, baseUrl).href;
        const expectedUrl = expectedRouteUrl(route, requestedUrl, baseUrl, viewport.name);
        const screenshotPath = join(
          outputDir,
          `${viewport.name}-${route.id}-${viewport.width}x${viewport.height}.png`,
        );
        browserAudit.reset();
        for (const expectedFailure of route.expectedHttpFailures ?? []) {
          browserAudit.expectHttpFailure({
            ...expectedFailure,
            origin: expectedFailure.origin ?? apiUrl.origin,
          });
        }
        navigationRecorder.reset();
        let inspection;
        let routeError;
        let screenshotCaptured = false;
        let observedRedirect = null;
        let redirectPendingReleased = 0;

        try {
          await browser.navigate(
            requestedUrl,
            Math.min(timeoutMs * (route.redirectLoadTimeoutMultiplier ?? 1), 60_000),
          );
          if (route.kind === 'sibling-redirect') {
            observedRedirect = await waitForSiblingRedirect(
              route,
              requestedUrl,
              navigationRecorder,
            );
            if (!observedRedirect) {
              throw new Error(
                `expected sibling redirect to ${route.expectedRedirectPath} was not observed`,
              );
            }
          } else {
            await waitForStablePage(browser, route, expectedUrl);
            await settleImages(browser);
            await browser.evaluate(`(() => {
                window.scrollTo(0, 0);
                for (const element of document.querySelectorAll('.lp-scroll, main')) {
                  element.scrollTop = 0;
                  element.scrollLeft = 0;
                }
              })()`);
            inspection = await inspectPage(browser, route);
            if (
              route.auditRedirectOnly &&
              collectLocationIssues(
                inspection.finalUrl,
                expectedUrl,
                route.expectedHashPrefix,
                route.allowExtraSearchParams,
                route.alternatePath,
              ).length === 0 &&
              matchesExpectedState(inspection.expectation)
            ) {
              redirectPendingReleased = browserAudit.releasePendingAfterRedirect();
            }
          }
        } catch (error) {
          routeError = error instanceof Error ? error.message : String(error);
        }

        if (route.kind === 'sibling-redirect' && !observedRedirect) {
          observedRedirect = await waitForSiblingRedirect(route, requestedUrl, navigationRecorder);
          if (observedRedirect) routeError = undefined;
        }

        if (route.kind !== 'sibling-redirect' || !observedRedirect) {
          try {
            const screenshot = await browser.send('Page.captureScreenshot', {
              format: 'png',
              captureBeyondViewport: false,
            });
            await writeFile(screenshotPath, screenshot.data, 'base64');
            screenshotCaptured = true;
          } catch (error) {
            const screenshotError = error instanceof Error ? error.message : String(error);
            routeError = [routeError, `screenshot failed: ${screenshotError}`]
              .filter(Boolean)
              .join('; ');
          }
        }

        await browserAudit.drain(`${viewport.name}/${route.id} settled`);
        try {
          await browser.navigate('about:blank', timeoutMs);
        } catch (error) {
          const resetError = error instanceof Error ? error.message : String(error);
          routeError = [routeError, `browser reset failed: ${resetError}`]
            .filter(Boolean)
            .join('; ');
        }
        await browserAudit.drain(`${viewport.name}/${route.id} before reset`);

        const { browserErrors, networkErrors, networkCancellations, expectedHttpOutcomes } =
          browserAudit.snapshot();
        const navigationUrls = navigationRecorder.snapshot();
        const actionableBrowserErrors = collectActionableBrowserErrors(
          browserErrors,
          route,
          expectedHttpOutcomes,
        );
        const expectedStateMatched = matchesExpectedState(inspection?.expectation);
        const externalRedirectContract = route.kind === 'sibling-redirect';
        const issues = [
          ...(routeError ? [`navigation: ${routeError}`] : []),
          ...collectLocationIssues(
            inspection?.finalUrl,
            expectedUrl,
            route.expectedHashPrefix,
            route.allowExtraSearchParams,
            route.alternatePath,
          ),
          ...collectExpectationIssues(inspection?.expectation),
          ...collectForbiddenSelectorIssues(inspection?.expectation),
          ...(!route.allowStateFailure || !expectedStateMatched
            ? (inspection?.runtimeErrorText ?? []).map((text) => `runtime text: ${text}`)
            : []),
          ...(!route.allowStateFailure || !expectedStateMatched
            ? (inspection?.stateFailureText ?? []).map((text) => `state failure: ${text}`)
            : []),
          ...collectStructureIssues(inspection, externalRedirectContract),
          ...(!externalRedirectContract
            ? (inspection?.brokenImages ?? []).map(
                (image) => `broken image: ${image.alt} (${image.source})`,
              )
            : []),
          ...(!externalRedirectContract && inspection?.horizontalOverflow
            ? [
                `horizontal overflow: ${inspection.documentWidth}px document in ${inspection.viewportWidth}px viewport`,
              ]
            : []),
          ...networkErrors.map((entry) => `${entry.kind}: ${entry.text}`),
          ...actionableBrowserErrors.map((entry) => `${entry.kind}: ${entry.text}`),
        ];

        const result = {
          viewport: viewport.name,
          route: route.id,
          requestedUrl,
          screenshot: screenshotCaptured ? screenshotPath : null,
          inspection: inspection ?? null,
          browserErrors,
          networkErrors,
          networkCancellations,
          expectedHttpOutcomes,
          ...(route.auditRedirectOnly ? { redirectPendingReleased } : {}),
          redirect: route.kind?.endsWith('redirect')
            ? {
                expectedPath: expectedRoutePath(route, viewport.name) ?? route.expectedRedirectPath,
                observedUrl: observedRedirect ?? inspection?.finalUrl ?? null,
                navigationUrls,
              }
            : null,
          status: issues.length ? 'failed' : 'passed',
          issues,
        };
        results.push(result);
        if (issues.length) {
          failures.push({ key: `${viewport.name}/${route.id}`, issues });
        }
        browserAudit.reset();
      }
    } catch (error) {
      routeBatchError = error;
    }

    let cleanupError;
    try {
      await browserAudit.drain('browser close');
      const trailing = browserAudit.snapshot();
      const trailingErrors = [
        ...trailing.networkErrors.map((entry) => `${entry.kind}: ${entry.text}`),
        ...collectActionableBrowserErrors(trailing.browserErrors).map(
          (entry) => `${entry.kind}: ${entry.text}`,
        ),
      ];
      if (trailingErrors.length) {
        cleanupError = new Error(
          `late browser failures before close: ${trailingErrors.join('; ')}`,
        );
      }
    } catch (error) {
      cleanupError = error;
    }
    browserAudit.close();
    navigationRecorder.close();

    if (routeBatchError && cleanupError) {
      throw new AggregateError(
        [routeBatchError, cleanupError],
        'Route batch and browser cleanup both failed.',
      );
    }
    if (routeBatchError) throw routeBatchError;
    if (cleanupError) throw cleanupError;
  });
}

const browserJobs = viewports.flatMap((viewport) =>
  routeBatches.map((routeBatch) => ({ viewport, routeBatch })),
);
let nextBrowserJob = 0;
await Promise.all(
  Array.from({ length: Math.min(browserConcurrency, browserJobs.length) }, async () => {
    while (nextBrowserJob < browserJobs.length) {
      const { viewport, routeBatch } = browserJobs[nextBrowserJob++];
      try {
        await inspectBatch(viewport, routeBatch);
      } catch (error) {
        failures.push({
          key: `browser setup ${viewport.name}/${routeBatch[0]?.id ?? 'unknown'}`,
          issues: [error instanceof Error ? error.message : String(error)],
        });
      }
    }
  }),
);

const reportPath = join(outputDir, 'report.json');
await writeFile(
  reportPath,
  `${JSON.stringify(
    {
      baseUrl: baseUrl.href,
      apiUrl: apiUrl.href,
      role: smokeRole,
      authenticated,
      runnerDisabled,
      featureFlags: { tech: techEnabled, mind_maps: mindMapsEnabled },
      viewports,
      routes,
      browserBatchSize,
      passed: results.filter((result) => result.status === 'passed').length,
      failed: results.filter((result) => result.status === 'failed').length,
      results,
    },
    null,
    2,
  )}\n`,
);

if (failures.length) {
  globalThis.console.error(
    `All-route smoke found ${failures.length} failing route/viewport check${
      failures.length === 1 ? '' : 's'
    }:`,
  );
  for (const failure of failures) {
    const shown = failure.issues.slice(0, 3);
    const remainder = failure.issues.length - shown.length;
    globalThis.console.error(
      `  - ${failure.key}: ${shown.join('; ')}${remainder > 0 ? `; +${remainder} more` : ''}`,
    );
  }
  globalThis.console.error(`Report: ${reportPath}`);
  globalThis.process.exitCode = 1;
} else {
  globalThis.console.log(
    `All-route smoke passed for ${routes.length} routes at ${viewports.length} viewports (${results.length} checks).`,
  );
  globalThis.console.log(`Screenshots and report: ${outputDir}`);
}
