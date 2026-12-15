#!/usr/bin/env node
// Animation packages live in this repository. The old --registry / --local
// switch pointed Learn at GitHub Packages or the sibling linear-asset checkout.
// Both are gone: linear-learn depends on file:../packages/anim-*.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const manifestPath = join(root, 'web', 'package.json');
const PACKAGES = {
  '@linear-anim/animations': 'file:../packages/anim-animations',
  '@linear-anim/runtime': 'file:../packages/anim-runtime',
};

const mode = process.argv.find((arg) => ['--registry', '--local', '--status'].includes(arg));
if (mode === '--registry' || mode === '--local') {
  console.error(
    'Animation packages live in packages/anim-*. --registry and --local are retired.',
  );
  process.exit(1);
}
if (mode !== '--status') {
  console.error('Usage: anim-dependency-source.mjs --status');
  process.exit(2);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const deps = manifest.dependencies ?? {};
let failed = false;
for (const [name, expected] of Object.entries(PACKAGES)) {
  const value = deps[name];
  const ok = value === expected;
  if (!ok) failed = true;
  console.log(`${name.padEnd(26)} ${ok ? 'in-repo' : 'WRONG '} (${value ?? 'MISSING'})`);
}
process.exit(failed ? 1 : 0);
