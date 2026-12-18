#!/usr/bin/env node
/**
 * HTTP smoke checks for the one-origin Learn dev server (`make dev`, :4321).
 * Games and the company site are Learn routes (/games, /company), the résumé
 * parser a Linear Jobs screen (/jobs/resume-parser), and the other imported
 * apps ERP modules at /erp/<id>; nothing runs on its own port any more.
 * The résumé NLP API (`make resume-parser-dev`, :8091) is probed when it is up.
 */

const LEARN_ORIGIN = 'http://localhost:4321';
const RESUME_API_URL = 'http://localhost:8091';
const ROOT_MARKER = '<div id="root"';

const ROUTES = [
  { name: 'web', path: '/' },
  { name: 'games', path: '/games' },
  { name: 'company', path: '/company' },
  { name: 'jobs resume-parser', path: '/jobs/resume-parser' },
  { name: 'learn/dojo hub shell', path: '/learn/dojo' },
  { name: 'legacy /dojo redirect shell', path: '/dojo' },
];

function assertSmoke(condition, message) {
  if (!condition) throw new Error(message);
}

async function requestJson(url, init = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
    if (!body || typeof body !== 'object') throw new Error(`${url} returned invalid JSON`);
    return { body, status: response.status };
  } finally {
    clearTimeout(timeout);
  }
}

async function probeRoute({ name, path }) {
  const url = `${LEARN_ORIGIN}${path}`;
  const res = await fetch(url, { redirect: 'follow' });
  const body = await res.text();
  if (!res.ok) throw new Error(`${name} (${url}) returned HTTP ${res.status}`);
  if (!body.includes(ROOT_MARKER)) throw new Error(`${name} (${url}) missing Vite root shell`);
  return { name, where: path, status: res.status };
}

async function probeResumeApi() {
  const health = await requestJson(`${RESUME_API_URL}/healthz`);
  assertSmoke(health.body.status === 'ok', 'resume parser health is not ok');
  assertSmoke(health.body.parsers >= 2, 'resume parser health is missing parser engines');
  assertSmoke(health.body.extractors >= 1, 'resume parser health is missing extractors');

  const parsed = await requestJson(`${RESUME_API_URL}/api/parse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: LEARN_ORIGIN },
    body: JSON.stringify({
      text: 'Taylor Reed\nData Engineer\ntaylor.reed@example.com | Chicago, IL',
      parserIds: ['unified-v1'],
    }),
  });
  assertSmoke(
    parsed.body.results?.[0]?.resume?.email === 'taylor.reed@example.com',
    'unified parser smoke parse did not extract the expected email',
  );
  return { name: 'resume NLP API', where: ':8091', status: health.status };
}

async function main() {
  const failures = [];
  const results = [];

  for (const route of ROUTES) {
    try {
      results.push(await probeRoute(route));
    } catch (err) {
      failures.push(err instanceof Error ? err.message : String(err));
    }
  }

  try {
    results.push(await probeResumeApi());
  } catch (err) {
    console.warn(
      `warn optional resume NLP API: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  for (const { name, where, status } of results) {
    console.log(`ok  ${name.padEnd(28)} ${where}  HTTP ${status}`);
  }

  if (failures.length) {
    console.error('\nSmoke checks failed:');
    for (const msg of failures) console.error(`  - ${msg}`);
    console.error('\nEnsure Learn is up: make dev (and make resume-parser-dev for the NLP API).');
    process.exit(1);
  }

  console.log(`\nAll ${results.length} smoke checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
