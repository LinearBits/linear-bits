#!/usr/bin/env node
/**
 * Every call to the pad API goes through one HTTP client
 * (`src/platform/api/platformClient.ts`), because that is where a 401 reaches
 * the session signal, a 5xx reaches the outage banner, a GET is retried and
 * deduplicated, and (with a `schema`) a malformed body becomes a typed failure.
 * A raw `fetch` skips all of it: the studio's raw calls were how an expired
 * session kept looking signed in on that surface alone.
 *
 * This ratchet counts, per production file under src/, the calls to `fetch(...)`,
 * `window.fetch(...)`, `globalThis.fetch(...)` and `self.fetch(...)`. Counts may
 * only fall. `--update` records lower counts and drops files that reached zero;
 * it never raises a count or adds a file. The remaining entries are either
 * deliberate (the client itself, third-party hosts, same-origin asset loads, boot
 * code that runs before the client exists) or still to be migrated.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(here, '../../src');
const BASELINE_FILE = resolve(here, '../lib/rawFetchRatchet.json');
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

export function isScannedFile(rel) {
  return (
    /\.(?:ts|tsx)$/.test(rel) &&
    !/\.d\.ts$/.test(rel) &&
    !/(?:^|\/)__tests__\//.test(rel) &&
    !/\.(?:test|spec|testSupport|stories)\.tsx?$/.test(rel) &&
    !/(?:^|[./_])generated(?:[./_]|$)/.test(rel) &&
    !/(?:^|\/)test-?support\//.test(rel)
  );
}

function isFetchCallee(callee) {
  if (ts.isIdentifier(callee)) return callee.text === 'fetch';
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === 'fetch' &&
    ts.isIdentifier(callee.expression) &&
    GLOBAL_OBJECTS.has(callee.expression.text)
  );
}

export function countRawFetch(source, fileName = 'file.tsx') {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  let count = 0;
  const visit = (node) => {
    if (ts.isCallExpression(node) && isFetchCallee(node.expression)) count += 1;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return count;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules') walk(path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

export function scanRawFetch(srcDir = SRC_DIR) {
  const found = {};
  for (const path of walk(srcDir)) {
    const rel = relative(srcDir, path).split('\\').join('/');
    if (!isScannedFile(rel)) continue;
    const count = countRawFetch(readFileSync(path, 'utf8'), rel);
    if (count > 0) found[rel] = count;
  }
  return found;
}

export function compareRawFetch(found, baseline) {
  const problems = [];
  for (const [file, count] of Object.entries(found)) {
    if (!(file in baseline)) {
      problems.push(
        `${file}: ${count} raw fetch call(s); use platformFetchResult from @/platform/api/platformClient (see scripts/gates/check-raw-fetch.mjs)`,
      );
    } else if (count > baseline[file]) {
      problems.push(`${file}: ${count}, baseline ${baseline[file]}; counts may only fall`);
    }
  }
  for (const [file, count] of Object.entries(baseline)) {
    const got = found[file] ?? 0;
    if (got < count) {
      problems.push(`${file}: ${got}, baseline ${count}; record the drop with --update`);
    }
  }
  return problems.sort();
}

export function lowerBaseline(found, baseline) {
  const next = {};
  for (const [file, allowed] of Object.entries(baseline)) {
    const got = found[file] ?? 0;
    if (got > 0) next[file] = Math.min(got, allowed);
  }
  return next;
}

function writeBaseline(baseline) {
  const sorted = Object.fromEntries(
    Object.entries(baseline).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(BASELINE_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = scanRawFetch();
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    writeBaseline(found);
    console.error(`✗ wrote ${relative(process.cwd(), BASELINE_FILE)}; review and commit it`);
    process.exit(1);
  }
  if (process.argv.includes('--update')) {
    baseline = lowerBaseline(found, baseline);
    writeBaseline(baseline);
  }
  const problems = compareRawFetch(found, baseline);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exit(1);
  }
  const total = Object.values(baseline).reduce((sum, n) => sum + n, 0);
  console.log(
    `✓ raw-fetch ratchet clean (${total} calls in ${Object.keys(baseline).length} files, shrinking)`,
  );
}
