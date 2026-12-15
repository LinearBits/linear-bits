#!/usr/bin/env node
/**
 * Fail if one hostname is claimed as a route by two different wrangler.toml
 * files.
 *
 * Cloudflare hands a hostname to exactly one Worker. When two configs claim it,
 * nothing in the repository says which one is live — the answer is whichever was
 * deployed last, months ago, by whoever ran wrangler. The workers can then drift
 * into opposite behaviour and the difference only shows up in production.
 *
 * That is not hypothetical: api.linearbits.com was claimed by a dedicated
 * api-proxy Worker (a custom domain) and by www-linearbits-redirect (a zone
 * route) at the same time, and the two forwarded different headers to the
 * origin. It was resolved on 2026-09-13 by deleting api-proxy and moving its
 * custom domain to www-linearbits-redirect.
 *
 * A route collision spans files, so no single worker.test.mjs can see it and no
 * glob can express it. It is its own check.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { routeHostnames } from '../lib/wranglerConfig.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');
const workersRoot = resolve(here, '../workers');

/**
 * Collisions awaiting a human decision, keyed `<hostname> :: <worker> + <worker>`
 * with owners sorted. A stale entry fails too, so the list can only shrink.
 *
 * Empty, and it should stay that way: a new collision means two configs were
 * written for one hostname, which is a mistake at the moment it is made.
 */
const KNOWN_COLLISIONS = new Map([]);

const claims = new Map();
let configCount = 0;

for (const entry of readdirSync(workersRoot, { withFileTypes: true }).sort((a, b) =>
  a.name.localeCompare(b.name),
)) {
  if (!entry.isDirectory()) continue;
  const config = join(workersRoot, entry.name, 'wrangler.toml');
  if (!existsSync(config)) continue;
  configCount += 1;
  for (const hostname of routeHostnames(readFileSync(config, 'utf8'))) {
    if (!claims.has(hostname)) claims.set(hostname, []);
    const owners = claims.get(hostname);
    if (!owners.includes(entry.name)) owners.push(entry.name);
  }
}

const collisionKey = (hostname, owners) => `${hostname} :: ${[...owners].sort().join(' + ')}`;

const collisions = [...claims.entries()]
  .filter(([, owners]) => owners.length > 1)
  .sort(([a], [b]) => a.localeCompare(b));

const unexpected = collisions.filter(
  ([hostname, owners]) => !KNOWN_COLLISIONS.has(collisionKey(hostname, owners)),
);
const live = new Set(collisions.map(([hostname, owners]) => collisionKey(hostname, owners)));
const resolved = [...KNOWN_COLLISIONS.keys()].filter((key) => !live.has(key));

let failed = false;
if (unexpected.length) {
  failed = true;
  console.error('✗ Hostnames claimed as a route by more than one Worker:');
  for (const [hostname, owners] of unexpected) {
    console.error(
      `  - ${hostname} claimed by ${owners.map((name) => `workers/${name}/wrangler.toml`).join(' and ')}`,
    );
  }
  console.error('  Only one Worker can serve a hostname; the rest are decided by deploy order.');
}
if (resolved.length) {
  failed = true;
  console.error(
    '✗ KNOWN_COLLISIONS entry(ies) with no remaining collision — delete them from this file:',
  );
  for (const key of resolved) console.error(`  - ${key}`);
}
if (failed) process.exit(1);

if (KNOWN_COLLISIONS.size) {
  console.log(
    `! ${KNOWN_COLLISIONS.size} known route collision(s) awaiting a decision — see KNOWN_COLLISIONS in ${relative(repoRoot, fileURLToPath(import.meta.url))}.`,
  );
}

console.log(
  `✓ ${claims.size} route hostnames across ${configCount} wrangler.toml files, no undeclared collision (${relative(repoRoot, workersRoot)}/).`,
);
