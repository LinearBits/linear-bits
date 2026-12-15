#!/usr/bin/env node
/**
 * Fail if a Worker directory under linear-services/workers/ is missing its
 * wrangler.toml or its worker.test.mjs.
 *
 * The edge-worker suite is a glob over `workers/<name>/worker.test.mjs`, and a
 * glob is silent about what is absent: a Worker added without a test file runs
 * zero assertions and the suite still reports green, which is exactly how
 * linearpad-proxy, www-linearpad-redirect and memory-proxy sat untested for as
 * long as they did. A missing wrangler.toml is the same failure seen from the
 * deploy side — the directory holds code nothing can ship, or ships from a
 * config that lives somewhere this repository does not look.
 *
 * This cannot be expressed as a glob, so it is its own check.
 */
import { readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');
const workersRoot = resolve(here, '../workers');
const REQUIRED = ['wrangler.toml', 'worker.test.mjs'];

const directories = readdirSync(workersRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

if (directories.length === 0) {
  console.error(`✗ No Worker directories found under ${relative(repoRoot, workersRoot)}/`);
  process.exit(1);
}

const failures = [];
for (const name of directories) {
  const missing = REQUIRED.filter((file) => !existsSync(join(workersRoot, name, file)));
  if (missing.length) failures.push({ name, missing });
}

if (failures.length) {
  console.error('✗ Worker directories missing required files:');
  for (const { name, missing } of failures) {
    console.error(`  - workers/${name}/ is missing ${missing.join(', ')}`);
  }
  console.error('  Every Worker needs a wrangler.toml to deploy from and a worker.test.mjs the');
  console.error('  edge-worker glob can pick up; a directory without both is invisible to CI.');
  process.exit(1);
}

console.log(
  `✓ ${directories.length} Worker directories each have wrangler.toml and worker.test.mjs.`,
);
