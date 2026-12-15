#!/usr/bin/env node
import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import { parseSmokeCredential } from './smokeCredential.lib.mjs';
import {
  expectedRoute,
  learnPerformanceRoutes,
  routePerformanceContentReadyMs,
  routePerformanceFailures,
  routePerformanceSurfaceContract,
  routePerformanceSurfaceFailures,
} from './slowHydrationRegression.lib.mjs';

const rawBase = process.env.LEARN_PERFORMANCE_BASE_URL?.trim();
if (!rawBase) {
  console.error('BLOCKED Learn performance gate: missing LEARN_PERFORMANCE_BASE_URL');
  process.exit(2);
}

const baseUrl = new URL(rawBase);
assertDirectDevelopmentQaOrigin(baseUrl, 'LEARN_PERFORMANCE_BASE_URL');
const credential = parseSmokeCredential(
  process.env.LEARN_PERFORMANCE_SMOKE_CREDENTIAL,
  'LEARN_PERFORMANCE_SMOKE_CREDENTIAL',
);
const routes = learnPerformanceRoutes(Boolean(credential));

async function installCredential(browser) {
  if (!credential) return;
  await browser.send('Network.setCookie', {
    name: credential.name,
    value: credential.value,
    url: baseUrl.origin,
    secure: baseUrl.protocol === 'https:',
    httpOnly: true,
    sameSite: 'Lax',
  });
}

async function waitForState(
  browser,
  expression,
  timeoutMs = 15_000,
  isReady = (state) => state?.ready,
) {
  const deadline = Date.now() + timeoutMs;
  let state;
  do {
    state = await browser.evaluate(expression);
    if (isReady(state)) return state;
    await new Promise((resolve) => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  return state;
}

for (const path of routes) {
  const target = new URL(path, baseUrl);
  const opensWelcomeRoom = target.pathname === '/start';
  const expectedPath = opensWelcomeRoom ? '/learn/studio' : target.pathname;
  const expected = expectedRoute(expectedPath);
  const surfaceContract = routePerformanceSurfaceContract(expectedPath);
  const contentReadyOptions = {
    expectedRouteName: expected,
    expectedContentSurface: opensWelcomeRoom ? 'Studio' : undefined,
    surfaceContract,
  };
  const state = await withBrowser(async (browser) => {
    await installCredential(browser);
    await browser.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const surfaceContract = ${JSON.stringify(surfaceContract)};
        window.__lpRoutePerformance = { cls: 0, errors: [], surfaceReadyMs: undefined };
        addEventListener('error', (event) => window.__lpRoutePerformance.errors.push(String(event.error?.message || event.message || 'error')));
        addEventListener('unhandledrejection', (event) => window.__lpRoutePerformance.errors.push(String(event.reason?.message || event.reason || 'unhandled rejection')));
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__lpRoutePerformance.cls += entry.value;
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {}
        const captureSurfaceReady = () => {
          if (!surfaceContract || Number.isFinite(window.__lpRoutePerformance.surfaceReadyMs)) return;
          const meaningfulContent = document.querySelector(surfaceContract.meaningfulSelector);
          if (location.pathname !== surfaceContract.expectedPathname) return;
          if (!document.querySelector(surfaceContract.expectedSelector)) return;
          if ((meaningfulContent?.innerText?.trim().length ?? 0) < surfaceContract.minimumMeaningfulText) return;
          if (!document.querySelector(surfaceContract.readySelector)) return;
          if (document.querySelector(surfaceContract.pendingSelector)) return;
          if (document.querySelector(surfaceContract.errorSelector)) return;
          if (Array.from(meaningfulContent?.querySelectorAll('[role="alert"]') ?? []).some((element) => element.innerText.trim())) return;
          if (document.querySelector('.product-auth-gate')) return;
          if (surfaceContract.forbiddenText.length > 0) {
            const bodyText = document.body?.innerText ?? '';
            if (surfaceContract.forbiddenText.some((text) => bodyText.includes(text))) return;
          }
          window.__lpRoutePerformance.surfaceReadyMs = performance.now();
          surfaceObserver.disconnect();
        };
        const surfaceObserver = surfaceContract ? new MutationObserver(captureSurfaceReady) : null;
        surfaceObserver?.observe(document, { attributes: true, childList: true, characterData: true, subtree: true });
        captureSurfaceReady();
      })();`,
    });
    await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
    await browser.navigate(target.href, 20_000);
    const observed = await waitForState(
      browser,
      `(() => {
        const contract = ${JSON.stringify(surfaceContract)};
        const shell = performance.getEntriesByName('learn-route-shell-ready').at(-1);
        const content = performance.getEntriesByName('learn-route-first-useful-content').at(-1);
        const main = document.querySelector('main#main-content');
        const route = main?.getAttribute('data-route') || '';
        const bodyText = document.body?.innerText ?? '';
        const meaningfulContent = contract
          ? document.querySelector(contract.meaningfulSelector)
          : null;
        return {
          route,
          pathname: location.pathname,
          itemId: new URLSearchParams(location.search).get('item'),
          shellReadyMs: shell?.startTime,
          instrumentedContentReadyMs: content?.startTime,
          contentSurface: content?.detail?.surface,
          sampledAtMs: performance.now(),
          surfaceReadyMs: window.__lpRoutePerformance?.surfaceReadyMs,
          surfaceFound: !contract || Boolean(document.querySelector(contract.expectedSelector)),
          meaningfulContentLength: contract
            ? (meaningfulContent?.innerText?.trim().length ?? 0)
            : undefined,
          workbenchReady: !contract || Boolean(document.querySelector(contract.readySelector)),
          workbenchPending: Boolean(
            contract && document.querySelector(contract.pendingSelector),
          ),
          workbenchFailed: Boolean(contract && document.querySelector(contract.errorSelector)),
          workbenchErrors: contract
            ? Array.from(meaningfulContent?.querySelectorAll('[role="alert"]') ?? [], (element) =>
                element.innerText.trim(),
              ).filter(Boolean)
            : [],
          gateFound: Boolean(document.querySelector('.product-auth-gate')),
          forbiddenTextFound: contract
            ? contract.forbiddenText.filter((text) => bodyText.includes(text))
            : [],
          cls: window.__lpRoutePerformance?.cls || 0,
          errors: window.__lpRoutePerformance?.errors || [],
        };
      })()`,
      15_000,
      (candidate) =>
        candidate.pathname === expectedPath &&
        (!opensWelcomeRoom || candidate.itemId === 'prep-arrays-two-sum') &&
        Number.isFinite(routePerformanceContentReadyMs(candidate, contentReadyOptions)),
    );
    return {
      ...observed,
      contentReadyMs: routePerformanceContentReadyMs(observed, contentReadyOptions),
    };
  });
  const failures = routePerformanceFailures(state);
  failures.push(...routePerformanceSurfaceFailures(state, surfaceContract));
  if (state?.pathname !== expectedPath)
    failures.push(`pathname is ${state?.pathname || 'missing'}, want ${expectedPath}`);
  if (opensWelcomeRoom && state?.itemId !== 'prep-arrays-two-sum')
    failures.push('welcome room did not open the Two Sum problem');
  if (state?.route !== expected)
    failures.push(`route is ${state?.route || 'missing'}, want ${expected}`);
  for (const error of state?.errors ?? []) failures.push(`browser error: ${error}`);
  if (failures.length) {
    console.error(`FAIL Learn performance gate ${target.pathname}: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log(
    `ok   ${target.pathname}: shell ${Math.round(state.shellReadyMs)}ms; content ${Math.round(state.contentReadyMs)}ms; CLS ${state.cls.toFixed(3)}`,
  );
}

const warm = await withBrowser(async (browser) => {
  await installCredential(browser);
  await browser.navigate(new URL('/learn', baseUrl).href, 20_000);
  await waitForState(
    browser,
    `(() => {
      const route = document.querySelector('main#main-content')?.getAttribute('data-route');
      const content = performance.getEntriesByName('learn-route-first-useful-content').at(-1);
      return { ready: route === 'learn' && Boolean(content) };
    })()`,
  );
  const started = await browser.evaluate(`(() => {
    const started = performance.now();
    window.__lpWarmNavigationStarted = started;
    history.pushState(null, '', '/learn/studio?page=gallery');
    dispatchEvent(new PopStateEvent('popstate'));
    return started;
  })()`);
  const state = await waitForState(
    browser,
    `(() => {
      const content = performance.getEntriesByName('learn-route-first-useful-content').at(-1);
      const route = document.querySelector('main#main-content')?.getAttribute('data-route') || '';
      return {
        ready: route === 'workspace' && (content?.startTime || 0) >= ${started},
        route,
        warmReadyMs: content ? content.startTime - ${started} : undefined,
      };
    })()`,
  );
  return state;
});

const warmFailures = routePerformanceFailures({
  shellReadyMs: 0,
  contentReadyMs: 0,
  warmReadyMs: warm.warmReadyMs,
  cls: 0,
});
if (warm?.route !== 'workspace') warmFailures.push(`warm route is ${warm?.route || 'missing'}`);
if (!Number.isFinite(warm?.warmReadyMs)) warmFailures.push('warm navigation mark is missing');
if (warmFailures.length) {
  console.error(`FAIL Learn performance gate warm navigation: ${warmFailures.join('; ')}`);
  process.exit(1);
}

console.log(`ok   warm Library → Studio: ${Math.round(warm.warmReadyMs)}ms`);
console.log('PASS Learn route performance gate');
