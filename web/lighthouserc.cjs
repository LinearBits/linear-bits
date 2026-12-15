const cpuSlowdownMultiplier = Number(process.env.LIGHTHOUSE_CPU_SLOWDOWN_MULTIPLIER ?? '4');
const appPort = Number(process.env.LIGHTHOUSE_APP_PORT ?? '4173');

if (![1, 4].includes(cpuSlowdownMultiplier)) {
  throw new Error('LIGHTHOUSE_CPU_SLOWDOWN_MULTIPLIER must be 1 or 4');
}
if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) {
  throw new Error('LIGHTHOUSE_APP_PORT must be an integer from 1 to 65535');
}

const appOrigin = `http://127.0.0.1:${appPort}`;

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/smoke/lighthousePreview.mjs',
      startServerReadyPattern: 'Lighthouse preview ready',
      url: [
        `${appOrigin}/`,
        `${appOrigin}/learn`,
        `${appOrigin}/learn/problems`,
        `${appOrigin}/learn/memory-language/search-and-order`,
      ],
      numberOfRuns: 3,
      settings: {
        formFactor: 'mobile',
        // Measure a real browser under an explicit mobile Fast 4G profile.
        // Lantern's simulator was attributing 3–4 seconds to static text that
        // Chrome painted in under 100 ms while reporting zero blocking time.
        throttlingMethod: 'devtools',
        throttling: {
          rttMs: 150,
          throughputKbps: 1_638.4,
          requestLatencyMs: 150,
          downloadThroughputKbps: 1_638.4,
          uploadThroughputKbps: 750,
          // DevTools throttling multiplies the host CPU directly. CI supplies a
          // calibrated value so a slower hosted VM is not throttled twice.
          cpuSlowdownMultiplier,
        },
        chromeFlags: '--headless --no-sandbox',
        blockedUrlPatterns: [
          '*://www.googletagmanager.com/*',
          '*://www.google-analytics.com/*',
          '*://fonts.googleapis.com/*',
          '*://fonts.gstatic.com/*',
        ],
      },
    },
    assert: {
      // Applies to every collected URL. `lhci autorun` only runs the assert
      // step when `assertions` is present, so this block must stay non-empty —
      // an `assertMatrix`-only config silently collects and asserts nothing.
      assertions: {
        'categories:performance': ['error', { minScore: 0.89, aggregationMethod: 'median' }],
        'categories:accessibility': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'categories:best-practices': ['error', { minScore: 0.95, aggregationMethod: 'median' }],
        'largest-contentful-paint': [
          'error',
          { maxNumericValue: 2500, aggregationMethod: 'median' },
        ],
        // Navigation Lighthouse runs do not generate an interaction. TBT is the
        // lab responsiveness gate; production RUM must enforce the 200 ms INP SLO.
        'total-blocking-time': ['error', { maxNumericValue: 200, aggregationMethod: 'median' }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median' }],
        // Off on purpose, and not replaced by an assertMatrix: `/learn` is the
        // learner dashboard, which src/lib/seo/routes.ts deliberately lists as
        // disallowed ("per-account state"), so Lighthouse scores it
        // `is-crawlable: 0` and a shared SEO gate would demand the opposite of
        // the robots policy the product ships. Per-URL scoping is not worth it
        // here because `assertMatrix` and `assertions` are mutually exclusive
        // in lhci autorun — a config carrying only `assertMatrix` skips the
        // assert step altogether and the whole gate silently passes.
        //
        // Indexability keeps a stricter gate elsewhere: `npm run
        // check-seo-assets` regenerates robots.txt / sitemap.xml / llms.txt
        // from the single-source route table and fails on any drift, which
        // checks the actual policy rather than one page's score.
        'categories:seo': 'off',
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: './.lighthouseci',
    },
  },
};
