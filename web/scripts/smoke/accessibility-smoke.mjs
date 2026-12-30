#!/usr/bin/env node
/**
 * Accessibility smoke gate powered by IBM `accessibility-checker` (Apache-2.0)
 * driving Chromium via Playwright.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import * as aChecker from 'accessibility-checker';
import { resolveChromiumExecutable } from '../lib/browser-smoke.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';

const baseUrl = new URL(process.env.LINEAR_LEARN_URL || 'http://127.0.0.1:4173/');
assertDirectDevelopmentQaOrigin(baseUrl, 'LINEAR_LEARN_URL');

const ROUTES = (process.env.A11Y_SMOKE_ROUTES || '/,/learn,/jobs,/experiments')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const failOnViolation = process.env.A11Y_STRICT === '1';

async function run() {
  let violationCount = 0;
  const reports = [];
  const reportDir = await mkdtemp(join(tmpdir(), 'linear-a11y-'));
  const config = await aChecker.getConfig();
  config.outputFolder = reportDir;
  config.policies = ['WCAG_2_1'];

  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    for (const route of ROUTES) {
      const targetUrl = new URL(route, baseUrl).href;
      const page = await context.newPage();
      try {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(400);
        const label = `linearbits-${route.replace(/[^a-z0-9]+/gi, '_') || 'home'}`;
        const result = await aChecker.getCompliance(page, label);
        const summary = result?.report?.summary ?? {};
        const violations = Number(summary?.counts?.violation ?? 0);
        const details = (result?.report?.results ?? [])
          .filter((item) => item?.level === 'violation')
          .slice(0, 10)
          .map((item) => ({
            ruleId: item.ruleId,
            message: item.message,
            snippet: item.snippet,
          }));
        violationCount += violations;
        reports.push({ route, label, counts: summary?.counts ?? {}, violations: details });
      } finally {
        await page.close().catch(() => {});
      }
    }
    await context.close().catch(() => {});
  } finally {
    await aChecker.close();
    await browser.close().catch(() => {});
    await rm(reportDir, { recursive: true, force: true }).catch(() => {});
  }

  console.log(JSON.stringify({ routes: reports, totalViolations: violationCount }, null, 2));
  if (failOnViolation && violationCount > 0) {
    process.exitCode = 1;
  }
}

await run();
