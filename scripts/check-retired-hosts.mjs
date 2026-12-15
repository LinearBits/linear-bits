#!/usr/bin/env node
/**
 * Fails when runtime code or an env example names a retired linearbits.com
 * subdomain.
 *
 * The 2026-09-29 same-origin move retired these hosts and every one is
 * NXDOMAIN, yet code defaults, env examples and live config kept naming them:
 * the app switcher, email footers and the production realtime authz check
 * all pointed at hosts that do not exist. This keeps a new one from landing.
 *
 * Comments are history and are skipped, except in `.env.example` files, whose
 * commented lines are the values people copy into a real environment. Tests
 * are skipped: they name retired hosts on purpose to prove they are refused.
 * Keep RETIRED_HOSTS in sync with RETIRED_APP_HOSTS in
 * packages/shared/src/api/config.ts.
 *
 * Run: npm run check:retired-hosts
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RETIRED_HOSTS = [
  'linearpad.linearbits.com',
  'www.linearpad.linearbits.com',
  'api.linearbits.com',
  'app.linearbits.com',
  'admin.linearbits.com',
  'games.linearbits.com',
  'dojo.linearbits.com',
  'memory.linearbits.com',
  'linearjob.linearbits.com',
  'home.linearbits.com',
  'learn.linearbits.com',
  'collab.linearbits.com',
  'runner.linearbits.com',
];

/**
 * Files that name a retired host on purpose: the retired list itself, the
 * code that refuses or redirects those hosts, and content validators that
 * still accept old links already stored in the database.
 */
export const ALLOWED_FILES = new Set([
  'scripts/check-retired-hosts.mjs',
  'packages/shared/src/api/config.ts',
  'web/scripts/production-server/securityHeaders.mjs',
  'web/vite.config.ts',
  'web/src/surfaces/platform/admin/modules/content/contentSelection.ts',
  'backend/internal/domains/learning/content/admin.go',
]);

const ALLOWED_PREFIXES = ['linear-services/workers/'];

const SCANNED =
  /\.(?:ts|tsx|js|mjs|cjs|go|json|toml|ya?ml|html|sh|sol|py)$|(?:^|\/)\.env\.example$/;
const SKIPPED =
  /(?:^|\/)(?:node_modules|dist|coverage|output|regression|test|tests|__tests__)\/|\.(?:test|spec)\.[a-z]+$|_test\.go$|(?:^|\/)package-lock\.json$/;

const hostPattern = new RegExp(
  `(?<![a-z0-9-])(?:${RETIRED_HOSTS.map((h) => h.replace(/\./g, '\\.')).join('|')})(?![a-z0-9-])`,
  'i',
);

function isCommentLine(line) {
  return /^\s*(?:\/\/|#|\*|\/\*|<!--)/.test(line);
}

/** Retired-host uses in one file's text, as `{ line, text }`. */
export function retiredHostUses(path, text) {
  if (ALLOWED_FILES.has(path) || ALLOWED_PREFIXES.some((p) => path.startsWith(p))) return [];
  const envExample = /(?:^|\/)\.env\.example$/.test(path);
  const hits = [];
  text.split('\n').forEach((line, i) => {
    if (!envExample && isCommentLine(line)) return;
    if (hostPattern.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
  });
  return hits;
}

export function scannedFiles(paths) {
  return paths.filter((p) => SCANNED.test(p) && !SKIPPED.test(p));
}

function main() {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const tracked = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
  const problems = [];
  for (const path of scannedFiles(tracked)) {
    let text;
    try {
      text = readFileSync(join(root, path), 'utf8');
    } catch {
      continue;
    }
    for (const hit of retiredHostUses(path, text))
      problems.push(`${path}:${hit.line}: ${hit.text}`);
  }
  if (problems.length > 0) {
    console.error(
      `Retired linearbits.com hosts are NXDOMAIN. Replace these ${problems.length} use(s):`,
    );
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log('Retired-host check passed: no runtime code or env example names a retired host.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
