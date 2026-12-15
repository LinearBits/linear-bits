#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { withBrowser } from '../lib/browser-smoke.mjs';
import {
  HUMAN_GATE_AGENT,
  isProductionLinearPadOrigin,
  isSignedInSession,
  localReadingContains,
  serverReadsContain,
} from './cleanSessionReleaseGate.lib.mjs';

const appRaw = process.env.RELEASE_SMOKE_BASE_URL?.trim();
const apiRaw = process.env.RELEASE_SMOKE_API_URL?.trim();
const lessonPath = process.env.RELEASE_SMOKE_LESSON_PATH?.trim();
const lessonId = process.env.RELEASE_SMOKE_LESSON_ID?.trim();
const required = [
  !appRaw && 'RELEASE_SMOKE_BASE_URL',
  !apiRaw && 'RELEASE_SMOKE_API_URL',
  !lessonPath && 'RELEASE_SMOKE_LESSON_PATH',
  !lessonId && 'RELEASE_SMOKE_LESSON_ID',
].filter(Boolean);

if (required.length) {
  console.error(`BLOCKED clean-session release gate: missing ${required.join(', ')}`);
  process.exit(2);
}

const appUrl = new URL(appRaw);
const apiUrl = new URL(apiRaw);
const lessonUrl = new URL(lessonPath, appUrl);
if (lessonUrl.origin !== appUrl.origin) {
  console.error('BLOCKED clean-session release gate: lesson path must stay on the app origin.');
  process.exit(2);
}
if (
  isProductionLinearPadOrigin(appUrl) &&
  process.env.RELEASE_SMOKE_ALLOW_PRODUCTION?.trim() !== 'true'
) {
  console.error(
    'BLOCKED clean-session release gate: production requires RELEASE_SMOKE_ALLOW_PRODUCTION=true and a dedicated test account.',
  );
  process.exit(2);
}
if (!stdin.isTTY) {
  console.error('BLOCKED clean-session release gate: an interactive terminal is required.');
  process.exit(2);
}

const prompt = createInterface({ input: stdin, output: stdout });
const apiEndpoint = (path) =>
  new URL(path.replace(/^\//, ''), `${apiUrl.href.replace(/\/+$/, '')}/`);

async function browserJson(browser, url) {
  return browser.evaluate(`(async () => {
    const response = await fetch(${JSON.stringify(url.href)}, {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    let body = null;
    try { body = await response.json(); } catch {}
    return { status: response.status, body };
  })()`);
}

async function waitForSignedIn(browser, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  do {
    const session = await browserJson(browser, apiEndpoint('/api/auth/me'));
    if (isSignedInSession(session.body)) return session.body;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  } while (Date.now() < deadline);
  throw new Error('the browser did not resolve to a signed-in account within two minutes');
}

try {
  await withBrowser(
    async (browser) => {
      const currentAgent = await browser.evaluate('navigator.userAgent');
      await browser.send('Network.setUserAgentOverride', {
        userAgent: `${currentAgent} ${HUMAN_GATE_AGENT}`,
      });
      await browser.navigate(lessonUrl.href);

      const initialSession = await browserJson(browser, apiEndpoint('/api/auth/me'));
      if (isSignedInSession(initialSession.body)) {
        throw new Error(
          'fresh browser unexpectedly started signed in; clean-session proof is invalid',
        );
      }
      console.log('ok   clean browser started as guest');

      await prompt.question(
        `In Chrome, open lesson ${lessonId}, mark it Read while still a guest, then press Enter here. `,
      );
      const guestEvidence = await browser.evaluate(`({
        stored: localStorage.getItem("linear-pad:readings"),
        pressed: Array.from(document.querySelectorAll('button[aria-pressed="true"]'))
          .some((button) => /read|complete/i.test(button.textContent || "")),
      })`);
      if (!guestEvidence?.pressed || !localReadingContains(guestEvidence.stored, lessonId)) {
        throw new Error(`guest completion evidence for ${lessonId} was not present`);
      }
      console.log('ok   guest lesson completion is present locally');

      await prompt.question(
        'Use the existing release-test account to sign in (do not create an account), then press Enter here. ',
      );
      const profile = await waitForSignedIn(browser);
      console.log(`ok   guest session became account ${profile.id}`);

      const migrated = await browserJson(browser, apiEndpoint('/api/reads'));
      if (migrated.status !== 200 || !serverReadsContain(migrated.body, lessonId)) {
        throw new Error(`server did not persist migrated lesson read ${lessonId}`);
      }
      console.log('ok   guest lesson completion migrated to the account');

      await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
      await browser.navigate(lessonUrl.href);
      const durable = await browserJson(browser, apiEndpoint('/api/reads'));
      if (durable.status !== 200 || !serverReadsContain(durable.body, lessonId)) {
        throw new Error(`lesson read ${lessonId} disappeared after a cold reload`);
      }
      console.log('ok   account lesson completion survived a cold reload');
    },
    { headless: false },
  );
  console.log(
    '\nPASS clean-session release gate (human traffic; no signup, delete, checkout, or payment)',
  );
} catch (error) {
  console.error(
    `\nFAIL clean-session release gate: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
} finally {
  prompt.close();
}
