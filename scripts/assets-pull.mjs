#!/usr/bin/env node
/**
 * Restore catalog working-copy webps from the public CDN into scan roots.
 *
 * Usage:
 *   node scripts/assets-pull.mjs memory-scenes/algorithms-house/two-pointers.webp
 *   node scripts/assets-pull.mjs --prefix memory-scenes/problems/arrays/
 *   node scripts/assets-pull.mjs --all
 *
 * Env:
 *   VITE_ASSETS_URL / ASSETS_PROD_BASE — CDN origin (default prod)
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATALOG_SCAN_ROOTS,
  bestScanRootForLogicalPath,
  localFileForLogicalPath,
} from './assets-publish.mjs';
import { requireRemoteProof, verifyRemoteBytes } from './lib/remote-proof.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const manifestPath = path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json');
const ASSETS_BASE = (
  process.env.VITE_ASSETS_URL ||
  process.env.ASSETS_PROD_BASE ||
  'https://assets.linearbits.com'
).replace(/\/+$/, '');

/**
 * Disk destination for a logical path (creates parent dirs).
 * @param {string} logicalPath
 */
export function destinationForLogicalPath(logicalPath, roots = CATALOG_SCAN_ROOTS) {
  const existing = localFileForLogicalPath(logicalPath, roots);
  if (existing) return existing;

  const match = bestScanRootForLogicalPath(logicalPath, roots);
  if (!match) return null;
  const prefix = `${match.logicalPrefix}/`;
  const relative = logicalPath === match.logicalPrefix ? '' : logicalPath.slice(prefix.length);
  if (!relative || relative.includes('..')) return null;
  return path.join(match.root, ...relative.split('/'));
}

function loadManifest() {
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

export function installVerifiedBytes(dest, bytes, entry) {
  const verification = verifyRemoteBytes(bytes, entry);
  if (!verification.ok) throw new Error(verification.error);
  mkdirSync(path.dirname(dest), { recursive: true });
  const temp = `${dest}.partial-${process.pid}-${Date.now()}`;
  try {
    writeFileSync(temp, bytes, { flag: 'wx' });
    renameSync(temp, dest);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch (cleanupError) {
      if (cleanupError?.code !== 'ENOENT') throw cleanupError;
    }
    throw error;
  }
}

/**
 * @param {string[]} logicalPaths
 * @param {Record<string, { key: string }>} assets
 */
async function pullPaths(logicalPaths, assets) {
  let ok = 0;
  let skipped = 0;
  let failed = 0;

  for (const logical of logicalPaths) {
    const entry = assets[logical];
    if (!entry?.key) {
      console.error(`missing manifest entry: ${logical}`);
      failed += 1;
      continue;
    }
    const dest = destinationForLogicalPath(logical);
    if (!dest) {
      console.error(`no scan root for: ${logical}`);
      failed += 1;
      continue;
    }
    if (existsSync(dest)) {
      const localProof = verifyRemoteBytes(readFileSync(dest), entry);
      if (localProof.ok) {
        console.log(`skip verified ${path.relative(repoRoot, dest)}`);
        skipped += 1;
        continue;
      }
      console.warn(
        `replace invalid local file ${path.relative(repoRoot, dest)}: ${localProof.error}`,
      );
    }

    const url = `${ASSETS_BASE}/catalog/${entry.key}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok || !res.body) {
        console.error(`GET ${url} → ${res.status}`);
        failed += 1;
        continue;
      }
      const { readExpectedBytes } = requireRemoteProof();
      const bytes = await readExpectedBytes(res, entry.bytes);
      installVerifiedBytes(dest, bytes, entry);
      console.log(`pulled ${logical} → ${path.relative(repoRoot, dest)}`);
      ok += 1;
    } catch (error) {
      console.error(`failed ${logical}: ${String(error)}`);
      failed += 1;
    }
  }

  console.log(`==> pull done (pulled=${ok}, skipped=${skipped}, failed=${failed})`);
  if (failed > 0) process.exitCode = 1;
}

async function main(argv = process.argv.slice(2)) {
  const all = argv.includes('--all');
  const prefixIdx = argv.indexOf('--prefix');
  const prefix = prefixIdx >= 0 ? argv[prefixIdx + 1] : null;
  const positionals = argv.filter(
    (arg, i) => !arg.startsWith('--') && !(prefixIdx >= 0 && i === prefixIdx + 1),
  );

  if (!all && !prefix && positionals.length === 0) {
    console.error(`Usage:
  npm run assets:pull -- <logical.webp> [...]
  npm run assets:pull -- --prefix memory-scenes/problems/arrays/
  npm run assets:pull -- --all`);
    process.exitCode = 1;
    return;
  }

  const manifest = loadManifest();
  const assets = manifest.assets || {};
  const { assertRemoteInventoryProof, verifyRemoteInventory } = requireRemoteProof();
  console.log(`==> Proving complete catalog at ${ASSETS_BASE} before restoring local files…`);
  const proof = await verifyRemoteInventory(assets, {
    baseUrl: ASSETS_BASE,
    concurrency: Number(process.env.ASSETS_REMOTE_PROOF_CONCURRENCY || 8),
    onProgress(done, total) {
      if (done % 50 === 0 || done === total) console.log(`… remote proof ${done}/${total}`);
    },
  });
  assertRemoteInventoryProof(proof, 'pre-pull catalog proof');
  /** @type {string[]} */
  let logicalPaths;
  if (all) {
    logicalPaths = Object.keys(assets).sort();
    console.log(`==> Pulling ALL ${logicalPaths.length} catalog assets from ${ASSETS_BASE}`);
  } else if (prefix) {
    logicalPaths = Object.keys(assets)
      .filter((k) => k.startsWith(prefix))
      .sort();
    if (logicalPaths.length === 0) {
      throw new Error(`no manifest entries for prefix ${prefix}`);
    }
    console.log(`==> Pulling ${logicalPaths.length} assets with prefix ${prefix}`);
  } else {
    logicalPaths = positionals;
  }

  await pullPaths(logicalPaths, assets);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
