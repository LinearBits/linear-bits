#!/usr/bin/env node
/**
 * Scan Learn / Memory catalog media → SHA-256 → write catalog-manifest.json
 * and optionally upload new objects to R2 via wrangler.
 *
 * Usage:
 *   node scripts/assets-publish.mjs              # manifest + upload
 *   node scripts/assets-publish.mjs --manifest-only
 *   node scripts/assets-publish.mjs --dry-run # preview without writing manifests or uploading
 *
 * Env:
 *   ASSETS_CDN_DIR              — wrangler project dir (default: linear-services/workers/assets-cdn)
 *   ASSETS_R2_BUCKET            — target object bucket (default: linearbits-assets)
 *   ASSETS_UPLOAD_CONCURRENCY   — parallel wrangler puts (default: 12)
 *
 * After eviction, local scan trees are empty. The committed manifest is kept
 * unless you pass `--replace-manifest` (intentional full rewrite from disk).
 */

import { createHash } from 'node:crypto';
import { mapPool } from './portable/catalog-inventory.mjs';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { checkPinnedBigOCityRelease } from './import-big-o-city-release.mjs';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';
import {
  catalogScanRoots,
  localFileForLogicalPath as resolveLocalFile,
} from './lib/catalog-local-files.mjs';

import {
  catalogProofBase,
  requireCloudflareAccount,
  requireRemoteProof,
} from './lib/remote-proof.mjs';

import {
  hashedKeyForLogicalPath,
  canonicalizeProblemMemoryRoomAssets,
  sourceLogicalPathForPublishedLogicalPath,
  validateProblemRoomSelectionPolicy,
} from './assets/room-selection-policy.mjs';
import {
  contentTypeForCatalogPath,
  isTransientR2ReadError,
  uploadObject,
  verifyR2OriginInventory,
  wranglerGetCommand,
  wranglerPutCommand,
} from './assets/r2-wrangler.mjs';
export {
  hashedKeyForLogicalPath,
  canonicalizeProblemMemoryRoomAssets,
  sourceLogicalPathForPublishedLogicalPath,
  validateProblemRoomSelectionPolicy,
  contentTypeForCatalogPath,
  isTransientR2ReadError,
  verifyR2OriginInventory,
  wranglerGetCommand,
  wranglerPutCommand,
};
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const sharedAssetsRoot = existsSync(
  path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json'),
)
  ? path.resolve(repoRoot, 'packages/shared/src/assets')
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets');
const manifestPath = path.join(sharedAssetsRoot, 'catalog-manifest.json');
const depthPreviewSources = JSON.parse(
  readFileSync(memoryLanguagePath('catalog/designed/depth-room-preview-sources.json'), 'utf8'),
);
if (depthPreviewSources.schemaVersion !== 1 || !Array.isArray(depthPreviewSources.assets)) {
  throw new Error('Depth room preview sources must have schemaVersion 1 and an assets array.');
}
const depthPreviewShaByName = new Map();
for (const asset of depthPreviewSources.assets) {
  const name = path.basename(asset.sourcePath);
  if (
    !/^[a-z0-9][a-z0-9.-]*\.png$/.test(name) ||
    asset.sourcePath !== `assets/memory-scene-previews/${name}` ||
    asset.logicalPath !== `memory-room-previews/${name}` ||
    !/^[a-f0-9]{64}$/.test(asset.sha256) ||
    !Array.isArray(asset.itemIds) ||
    !asset.itemIds.length ||
    depthPreviewShaByName.has(name)
  )
    throw new Error(`Invalid depth room preview source: ${asset.sourcePath}`);
  depthPreviewShaByName.set(name, asset.sha256);
}
const graphWorkshopSources = JSON.parse(
  readFileSync(
    memoryLanguagePath('catalog/designed/graph-workshop-scene-book-sources.json'),
    'utf8',
  ),
);
if (graphWorkshopSources.schemaVersion !== 1 || !Array.isArray(graphWorkshopSources.assets)) {
  throw new Error('Graph Workshop sources must have schemaVersion 1 and an assets array.');
}
const graphWorkshopShaByName = new Map();
for (const asset of graphWorkshopSources.assets) {
  const name = path.basename(asset.sourcePath);
  if (
    !/^[a-z0-9][a-z0-9.-]*\.webp$/.test(name) ||
    asset.sourcePath !== `web/public/assets/scene-book/${name}` ||
    asset.logicalPath !== `scene-book/${name}` ||
    !/^[a-f0-9]{64}$/.test(asset.sha256) ||
    !Array.isArray(asset.itemIds) ||
    !asset.itemIds.length ||
    graphWorkshopShaByName.has(name)
  )
    throw new Error(`Invalid Graph Workshop source: ${asset.sourcePath}`);
  graphWorkshopShaByName.set(name, asset.sha256);
}
const twoPointerClassSources = JSON.parse(
  readFileSync(
    memoryLanguagePath('catalog/designed/two-pointer-memory-class-sources.json'),
    'utf8',
  ),
);
if (twoPointerClassSources.schemaVersion !== 1 || !Array.isArray(twoPointerClassSources.assets)) {
  throw new Error('Two-pointer class sources must have schemaVersion 1 and an assets array.');
}
const twoPointerClassShaByName = new Map();
for (const asset of twoPointerClassSources.assets) {
  const name = path.basename(asset.sourcePath);
  if (
    !/^[a-z0-9][a-z0-9.-]*\.webp$/.test(name) ||
    asset.sourcePath !== `web/public/assets/two-pointer-memory-class/${name}` ||
    asset.logicalPath !== `memory-room-classes/two-pointers/${name}` ||
    !/^[a-f0-9]{64}$/.test(asset.sha256) ||
    !Array.isArray(asset.itemIds) ||
    asset.itemIds.length !== 1 ||
    twoPointerClassShaByName.has(name)
  )
    throw new Error(`Invalid two-pointer class source: ${asset.sourcePath}`);
  twoPointerClassShaByName.set(name, asset.sha256);
}
const problemRoomSelectionsPath = path.join(sharedAssetsRoot, 'problem-room-selections.json');
/** @typedef {{ root: string, logicalPrefix: string, extensions?: ReadonlySet<string>, selectedFiles?: ReadonlyMap<string, string> }} ScanRoot */

/** @type {readonly ScanRoot[]} */
export const CATALOG_SCAN_ROOTS = catalogScanRoots({
  twoPointerClassShaByName,
  depthPreviewShaByName,
  graphWorkshopShaByName,
});

const catalogPathsGeneratedPath = path.join(sharedAssetsRoot, 'catalog-paths.generated.ts');

const catalogManifestRuntimePath = path.join(sharedAssetsRoot, 'catalog-manifest-runtime.json');

/**
 * Emit the slim manifest the browser actually loads.
 *
 * `catalog-manifest.json` carries a full sha256, byte count and dimensions per
 * asset — build-time provenance that no runtime call site reads. The browser
 * only needs enough to rebuild the hashed object key, and every key is
 * `<stem>.<hash12><ext>` of its own logical path, so the key collapses to the
 * 12 hex characters. Rows are `[hash12, width, height]` with 0 for unknown
 * dimensions. 338 KB -> 96 KB raw, 72 KB -> 22 KB gzip.
 *
 * @param {Record<string, {key: string, sha256?: string, width?: number, height?: number}>} assets
 * @param {string} generatedAt
 */
export function writeCatalogManifestRuntime(assets, generatedAt) {
  const rows = {};
  for (const logicalPath of Object.keys(assets || {}).sort()) {
    const entry = assets[logicalPath];
    const dot = logicalPath.lastIndexOf('.');
    const stem = dot === -1 ? logicalPath : logicalPath.slice(0, dot);
    const ext = dot === -1 ? '' : logicalPath.slice(dot);
    // A key that does not follow the convention cannot be rebuilt from the
    // logical path, and a silently wrong key is a 404 on a learner's screen.
    if (!entry.key.startsWith(`${stem}.`) || !entry.key.endsWith(ext)) {
      throw new Error(
        `catalog key is not <stem>.<hash>${ext} for ${logicalPath}: ${entry.key}. ` +
          'Update writeCatalogManifestRuntime before publishing.',
      );
    }
    const hash = entry.key.slice(stem.length + 1, entry.key.length - ext.length);
    rows[logicalPath] = [hash, entry.width ?? 0, entry.height ?? 0];
  }
  const body = `${JSON.stringify({ schemaVersion: 1, generatedAt, assets: rows })}\n`;
  mkdirSync(path.dirname(catalogManifestRuntimePath), { recursive: true });
  const prev = existsSync(catalogManifestRuntimePath)
    ? readFileSync(catalogManifestRuntimePath, 'utf8')
    : '';
  if (prev !== body) {
    writeFileSync(catalogManifestRuntimePath, body, 'utf8');
    console.log(
      `==> Wrote ${path.relative(repoRoot, catalogManifestRuntimePath)} (${Object.keys(rows).length} entries)`,
    );
  } else {
    console.log(
      `==> Runtime manifest unchanged (${path.relative(repoRoot, catalogManifestRuntimePath)})`,
    );
  }
}

/**
 * Emit typed logical-path union for autocomplete + prefix listing.
 * @param {Record<string, unknown>} assets
 */
export function writeCatalogPathsGenerated(assets) {
  const paths = Object.keys(assets || {}).sort();
  const body = [
    '// AUTO-GENERATED by scripts/assets-publish.mjs — do not edit.',
    '',
    'export const CATALOG_LOGICAL_PATHS = [',
    ...paths.map((p) => `  ${JSON.stringify(p)},`),
    '] as const;',
    '',
    'export type CatalogLogicalPath = (typeof CATALOG_LOGICAL_PATHS)[number];',
    '',
  ].join('\n');
  mkdirSync(path.dirname(catalogPathsGeneratedPath), { recursive: true });
  const prev = existsSync(catalogPathsGeneratedPath)
    ? readFileSync(catalogPathsGeneratedPath, 'utf8')
    : '';
  if (prev !== body) {
    writeFileSync(catalogPathsGeneratedPath, body, 'utf8');
    console.log(
      `==> Wrote ${path.relative(repoRoot, catalogPathsGeneratedPath)} (${paths.length} paths)`,
    );
  } else {
    console.log(
      `==> Paths unchanged (${path.relative(repoRoot, catalogPathsGeneratedPath)}, ${paths.length})`,
    );
  }
}

/**
 * @param {string} dir
 * @param {(filePath: string) => void} visit
 */
const CATALOG_MEDIA_EXTENSIONS = new Set(['.webp', '.gif', '.mp4']);

function walkCatalogMedia(dir, visit, extensions = CATALOG_MEDIA_EXTENSIONS) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkCatalogMedia(full, visit, extensions);
      continue;
    }
    if (st.isFile() && extensions.has(path.extname(name).toLowerCase())) visit(full);
  }
}

/**
 * @param {string} filePath
 * @param {string} logicalPrefix
 * @param {string} scanRoot
 */
export function logicalPathForFile(filePath, logicalPrefix, scanRoot) {
  const rel = path.relative(scanRoot, filePath).split(path.sep).join('/');
  return `${logicalPrefix}/${rel}`;
}

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Optional sharp metadata when the dependency is installed (learn workspace).
 * @param {string} filePath
 * @returns {Promise<{ width?: number, height?: number }>}
 */
async function imageSize(filePath) {
  try {
    const require = createRequire(import.meta.url);
    // Prefer learn's sharp; fall back to any resolvable copy.
    let sharp;
    try {
      sharp = require(path.join(repoRoot, 'web/node_modules/sharp'));
    } catch {
      sharp = require('sharp');
    }
    const meta = await sharp(filePath).metadata();
    return {
      width: typeof meta.width === 'number' ? meta.width : undefined,
      height: typeof meta.height === 'number' ? meta.height : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * @param {{ scanRoots?: readonly ScanRoot[] }} [opts]
 */
export async function buildCatalogManifest(opts = {}) {
  const roots = opts.scanRoots ?? CATALOG_SCAN_ROOTS;
  /** @type {Record<string, { key: string, sha256: string, bytes: number, width?: number, height?: number }>} */
  const assets = {};

  for (const { root, logicalPrefix, extensions, selectedFiles } of roots) {
    const files = [];
    walkCatalogMedia(root, (f) => files.push(f), extensions);
    if (selectedFiles) {
      for (const name of selectedFiles.keys()) {
        if (!existsSync(path.join(root, name))) {
          throw new Error(`Selected catalog source is missing: ${name}`);
        }
      }
    }
    files.sort();
    for (const filePath of files) {
      const relative = path.relative(root, filePath).split(path.sep).join('/');
      if (selectedFiles && !selectedFiles.has(relative)) continue;
      const logical = logicalPathForFile(filePath, logicalPrefix, root);
      const bytes = readFileSync(filePath);
      const sha256 = sha256Hex(bytes);
      if (selectedFiles && sha256 !== selectedFiles.get(relative)) {
        throw new Error(`Selected catalog source hash changed: ${relative}`);
      }
      const sha12 = sha256.slice(0, 12);
      const key = hashedKeyForLogicalPath(logical, sha12);
      const size = await imageSize(filePath);
      assets[logical] = {
        key,
        sha256,
        bytes: bytes.length,
        ...size,
      };
    }
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    assets,
  };
}

/**
 * Merge a disk scan into the committed manifest.
 *
 * Default: scanned entries overlay previous; previous-only entries are kept
 * (post-eviction publish must not wipe R2's map). `--replace-manifest` drops
 * previous-only keys and writes scan results alone.
 *
 * @param {{ assets?: Record<string, unknown> } | null} previous
 * @param {{ assets: Record<string, unknown>, schemaVersion?: number, generatedAt?: string }} scanned
 * @param {{ replace?: boolean }} [opts]
 */
export function mergeCatalogManifest(previous, scanned, opts = {}) {
  const replace = Boolean(opts.replace);
  const prevAssets = previous?.assets && typeof previous.assets === 'object' ? previous.assets : {};
  const scanAssets = scanned?.assets && typeof scanned.assets === 'object' ? scanned.assets : {};
  const prevCount = Object.keys(prevAssets).length;
  const scanCount = Object.keys(scanAssets).length;

  if (replace) {
    return {
      schemaVersion: 1,
      generatedAt: scanned.generatedAt || new Date().toISOString(),
      assets: { ...scanAssets },
      meta: { prevCount, scanCount, keptFromPrevious: 0, replace: true },
    };
  }

  if (scanCount === 0 && prevCount > 0) {
    return {
      schemaVersion: previous?.schemaVersion === 1 ? 1 : 1,
      generatedAt: previous.generatedAt || new Date().toISOString(),
      assets: { ...prevAssets },
      meta: { prevCount, scanCount, keptFromPrevious: prevCount, replace: false, unchanged: true },
    };
  }

  const assets = { ...prevAssets, ...scanAssets };
  const assetsUnchanged = previous && isDeepStrictEqual(assets, prevAssets);
  return {
    schemaVersion: 1,
    generatedAt:
      (assetsUnchanged && previous.generatedAt) || scanned.generatedAt || new Date().toISOString(),
    assets,
    meta: {
      prevCount,
      scanCount,
      keptFromPrevious: Object.keys(prevAssets).filter((k) => !(k in scanAssets)).length,
      replace: false,
    },
  };
}

export function pruneUnselectedDepthPreviews(assets, selectedPaths) {
  return Object.fromEntries(
    Object.entries(assets).filter(
      ([logical]) => !logical.startsWith('memory-room-previews/') || selectedPaths.has(logical),
    ),
  );
}

export function pruneUnselectedGraphWorkshopScenes(assets, selectedPaths) {
  return Object.fromEntries(
    Object.entries(assets).filter(
      ([logical]) => !logical.startsWith('scene-book/') || selectedPaths.has(logical),
    ),
  );
}

export function catalogAssetsForInitialProof(assets, dryRun) {
  return dryRun
    ? assets
    : Object.fromEntries(
        Object.entries(assets).filter(
          ([logical]) =>
            !logical.startsWith('memory-room-previews/') &&
            !logical.startsWith('scene-book/') &&
            !logical.startsWith('image-variants/'),
        ),
      );
}

export function catalogAssetsForPrefix(assets, prefix) {
  return prefix
    ? Object.fromEntries(Object.entries(assets).filter(([logical]) => logical.startsWith(prefix)))
    : assets;
}

export function preserveCatalogGeneratedAt(previous, manifest) {
  return previous?.generatedAt && isDeepStrictEqual(previous.assets, manifest.assets)
    ? { ...manifest, generatedAt: previous.generatedAt }
    : manifest;
}

function loadProblemRoomSelections() {
  if (!existsSync(problemRoomSelectionsPath)) {
    throw new Error('Problem-room selection policy is required for asset publishing.');
  }
  const parsed = JSON.parse(readFileSync(problemRoomSelectionsPath, 'utf8'));
  return validateProblemRoomSelectionPolicy(parsed);
}

/**
 * Find local file for a logical path using scan roots.
 * @param {string} logicalPath
 * @param {readonly ScanRoot[]} roots
 */
/**
 * Prefer the longest matching logicalPrefix so nested roots like
 * `learn-scenes/characters` win over `learn-scenes`. Later roots with the
 * same prefix override earlier working copies, matching the scan order.
 * @param {string} logicalPath
 * @param {readonly ScanRoot[]} [roots]
 * @returns {ScanRoot | null}
 */
export function bestScanRootForLogicalPath(logicalPath, roots = CATALOG_SCAN_ROOTS) {
  let best = null;
  let bestLen = -1;
  for (const root of roots) {
    const prefix = `${root.logicalPrefix}/`;
    if (!logicalPath.startsWith(prefix) && logicalPath !== root.logicalPrefix) continue;
    if (root.logicalPrefix.length >= bestLen) {
      best = root;
      bestLen = root.logicalPrefix.length;
    }
  }
  return best;
}

export function localFileForLogicalPath(logicalPath, roots = CATALOG_SCAN_ROOTS) {
  return resolveLocalFile(logicalPath, roots);
}

function loadPreviousManifest() {
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

async function main(argv = process.argv.slice(2)) {
  checkPinnedBigOCityRelease();
  const manifestOnly = argv.includes('--manifest-only');
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  const replaceManifest = argv.includes('--replace-manifest');
  const onlyPrefix = argv
    .find((arg) => arg.startsWith('--only-prefix='))
    ?.slice('--only-prefix='.length);
  if (manifestOnly && dryRun) {
    throw new Error('--manifest-only and --dry-run cannot be combined.');
  }
  if (
    onlyPrefix &&
    (!CATALOG_SCAN_ROOTS.some(({ logicalPrefix }) => onlyPrefix === `${logicalPrefix}/`) ||
      manifestOnly ||
      replaceManifest)
  ) {
    throw new Error(
      '--only-prefix requires a known scan-root prefix and cannot rewrite manifests.',
    );
  }
  if (!manifestOnly && !dryRun) requireCloudflareAccount();
  const proofBase = dryRun ? catalogProofBase(process.env, { allowUpstream: true }) : null;
  const wranglerCwd = process.env.ASSETS_CDN_DIR
    ? path.resolve(process.env.ASSETS_CDN_DIR)
    : path.join(repoRoot, 'linear-services/workers/assets-cdn');

  const previous = loadPreviousManifest();
  console.log('==> Scanning catalog media…');
  const scanned = await buildCatalogManifest();
  const scanCount = Object.keys(scanned.assets).length;
  console.log(`==> ${scanCount} assets on disk`);

  const merged = mergeCatalogManifest(previous, scanned, { replace: replaceManifest });
  const problemRoomSelections = loadProblemRoomSelections();
  const selectedDepthPreviewPaths = new Set(
    depthPreviewSources.assets.map(({ logicalPath }) => logicalPath),
  );
  const selectedGraphWorkshopPaths = new Set(
    graphWorkshopSources.assets.map(({ logicalPath }) => logicalPath),
  );
  const selectedAssets = pruneUnselectedGraphWorkshopScenes(
    pruneUnselectedDepthPreviews(merged.assets, selectedDepthPreviewPaths),
    selectedGraphWorkshopPaths,
  );
  const canonicalized = canonicalizeProblemMemoryRoomAssets(selectedAssets, problemRoomSelections);
  const { meta, ...mergedManifest } = merged;
  const manifest = preserveCatalogGeneratedAt(previous, {
    ...mergedManifest,
    assets: canonicalized.assets,
  });
  const count = Object.keys(manifest.assets).length;
  if (meta.unchanged) {
    console.log(
      `==> No local media (post-eviction). Keeping committed manifest (${count} entries).`,
    );
  } else {
    console.log(
      `==> Manifest ${count} entries (scan=${meta.scanCount}, keptFromPrevious=${meta.keptFromPrevious}, replace=${meta.replace})`,
    );
  }
  if (canonicalized.stats.reviewed) {
    const action =
      canonicalized.stats.published == null
        ? `canonicalized (reviewed=${canonicalized.stats.reviewed}, promoted=${canonicalized.stats.promoted}, removed=${canonicalized.stats.removed})`
        : `whitelisted (problems=${canonicalized.stats.reviewed}, rooms=${canonicalized.stats.published}, removed=${canonicalized.stats.removed})`;
    console.log(`==> Problem rooms ${action}`);
  }

  if (
    replaceManifest &&
    scanCount === 0 &&
    (previous ? Object.keys(previous.assets || {}).length : 0) > 0
  ) {
    throw new Error(
      '--replace-manifest refused: disk scan is empty but the committed manifest is not. ' +
        'Restore working-copy webps first, or omit --replace-manifest.',
    );
  }

  const nextBody = `${JSON.stringify(manifest, null, 2)}\n`;
  const prevBody = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '';
  if (onlyPrefix && nextBody !== prevBody) {
    throw new Error('Run --manifest-only and review the catalog manifest before a scoped upload.');
  }
  const proofAssets = catalogAssetsForPrefix(manifest.assets, onlyPrefix);
  const proofCount = Object.keys(proofAssets).length;
  if (onlyPrefix && proofCount === 0) throw new Error(`No catalog assets match ${onlyPrefix}`);
  const writeGeneratedManifests = () => {
    if (nextBody !== prevBody) {
      mkdirSync(path.dirname(manifestPath), { recursive: true });
      writeFileSync(manifestPath, nextBody, 'utf8');
      console.log(`==> Wrote ${path.relative(repoRoot, manifestPath)}`);
    } else {
      console.log(`==> Manifest unchanged (${path.relative(repoRoot, manifestPath)})`);
    }
    writeCatalogPathsGenerated(manifest.assets);
    writeCatalogManifestRuntime(manifest.assets, manifest.generatedAt);
  };
  if (dryRun) {
    console.log(
      nextBody === prevBody
        ? '==> --dry-run: committed manifest unchanged'
        : '==> --dry-run: manifest would change; generated files were not written',
    );
  }

  if (manifestOnly) {
    writeGeneratedManifests();
    console.log('==> --manifest-only: skipping R2 upload');
    return;
  }

  const { assertRemoteInventoryProof, verifyRemoteInventory } = requireRemoteProof();
  const proofSource = dryRun ? proofBase : 'Cloudflare R2 origin via wrangler --remote';
  // The selected room namespaces are uploaded under immutable hash keys and
  // origin-verified after upload. Probing hundreds of absent keys first only
  // adds one Wrangler process per expected 404.
  const initialAssets = catalogAssetsForInitialProof(proofAssets, dryRun);
  console.log(
    `==> Proving ${Object.keys(initialAssets).length} catalog objects from ${proofSource}…`,
  );
  const initialProof = await (dryRun ? verifyRemoteInventory : verifyR2OriginInventory)(
    initialAssets,
    {
      ...(dryRun
        ? { baseUrl: proofBase }
        : {
            wranglerCwd,
            timeoutMs: Number(process.env.ASSETS_R2_PROOF_TIMEOUT_MS || 120_000),
          }),
      concurrency: Number(
        process.env[dryRun ? 'ASSETS_REMOTE_PROOF_CONCURRENCY' : 'ASSETS_R2_PROOF_CONCURRENCY'] ||
          (dryRun ? 8 : 4),
      ),
      onProgress(done, total) {
        if (done % 50 === 0 || done === total) console.log(`… remote proof ${done}/${total}`);
      },
    },
  );
  const proofByLogical = new Map(initialProof.results.map((result) => [result.logical, result]));
  const proofPath = path.join(repoRoot, '.local/assets-r2-proof.json');

  /** @type {{ logical: string, entry: { key: string, sha256: string, bytes: number }, local: string, skip: boolean }[]} */
  const jobs = [];
  let remoteOnly = 0;
  const unavailableRemoteOnly = [];
  for (const [logical, entry] of Object.entries(proofAssets)) {
    const sourceLogical = sourceLogicalPathForPublishedLogicalPath(logical, problemRoomSelections);
    const local = localFileForLogicalPath(sourceLogical);
    if (!local) {
      remoteOnly += 1;
      const proof = proofByLogical.get(logical);
      if (!proof?.ok) unavailableRemoteOnly.push(proof);
      continue;
    }
    const localSha256 = sha256Hex(readFileSync(local));
    if (localSha256 !== entry.sha256) {
      throw new Error(
        `Catalog source hash mismatch for ${logical}: expected ${entry.sha256}, got ${localSha256}`,
      );
    }
    jobs.push({ logical, entry, local, skip: !force && proofByLogical.get(logical)?.ok === true });
  }
  if (unavailableRemoteOnly.length) {
    assertRemoteInventoryProof(
      {
        ok: false,
        count: unavailableRemoteOnly.length,
        failures: unavailableRemoteOnly,
      },
      'R2-only catalog proof',
    );
  }
  if (remoteOnly) {
    console.log(`==> Proved ${remoteOnly} R2-only manifest entries byte-for-byte`);
  }

  if (jobs.length === 0) {
    assertRemoteInventoryProof(initialProof);
    if (!dryRun && !onlyPrefix) {
      writeGeneratedManifests();
      mkdirSync(path.dirname(proofPath), { recursive: true });
      writeFileSync(
        proofPath,
        `${JSON.stringify({ updatedAt: new Date().toISOString(), source: proofSource, assets: manifest.assets }, null, 2)}\n`,
        'utf8',
      );
    }
    console.log('==> Nothing to upload; complete remote inventory is hash-verified.');
    return;
  }

  const concurrency = Number(process.env.ASSETS_UPLOAD_CONCURRENCY || 12);
  let uploaded = 0;
  let skipped = 0;
  let done = 0;
  const total = jobs.length;
  console.log(`==> Uploading with concurrency=${concurrency} (force=${force})`);

  await mapPool(jobs, concurrency, async (job) => {
    const result = await uploadObject(job.local, job.entry.key, {
      dryRun,
      wranglerCwd,
      skip: job.skip,
      timeoutMs: Number(process.env.ASSETS_R2_UPLOAD_TIMEOUT_MS || 120_000),
    });
    done += 1;
    if (result.uploaded) {
      uploaded += 1;
      console.log(`put  ${job.entry.key} (${done}/${total})`);
    } else if (result.skipped) {
      skipped += 1;
      if (done % 50 === 0 || done === total) {
        console.log(`… skipped progress ${done}/${total}`);
      }
    }
  });

  if (dryRun) {
    console.log(
      `==> Dry run done (wouldUpload=${jobs.filter((job) => !job.skip).length}, skipped=${skipped}); no proof receipt written`,
    );
    return;
  }

  const uploadedAssets = Object.fromEntries(
    jobs.filter((job) => !job.skip).map((job) => [job.logical, job.entry]),
  );
  const uploadedProof = await verifyR2OriginInventory(uploadedAssets, {
    wranglerCwd,
    concurrency: Number(process.env.ASSETS_R2_PROOF_CONCURRENCY || 4),
    timeoutMs: Number(process.env.ASSETS_R2_PROOF_TIMEOUT_MS || 120_000),
  });
  assertRemoteInventoryProof(uploadedProof, 'post-upload catalog proof');
  const fullyVerified = new Set([
    ...initialProof.results.filter((result) => result.ok).map((result) => result.logical),
    ...uploadedProof.results.filter((result) => result.ok).map((result) => result.logical),
  ]);
  if (fullyVerified.size !== proofCount) {
    throw new Error(
      `complete catalog proof is missing ${proofCount - fullyVerified.size}/${proofCount} manifest entries`,
    );
  }
  if (onlyPrefix) {
    console.log(
      `==> Verified ${proofCount} catalog objects under ${onlyPrefix}; full manifest was not rewritten.`,
    );
    return;
  }
  writeGeneratedManifests();
  mkdirSync(path.dirname(proofPath), { recursive: true });
  writeFileSync(
    proofPath,
    `${JSON.stringify({ updatedAt: new Date().toISOString(), source: proofSource, assets: manifest.assets }, null, 2)}\n`,
    'utf8',
  );
  console.log(`==> Upload done (uploaded=${uploaded}, skipped=${skipped}, dryRun=${dryRun})`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
