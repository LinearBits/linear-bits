#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { withBrowser } from '../lib/browser-smoke.mjs';
import {
  corsAllowsOrigin,
  parseBrowserSentryDsn,
  sentryTestEnvelope,
} from './sentryBrowserIngest.lib.mjs';

const dsnRaw = process.env.SENTRY_BROWSER_DSN?.trim() || process.env.VITE_SENTRY_DSN?.trim();
const release = process.env.SENTRY_RELEASE?.trim() || process.env.VITE_BUILD_ID?.trim();
const appRaw = process.env.SENTRY_APP_ORIGIN?.trim();
const missing = [
  !dsnRaw && 'SENTRY_BROWSER_DSN (or VITE_SENTRY_DSN)',
  !release && 'SENTRY_RELEASE (or VITE_BUILD_ID)',
  !appRaw && 'SENTRY_APP_ORIGIN',
].filter(Boolean);

if (missing.length) {
  console.error(`BLOCKED browser Sentry release gate: missing ${missing.join(', ')}`);
  process.exit(2);
}

let config;
let appOrigin;
try {
  config = parseBrowserSentryDsn(dsnRaw);
  appOrigin = new URL(appRaw).origin;
  if (new URL(appRaw).protocol !== 'https:') throw new Error('app origin must use HTTPS');
} catch (error) {
  console.error(`BLOCKED browser Sentry release gate: ${error.message}`);
  process.exit(2);
}

const preflight = await fetch(config.envelopeUrl, {
  method: 'OPTIONS',
  headers: {
    Origin: appOrigin,
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'content-type',
  },
  redirect: 'manual',
});
if (!preflight.ok || !corsAllowsOrigin(preflight.headers, appOrigin)) {
  console.error(
    `FAIL browser Sentry release gate: OPTIONS ${preflight.status}; allow-origin=${preflight.headers.get('access-control-allow-origin') ?? 'missing'}`,
  );
  process.exit(1);
}
console.log(`ok   Sentry OPTIONS accepts POST from ${appOrigin}`);

const eventId = randomUUID().replaceAll('-', '');
const sentAt = new Date().toISOString();
const envelope = sentryTestEnvelope(config, { eventId, release, appOrigin, sentAt });

try {
  await withBrowser(async (browser) => {
    await browser.navigate(`${appOrigin}/`);
    const result = await browser.evaluate(`(async () => {
      try {
        const response = await fetch(${JSON.stringify(config.envelopeUrl.href)}, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: ${JSON.stringify(envelope)},
        });
        return {
          ok: response.ok,
          status: response.status,
          allowOrigin: response.headers.get("access-control-allow-origin"),
        };
      } catch (error) {
        return { ok: false, status: 0, error: String(error) };
      }
    })()`);
    if (!result?.ok) {
      throw new Error(
        `browser POST failed (${result?.status || 'network/CORS'}): ${result?.error ?? 'ingest rejected'}`,
      );
    }
    console.log(`ok   browser Sentry envelope accepted with HTTP ${result.status}`);
  });
  console.log(`PASS browser Sentry release gate; synthetic event ${eventId}, release ${release}`);
} catch (error) {
  console.error(
    `FAIL browser Sentry release gate: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
}
