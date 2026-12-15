#!/usr/bin/env node
/**
 * After catalog CDN smoke succeeds, remove local catalog webps from the
 * working tree (they are gitignored — authoring copies stay local-only).
 *
 * Usage:
 *   node scripts/assets-evict.mjs           # requires complete live hash proof
 */

import { existsSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireRemoteProof } from './lib/remote-proof.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const ASSETS_BASE = (process.env.VITE_ASSETS_URL || 'https://assets.linearbits.com').replace(
  /\/+$/,
  '',
);
const manifestPath = existsSync(path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json'))
  ? path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json')
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json');

const EVICT_DIRS = [
  'web/public/assets/mind-map-memory',
  'web/src/assets/scenes',
  'web/src/assets/characters',
  // Legacy Learn public trees (no longer scanned; clear leftover webps if present).
  'web/public/assets/memory-scenes',
  'web/public/assets/pattern-memory',
];

/** Legacy public trees that should disappear entirely after eviction. */
const REMOVE_EMPTY_TREES = [
  'web/public/assets/mind-map-memory',
  'web/public/assets/pattern-memory',
  'web/public/assets/memory-scenes',
];

async function smoke() {
  const { assertRemoteInventoryProof, verifyRemoteInventory } = requireRemoteProof();
  const health = await fetch(`${ASSETS_BASE}/healthz`);
  if (!health.ok) {
    throw new Error(`healthz failed: ${health.status}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const count = Object.keys(manifest.assets || {}).length;
  if (!count) throw new Error('catalog-manifest.json has no assets');
  const proof = await verifyRemoteInventory(manifest.assets, {
    baseUrl: ASSETS_BASE,
    concurrency: Number(process.env.ASSETS_REMOTE_PROOF_CONCURRENCY || 8),
    onProgress(done, total) {
      if (done % 50 === 0 || done === total) console.log(`… remote proof ${done}/${total}`);
    },
  });
  assertRemoteInventoryProof(proof, 'pre-eviction catalog proof');
  console.log(`==> hash proof ok: ${proof.verified}/${proof.count} objects`);
}

function evictWebpsUnder(dir) {
  const full = path.join(repoRoot, dir);
  if (!existsSync(full)) {
    console.log(`skip missing ${dir}`);
    return 0;
  }
  let count = 0;
  function walk(d) {
    for (const name of readdirSync(d)) {
      const p = path.join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (name.toLowerCase().endsWith('.webp')) {
        unlinkSync(p);
        count += 1;
      }
    }
  }
  walk(full);
  return count;
}

async function main(argv = process.argv.slice(2)) {
  if (argv.includes('--force')) {
    throw new Error('--force can no longer bypass complete remote hash proof');
  }
  console.log(`==> Proving complete catalog at ${ASSETS_BASE}…`);
  await smoke();

  let total = 0;
  for (const dir of EVICT_DIRS) {
    const n = evictWebpsUnder(dir);
    console.log(`evicted ${n} webps under ${dir}`);
    total += n;
  }
  for (const dir of REMOVE_EMPTY_TREES) {
    const full = path.join(repoRoot, dir);
    if (existsSync(full)) {
      rmSync(full, { recursive: true, force: true });
      console.log(`removed tree ${dir}`);
    }
  }
  console.log(`==> Done. Removed ${total} webp files.`);
}

main().catch((err) => {
  console.error(err);
  console.error(
    '\nEnable R2 in the Cloudflare dashboard, deploy linear-services/workers/assets-cdn,\n' +
      'run `npm run assets:publish`, then re-run this script.',
  );
  process.exitCode = 1;
});
