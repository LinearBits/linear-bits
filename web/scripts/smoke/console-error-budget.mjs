/**
 * Console-error budget: open ~20 key public pages in headless Chrome and fail
 * on any console.error, uncaught exception, or browser-logged error (a failed
 * resource load counts — the audit's "4 unexplained 404s on room pages" and the
 * header avatar crash were both console errors no test caught).
 *
 * Not part of CI or `make check`; run it against a preview or a deployment:
 *
 *   LINEAR_LEARN_URL=http://127.0.0.1:4173 npm --prefix web run smoke:console-errors
 *
 * Read-only: it only navigates. Needs Chrome (CHROME_PATH / GOOGLE_CHROME_BIN or
 * a standard install). LINEAR_LEARN_SMOKE_PATHS (comma-separated) overrides the
 * page list.
 */
import { withBrowser } from '../lib/browser-smoke.mjs';

const KEY_PAGES = [
  '/',
  '/pricing',
  '/about',
  '/help',
  '/terms',
  '/privacy',
  '/pages/refunds',
  '/pages/cookies',
  '/pages/subprocessors',
  '/learn/problems',
  '/learn/problems/two-sum-sorted',
  '/learn/problems/insertion-sort',
  '/learn/memory-rooms',
  '/learn/memory-language',
  '/learn/mind-maps',
  '/learn/mind-maps/arrays',
  '/learn/map',
  '/learn/dojo',
  '/learn/scenes',
  '/learn/certifications',
  '/start',
  '/why-you-forget',
];

const SETTLE_MS = Number(process.env.LINEAR_LEARN_SMOKE_SETTLE_MS || 3_000);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function baseUrl() {
  const raw = process.env.LINEAR_LEARN_URL?.trim();
  if (!raw) throw new Error('Set LINEAR_LEARN_URL to the site to check (a preview or deployment).');
  return new URL(raw).origin;
}

function pages() {
  const override = process.env.LINEAR_LEARN_SMOKE_PATHS?.trim();
  return override
    ? override
        .split(',')
        .map((path) => path.trim())
        .filter(Boolean)
    : KEY_PAGES;
}

function describeArgs(args = []) {
  return args
    .map((arg) => arg.value ?? arg.description ?? arg.unserializableValue ?? arg.type)
    .join(' ')
    .slice(0, 300);
}

const origin = baseUrl();
const failures = [];

await withBrowser(async (session) => {
  let current = '';
  const record = (kind, text) => failures.push({ page: current, kind, text });
  const listen = (method, handler) => {
    const listeners = session.listeners.get(method) ?? new Set();
    listeners.add(handler);
    session.listeners.set(method, listeners);
  };
  listen('Runtime.consoleAPICalled', (event) => {
    if (event.type === 'error' || event.type === 'assert') {
      record(`console.${event.type}`, describeArgs(event.args));
    }
  });
  listen('Runtime.exceptionThrown', (event) => {
    const details = event.exceptionDetails ?? {};
    record('exception', details.exception?.description ?? details.text ?? 'uncaught exception');
  });
  listen('Log.entryAdded', (event) => {
    const entry = event.entry ?? {};
    if (entry.level === 'error')
      record(`log.${entry.source}`, `${entry.text} ${entry.url ?? ''}`.trim());
  });
  await session.send('Page.enable');
  await session.send('Runtime.enable');
  await session.send('Log.enable');

  for (const path of pages()) {
    current = path;
    const before = failures.length;
    const loaded = session.waitFor('Page.loadEventFired', 45_000);
    await session.send('Page.navigate', { url: `${origin}${path}` });
    await loaded;
    await delay(SETTLE_MS);
    const found = failures.length - before;
    console.log(`${found ? '✗' : '✓'} ${path}${found ? ` — ${found} error(s)` : ''}`);
  }
});

if (failures.length) {
  console.error(`\nConsole-error budget exceeded: ${failures.length} error(s).`);
  for (const failure of failures) {
    console.error(`  ${failure.page} [${failure.kind}] ${failure.text}`);
  }
  process.exit(1);
}
console.log(`\nConsole-error budget held on ${pages().length} pages at ${origin}.`);
