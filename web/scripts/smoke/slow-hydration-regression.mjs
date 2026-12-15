#!/usr/bin/env node
import { withBrowser } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import {
  expectedRoute,
  hydrationFailures,
  hydrationTimingFailures,
} from './slowHydrationRegression.lib.mjs';

const rawBase = process.env.HYDRATION_BASE_URL?.trim();
if (!rawBase) {
  console.error('BLOCKED slow-hydration gate: missing HYDRATION_BASE_URL');
  process.exit(2);
}
const baseUrl = new URL(rawBase);
assertDirectDevelopmentQaOrigin(baseUrl, 'HYDRATION_BASE_URL');
const routes = (
  process.env.HYDRATION_ROUTES?.trim() || '/,/learn,/learn/studio?item=two-sum-sorted&focus=problem'
)
  .split(',')
  .map((path) => path.trim())
  .filter(Boolean);
const timeoutMs = Number(process.env.HYDRATION_TIMEOUT_MS) || 60_000;
const maxCls = Number(process.env.HYDRATION_MAX_CLS) || 0.1;
const maxElapsedMs = Number(process.env.HYDRATION_MAX_ELAPSED_MS) || 15_000;
const results = [];

for (const path of routes) {
  const target = new URL(path, baseUrl);
  target.searchParams.set('lp_probe', 'slow-hydration');
  const expected = expectedRoute(target.pathname);
  if (!expected) {
    console.error(
      `BLOCKED slow-hydration gate: no route assertion is defined for ${target.pathname}`,
    );
    process.exit(2);
  }

  const started = Date.now();
  try {
    const state = await withBrowser(async (browser) => {
      await browser.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          const gate = { errors: [], cls: 0 };
          window.__lpSlowHydrationGate = gate;
          addEventListener("error", (event) => gate.errors.push(String(event.error?.message || event.message || "error")));
          addEventListener("unhandledrejection", (event) => gate.errors.push(String(event.reason?.message || event.reason || "unhandled rejection")));
          try {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) gate.cls += entry.value;
              }
            }).observe({ type: "layout-shift", buffered: true });
          } catch {}
        })();`,
      });
      await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
      await browser.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: 200 * 1024,
        uploadThroughput: 80 * 1024,
        connectionType: 'cellular3g',
      });
      await browser.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await browser.send('Network.setBlockedURLs', {
        urls: [
          '*://www.googletagmanager.com/*',
          '*://www.google-analytics.com/*',
          '*://fonts.googleapis.com/*',
          '*://fonts.gstatic.com/*',
        ],
      });
      await browser.navigate(target.href, timeoutMs);

      const deadline = Date.now() + timeoutMs;
      let snapshot;
      do {
        snapshot = await browser.evaluate(`({
          root: Boolean(document.querySelector("#root")),
          main: Boolean(document.querySelector("main#main-content[data-route]")),
          route: document.querySelector("main#main-content")?.getAttribute("data-route") || "",
          bootError: Boolean(document.querySelector('[aria-label="LinearBits could not start"]')),
          h1Count: Array.from(document.querySelectorAll("h1")).filter(
            (heading) => heading.getClientRects().length > 0 && getComputedStyle(heading).display !== "none",
          ).length,
          bodyLength: document.body?.textContent?.trim().length || 0,
          overflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
          cls: window.__lpSlowHydrationGate?.cls || 0,
          errors: window.__lpSlowHydrationGate?.errors || [],
        })`);
        if (snapshot?.main && snapshot.route === expected && snapshot.h1Count > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      } while (Date.now() < deadline);
      return snapshot;
    });
    const failures = hydrationFailures(state, { route: expected, maxCls });
    const elapsedMs = Date.now() - started;
    failures.push(...hydrationTimingFailures(elapsedMs, { maxElapsedMs }));
    if (failures.length) throw new Error(failures.join('; '));
    results.push({ path: target.pathname, elapsedMs, cls: state.cls });
    console.log(`ok   ${target.pathname} hydrated in ${elapsedMs}ms; CLS ${state.cls.toFixed(3)}`);
  } catch (error) {
    console.error(
      `FAIL slow-hydration gate ${target.pathname}: ${error instanceof Error ? error.message : error}`,
    );
    process.exit(1);
  }
}

console.log(`PASS slow-hydration gate (${results.length} cold 3G/4x CPU routes)`);
