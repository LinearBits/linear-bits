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
import { createRequire } from 'node:module';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { checkPinnedBigOCityRelease } from './import-big-o-city-release.mjs';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';
import { catalogScanRoots, localFileForLogicalPath as resolveLocalFile } from './lib/catalog-local-files.mjs';

import {
  catalogProofBase,
  catalogR2Object,
  requireCloudflareAccount,
  requireRemoteProof,
} from './lib/remote-proof.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const sharedAssetsRoot = existsSync(path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json'))
  ? path.resolve(repoRoot, 'packages/shared/src/assets')
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets');
const manifestPath = path.join(sharedAssetsRoot, 'catalog-manifest.json');
const depthPreviewSources = JSON.parse(readFileSync(
  memoryLanguagePath('catalog/designed/depth-room-preview-sources.json'), 'utf8',
));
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
    !Array.isArray(asset.itemIds) || !asset.itemIds.length ||
    depthPreviewShaByName.has(name)
  ) throw new Error(`Invalid depth room preview source: ${asset.sourcePath}`);
  depthPreviewShaByName.set(name, asset.sha256);
}
const graphWorkshopSources = JSON.parse(readFileSync(
  memoryLanguagePath('catalog/designed/graph-workshop-scene-book-sources.json'), 'utf8',
));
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
    !Array.isArray(asset.itemIds) || !asset.itemIds.length ||
    graphWorkshopShaByName.has(name)
  ) throw new Error(`Invalid Graph Workshop source: ${asset.sourcePath}`);
  graphWorkshopShaByName.set(name, asset.sha256);
}
const twoPointerClassSources = JSON.parse(readFileSync(
  memoryLanguagePath('catalog/designed/two-pointer-memory-class-sources.json'), 'utf8',
));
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
    !Array.isArray(asset.itemIds) || asset.itemIds.length !== 1 ||
    twoPointerClassShaByName.has(name)
  ) throw new Error(`Invalid two-pointer class source: ${asset.sourcePath}`);
  twoPointerClassShaByName.set(name, asset.sha256);
}
const problemRoomSelectionsPath = path.join(
  sharedAssetsRoot,
  'problem-room-selections.json',
);
const retiredRoomImages = JSON.parse(readFileSync(
  memoryLanguagePath('catalog/designed/problems/retired-room-images.json'), 'utf8',
));
const retiredRoomPairs = new Set(retiredRoomImages.rooms.map(({ itemId, roomId }) => `${itemId}/${roomId}`));

/** @typedef {{ root: string, logicalPrefix: string, extensions?: ReadonlySet<string>, selectedFiles?: ReadonlyMap<string, string> }} ScanRoot */

/** @type {readonly ScanRoot[]} */
export const CATALOG_SCAN_ROOTS = catalogScanRoots({
  twoPointerClassShaByName,
  depthPreviewShaByName,
  graphWorkshopShaByName,
});

const catalogPathsGeneratedPath = path.join(
  sharedAssetsRoot,
  'catalog-paths.generated.ts',
);

const catalogManifestRuntimePath = path.join(
  sharedAssetsRoot,
  'catalog-manifest-runtime.json',
);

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

/**
 * @param {string} logicalPath e.g. memory-scenes/algorithms-house/two-pointers.webp
 * @param {string} sha12
 */
export function hashedKeyForLogicalPath(logicalPath, sha12) {
  const ext = path.extname(logicalPath);
  const withoutExt = logicalPath.slice(0, -ext.length);
  return `${withoutExt}.${sha12}${ext}`;
}

/**
 * @param {Buffer} bytes
 */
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
  return Object.fromEntries(Object.entries(assets).filter(([logical]) =>
    !logical.startsWith('memory-room-previews/') || selectedPaths.has(logical)));
}

export function pruneUnselectedGraphWorkshopScenes(assets, selectedPaths) {
  return Object.fromEntries(Object.entries(assets).filter(([logical]) =>
    !logical.startsWith('scene-book/') || selectedPaths.has(logical)));
}

export function catalogAssetsForInitialProof(assets, dryRun) {
  return dryRun
    ? assets
    : Object.fromEntries(Object.entries(assets).filter(
        ([logical]) =>
          !logical.startsWith('memory-room-previews/') && !logical.startsWith('scene-book/') &&
          !logical.startsWith('image-variants/'),
      ));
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

function isRecord(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function requireMetadataString(value, field, logicalPath) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Published room metadata requires non-empty ${field} for ${logicalPath}.`);
  }
}

function requireMetadataRecord(value, field, logicalPath, allowedKeys) {
  if (!isRecord(value)) {
    throw new Error(
      `Published room metadata requires ${field} to be an object for ${logicalPath}.`,
    );
  }
  const unknown = Object.keys(value).filter((key) => !allowedKeys.includes(key));
  if (unknown.length) {
    throw new Error(
      `Published room metadata has unsupported ${field}.${unknown[0]} for ${logicalPath}.`,
    );
  }
}

function requireMetadataArray(value, field, logicalPath, allowEmpty = false) {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
    throw new Error(`Published room metadata requires non-empty ${field} for ${logicalPath}.`);
  }
}

function requireUniqueMetadataIds(values, field, logicalPath) {
  const ids = new Set();
  for (const value of values) {
    if (ids.has(value.id)) {
      throw new Error(
        `Published room metadata has duplicate ${field} id ${value.id} for ${logicalPath}.`,
      );
    }
    ids.add(value.id);
  }
}

function validatePublishedRoomMetadata(metadata, role, logicalPath) {
  const allowedMetadataKeys = [
    'setting',
    'techniques',
    'characters',
    'props',
    'channels',
    'mnemonic',
    'solutionCue',
    'enrichment',
  ];
  requireMetadataRecord(metadata, 'metadata', logicalPath, allowedMetadataKeys);

  requireMetadataRecord(metadata.setting, 'setting', logicalPath, ['id', 'structure']);
  requireMetadataString(metadata.setting.id, 'setting.id', logicalPath);
  requireMetadataString(metadata.setting.structure, 'setting.structure', logicalPath);

  requireMetadataRecord(metadata.techniques, 'techniques', logicalPath, [
    'pattern',
    'beacons',
    'modifiers',
  ]);
  requireMetadataString(metadata.techniques.pattern, 'techniques.pattern', logicalPath);
  requireMetadataArray(metadata.techniques.beacons, 'techniques.beacons', logicalPath, true);
  for (const beacon of metadata.techniques.beacons) {
    requireMetadataRecord(beacon, 'techniques.beacons[]', logicalPath, ['id', 'meaning']);
    requireMetadataString(beacon.id, 'techniques.beacons[].id', logicalPath);
    requireMetadataString(beacon.meaning, 'techniques.beacons[].meaning', logicalPath);
  }
  requireUniqueMetadataIds(metadata.techniques.beacons, 'techniques.beacons', logicalPath);
  requireMetadataArray(metadata.techniques.modifiers, 'techniques.modifiers', logicalPath, true);
  if (
    metadata.techniques.modifiers.some(
      (modifier) => typeof modifier !== 'string' || !modifier.trim(),
    ) ||
    new Set(metadata.techniques.modifiers).size !== metadata.techniques.modifiers.length
  ) {
    throw new Error(`Published room metadata has invalid techniques.modifiers for ${logicalPath}.`);
  }

  requireMetadataArray(metadata.characters, 'characters', logicalPath);
  for (const character of metadata.characters) {
    requireMetadataRecord(character, 'characters[]', logicalPath, ['id', 'roles']);
    requireMetadataString(character.id, 'characters[].id', logicalPath);
    requireMetadataArray(character.roles, 'characters[].roles', logicalPath);
    if (
      character.roles.some(
        (characterRole) => typeof characterRole !== 'string' || !characterRole.trim(),
      ) ||
      new Set(character.roles).size !== character.roles.length
    ) {
      throw new Error(`Published room metadata has invalid characters[].roles for ${logicalPath}.`);
    }
  }
  requireUniqueMetadataIds(metadata.characters, 'characters', logicalPath);

  requireMetadataArray(metadata.props, 'props', logicalPath, true);
  for (const prop of metadata.props) {
    requireMetadataRecord(prop, 'props[]', logicalPath, ['id', 'meaning']);
    requireMetadataString(prop.id, 'props[].id', logicalPath);
    requireMetadataString(prop.meaning, 'props[].meaning', logicalPath);
  }
  requireUniqueMetadataIds(metadata.props, 'props', logicalPath);

  requireMetadataRecord(metadata.channels, 'channels', logicalPath, [
    'difficulty',
    'complexity',
    'trap',
  ]);
  requireMetadataString(metadata.channels.difficulty, 'channels.difficulty', logicalPath);
  requireMetadataString(metadata.channels.complexity, 'channels.complexity', logicalPath);
  if (Object.hasOwn(metadata.channels, 'trap')) {
    requireMetadataString(metadata.channels.trap, 'channels.trap', logicalPath);
  }
  requireMetadataString(metadata.mnemonic, 'mnemonic', logicalPath);
  requireMetadataString(metadata.solutionCue, 'solutionCue', logicalPath);

  if (Object.hasOwn(metadata, 'enrichment')) {
    if (role !== 'extension') {
      throw new Error(
        `Published parent room metadata cannot include enrichment for ${logicalPath}.`,
      );
    }
    requireMetadataString(metadata.enrichment, 'enrichment', logicalPath);
  }
}

function nestedLogicalPathForCanonical(canonical, variant) {
  const prefix = 'memory-scenes/problems/';
  const extension = '.webp';
  const hero =
    typeof canonical === 'string' && canonical.startsWith(prefix) && canonical.endsWith(extension)
      ? canonical.slice(prefix.length, -extension.length)
      : '';
  if (!/^[a-z0-9][a-z0-9/_-]*$/.test(hero) || hero.includes('..')) {
    throw new Error(`Invalid canonical problem-room path: ${canonical ?? '<missing>'}.`);
  }
  return `${canonical.slice(0, -extension.length)}/${variant}.webp`;
}

function extendedLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'extended');
}

function visualCueLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'visual-cue');
}

function googleLogicalPathForCanonical(canonical) {
  return nestedLogicalPathForCanonical(canonical, 'google-enhanced');
}

function validatePublishedRoom(room, canonical) {
  if (!isRecord(room)) throw new Error(`Invalid published room for ${canonical}.`);
  const expected =
    room.role === 'parent' && room.roomId === 'problem'
      ? { roomId: 'problem', logicalPath: canonical }
      : room.role === 'extension' && room.roomId === 'problem-extended'
        ? { roomId: 'problem-extended', logicalPath: extendedLogicalPathForCanonical(canonical) }
        : room.role === 'extension' && room.roomId === 'problem-visual-cue'
          ? {
              roomId: 'problem-visual-cue',
              logicalPath: visualCueLogicalPathForCanonical(canonical),
            }
          : room.role === 'extension' && room.roomId === 'problem-google-enhanced'
            ? {
                roomId: 'problem-google-enhanced',
                logicalPath: googleLogicalPathForCanonical(canonical),
              }
            : room.role === 'extension' && /^problem-alternate-[a-z0-9-]+$/.test(room.roomId)
              ? (() => {
                  const prefix = canonical.slice(0, -5) + '/alternate/';
                  const name = room.logicalPath.startsWith(prefix)
                    ? room.logicalPath.slice(prefix.length, -5)
                    : '';
                  return /^[a-z0-9][a-z0-9.-]*$/.test(name) &&
                    room.logicalPath.endsWith('.webp') &&
                    room.roomId === `problem-alternate-${name.replace(/[^a-z0-9-]/g, '-')}`
                    ? { roomId: room.roomId, logicalPath: room.logicalPath }
                    : null;
                })()
              : null;
  if (!expected)
    throw new Error(`Unknown published room role for ${canonical}: ${room.role ?? '<missing>'}.`);
  if (room.roomId !== expected.roomId || room.logicalPath !== expected.logicalPath) {
    throw new Error(`Published room path or id mismatch for ${canonical}.`);
  }
  if (
    typeof room.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(room.sha256) ||
    typeof room.assetKey !== 'string' ||
    room.assetKey !== hashedKeyForLogicalPath(room.logicalPath, room.sha256.slice(0, 12)) ||
    room.dimensions?.width !== 1376 ||
    room.dimensions?.height !== 768
  ) {
    throw new Error(`Invalid published room asset metadata for ${room.logicalPath}.`);
  }
  validatePublishedRoomMetadata(room.metadata, room.role, room.logicalPath);
  if (
    room.sourceImagePath !== undefined &&
    (typeof room.sourceImagePath !== 'string' ||
      !/^problems\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/(?:variants\/)?[a-z0-9.-]+\.png$/.test(
        room.sourceImagePath,
      ))
  ) {
    throw new Error(`Invalid source image path for ${room.logicalPath}.`);
  }
}

function validateV2ProblemRoomSelections(selections) {
  const itemIds = new Set();
  const canonicalPaths = new Set();
  const publishedPaths = new Set();

  for (const selection of selections || []) {
    const canonical = selection?.canonicalLogicalPath;
    const twoSumPair = selection?.itemId === 'prep-arrays-two-sum';
    const extension = extendedLogicalPathForCanonical(canonical);
    const visualCue = visualCueLogicalPathForCanonical(canonical);
    const google = googleLogicalPathForCanonical(canonical);
    if (!selection?.itemId || itemIds.has(selection.itemId)) {
      throw new Error(
        `Duplicate or missing problem-room item id: ${selection?.itemId ?? '<missing>'}.`,
      );
    }
    if (canonicalPaths.has(canonical)) {
      throw new Error(`Duplicate canonical problem-room path: ${canonical}.`);
    }
    if (!Array.isArray(selection.publishedRooms)) {
      throw new Error(
        `Schema v2 must publish one parent and one extension for ${selection.itemId}.`,
      );
    }
    if (selection.publishedRooms.length === 0) {
      if (
        !retiredRoomPairs.has(`${selection.itemId}/problem`) ||
        !retiredRoomPairs.has(`${selection.itemId}/problem-extended`) ||
        !Array.isArray(selection.roomLogicalPaths) ||
        selection.roomLogicalPaths.length !== 0 ||
        selection.selectedRoomId !== null ||
        selection.selectedVariant !== null ||
        selection.selectedLogicalPath !== null ||
        selection.selectedAssetKey !== null ||
        selection.selectedCatalogEntry !== null
      ) {
        throw new Error(`Invalid intentionally roomless problem: ${selection.itemId}.`);
      }
      itemIds.add(selection.itemId);
      canonicalPaths.add(canonical);
      continue;
    }
    const preliminaryRoomIds = new Set();
    for (const room of selection.publishedRooms) {
      validatePublishedRoom(room, canonical);
      if (preliminaryRoomIds.has(room.roomId)) {
        throw new Error(`Duplicate published room id for ${selection.itemId}: ${room.roomId}.`);
      }
      preliminaryRoomIds.add(room.roomId);
    }
    const visualCuePublished = selection.publishedRooms.some(
      (room) => room?.roomId === 'problem-visual-cue',
    );
    const googlePublished = selection.publishedRooms.some(
      (room) => room?.roomId === 'problem-google-enhanced',
    );
    const alternateRooms = selection.publishedRooms.filter((room) =>
      room?.roomId?.startsWith('problem-alternate-'),
    );
    const parentPublished = selection.publishedRooms.some((room) => room?.roomId === 'problem');
    const extendedPublished = selection.publishedRooms.some((room) => room?.roomId === 'problem-extended');
    const expectedSelected = twoSumPair
      ? { roomId: 'problem', variant: null, logicalPath: canonical }
      : visualCuePublished
        ? { roomId: 'problem-visual-cue', variant: 'visual-cue', logicalPath: visualCue }
        : extendedPublished
          ? { roomId: 'problem-extended', variant: 'extended', logicalPath: extension }
          : parentPublished
            ? { roomId: 'problem', variant: null, logicalPath: canonical }
            : googlePublished
              ? { roomId: 'problem-google-enhanced', variant: 'google-enhanced', logicalPath: google }
              : alternateRooms.length
                ? { roomId: alternateRooms[0].roomId, variant: 'alternate', logicalPath: alternateRooms[0].logicalPath }
                : null;
    if (
      !expectedSelected || selection.selectedRoomId !== expectedSelected.roomId ||
      selection.selectedVariant !== expectedSelected.variant ||
      selection.selectedLogicalPath !== expectedSelected.logicalPath
    ) {
      throw new Error(
        `Schema v2 selected room is invalid for ${selection.itemId}.`,
      );
    }
    if (
      selection.publishedRooms.length !==
      Number(parentPublished) + Number(extendedPublished) + Number(visualCuePublished) + Number(googlePublished) + alternateRooms.length
    ) {
      throw new Error(
        `Schema v2 published room count is invalid for ${selection.itemId}.`,
      );
    }
    const paths = selection.publishedRooms.map((room) => room?.logicalPath);
    if (
      !Array.isArray(selection.roomLogicalPaths) ||
      selection.roomLogicalPaths.length !== paths.length ||
      selection.roomLogicalPaths.some((logicalPath, index) => logicalPath !== paths[index])
    ) {
      throw new Error(`Published room whitelist mismatch for ${selection.itemId}.`);
    }

    const roomIds = new Set();
    for (const room of selection.publishedRooms) {
      validatePublishedRoom(room, canonical);
      if (retiredRoomPairs.has(`${selection.itemId}/${room.roomId}`)) {
        throw new Error(`Retired problem room is still published: ${selection.itemId}/${room.roomId}.`);
      }
      if (roomIds.has(room.roomId)) {
        throw new Error(`Duplicate published room id for ${selection.itemId}: ${room.roomId}.`);
      }
      if (publishedPaths.has(room.logicalPath)) {
        throw new Error(`Duplicate published problem-room path: ${room.logicalPath}.`);
      }
      roomIds.add(room.roomId);
      publishedPaths.add(room.logicalPath);
    }
    if ((!parentPublished && !retiredRoomPairs.has(`${selection.itemId}/problem`)) ||
      (!twoSumPair && !extendedPublished && !retiredRoomPairs.has(`${selection.itemId}/problem-extended`)) ||
      (twoSumPair && (roomIds.size !== 1 || !roomIds.has('problem') ||
        visualCuePublished || googlePublished))) {
      throw new Error(`Schema v2 published rooms are incomplete for ${selection.itemId}.`);
    }
    if (twoSumPair) {
      const parentRoom = selection.publishedRooms.find((room) => room.roomId === 'problem');
      if (parentRoom?.sourceImagePath !==
        'problems/key-cabinet/magnifying-glass/prep-arrays-two-sum/variants/room-audit-scene-texture-v3.png') {
        throw new Error('Two Sum must publish only its reviewed selected parent image.');
      }
    }
    const expectedOrder = [
      ...(visualCuePublished ? ['problem-visual-cue'] : []),
      ...(parentPublished ? ['problem'] : []),
      ...(extendedPublished ? ['problem-extended'] : []),
    ];
    if (googlePublished) expectedOrder.push('problem-google-enhanced');
    expectedOrder.push(...alternateRooms.map((room) => room.roomId));
    if (selection.publishedRooms.some((room, index) => room.roomId !== expectedOrder[index])) {
      throw new Error(`Schema v2 published room order is invalid for ${selection.itemId}.`);
    }
    const selectedRoom = selection.publishedRooms.find(
      (room) => room.roomId === selection.selectedRoomId,
    );
    const selectedEntry = selection.selectedCatalogEntry;
    if (
      selectedRoom?.role !== (selectedRoom?.roomId === 'problem' ? 'parent' : 'extension') ||
      selectedRoom.logicalPath !== selection.selectedLogicalPath ||
      !isRecord(selectedEntry) ||
      selectedEntry.key !== selectedRoom?.assetKey ||
      selectedEntry.sha256 !== selectedRoom?.sha256 ||
      selectedEntry.width !== selectedRoom?.dimensions.width ||
      selectedEntry.height !== selectedRoom?.dimensions.height ||
      !Number.isSafeInteger(selectedEntry.bytes) ||
      selectedEntry.bytes <= 0 ||
      selection.selectedAssetKey !== selectedRoom?.assetKey
    ) {
      throw new Error(`Selected room catalog entry mismatch for ${canonical}.`);
    }
    if (!twoSumPair && !paths.includes(extension) && !retiredRoomPairs.has(`${selection.itemId}/problem-extended`)) {
      throw new Error(`Extended room whitelist mismatch for ${selection.itemId}.`);
    }
    if (paths.includes(visualCue) !== roomIds.has('problem-visual-cue')) {
      throw new Error(`Visual-cue room whitelist mismatch for ${selection.itemId}.`);
    }
    if (paths.includes(google) !== roomIds.has('problem-google-enhanced')) {
      throw new Error(`Google room whitelist mismatch for ${selection.itemId}.`);
    }
    itemIds.add(selection.itemId);
    canonicalPaths.add(canonical);
  }
}

function assertPublishedCatalogEntry(room, entry) {
  if (
    !isRecord(entry) ||
    entry.key !== room.assetKey ||
    entry.sha256 !== room.sha256 ||
    entry.width !== room.dimensions.width ||
    entry.height !== room.dimensions.height ||
    !Number.isSafeInteger(entry.bytes) ||
    entry.bytes <= 0
  ) {
    throw new Error(`Published room catalog entry mismatch for ${room.logicalPath}.`);
  }
}

/**
 * Schema v1 promotes one selected room to the stable canonical path. Schema v2
 * keeps the parent and extension as separate explicitly whitelisted assets.
 *
 * @param {Record<string, unknown>} assets
 * @param {readonly Record<string, unknown>[]} selections
 */
export function canonicalizeProblemMemoryRoomAssets(assets, selections) {
  const next = { ...(assets || {}) };
  let promoted = 0;
  let removed = 0;

  const v2Selections = (selections || []).filter((selection) =>
    Array.isArray(selection?.publishedRooms),
  );
  if (v2Selections.length && v2Selections.length !== (selections || []).length) {
    throw new Error('Mixed problem-room selection policy schemas are not supported.');
  }
  if (v2Selections.length) {
    validateV2ProblemRoomSelections(v2Selections);
    const publishedRoomPaths = new Set(
      v2Selections.flatMap((selection) => selection.publishedRooms.map((room) => room.logicalPath)),
    );
    const whitelisted = new Set(
      [...publishedRoomPaths].flatMap((logicalPath) => [
        logicalPath,
        logicalPath.replace(/\.webp$/, '.gif'),
        logicalPath.replace(/\.webp$/, '.mp4'),
      ]),
    );
    const managedPrefixes = v2Selections.map((selection) => ({
      canonical: selection.canonicalLogicalPath,
      canonicalStem: selection.canonicalLogicalPath.slice(0, -'.webp'.length),
      nested: `${selection.canonicalLogicalPath.slice(0, -'.webp'.length)}/`,
    }));

    for (const logicalPath of Object.keys(next)) {
      const managed = managedPrefixes.some(
        ({ canonical, canonicalStem, nested }) =>
          logicalPath === canonical ||
          logicalPath === `${canonicalStem}.gif` ||
          logicalPath === `${canonicalStem}.mp4` ||
          logicalPath.startsWith(nested),
      );
      if (managed && !whitelisted.has(logicalPath)) {
        delete next[logicalPath];
        removed += 1;
      }
    }

    for (const selection of v2Selections) {
      for (const room of selection.publishedRooms) {
        const catalogEntry = next[room.logicalPath];
        if (catalogEntry) assertPublishedCatalogEntry(room, catalogEntry);
        const entry =
          room.logicalPath === selection.selectedLogicalPath
            ? selection.selectedCatalogEntry
            : catalogEntry;
        if (!entry) {
          throw new Error(
            `Published problem-room asset is absent from the catalog: ${room.logicalPath}`,
          );
        }
        assertPublishedCatalogEntry(room, entry);
        next[room.logicalPath] = entry;
      }
    }

    return {
      assets: next,
      stats: {
        reviewed: v2Selections.length,
        promoted: 0,
        removed,
        published: publishedRoomPaths.size,
      },
    };
  }

  for (const selection of selections || []) {
    const canonical = selection?.canonicalLogicalPath;
    const selected = selection?.selectedLogicalPath;
    const roomPaths = selection?.roomLogicalPaths;
    if (
      !canonical ||
      !selected ||
      !Array.isArray(roomPaths) ||
      !roomPaths.includes(canonical) ||
      !roomPaths.includes(selected)
    ) {
      throw new Error('Invalid problem-room selection policy entry.');
    }

    const policyEntry = selection.selectedCatalogEntry;
    if (
      policyEntry != null &&
      (typeof policyEntry !== 'object' ||
        typeof policyEntry.key !== 'string' ||
        typeof policyEntry.sha256 !== 'string' ||
        typeof policyEntry.bytes !== 'number')
    ) {
      throw new Error(`Invalid selected catalog entry for ${canonical}.`);
    }
    if (
      policyEntry &&
      selection.selectedAssetKey &&
      policyEntry.key !== selection.selectedAssetKey
    ) {
      throw new Error(`Selected catalog key mismatch for ${canonical}.`);
    }

    const selectedEntry = policyEntry || next[selected] || next[canonical];
    if (!selectedEntry) {
      throw new Error(`Selected problem-room asset is absent from the catalog: ${selected}`);
    }
    if (selected !== canonical && next[selected]) promoted += 1;
    next[canonical] = selectedEntry;

    for (const logical of roomPaths) {
      if (logical === canonical || !(logical in next)) continue;
      delete next[logical];
      removed += 1;
    }
  }

  return {
    assets: next,
    stats: { reviewed: selections?.length || 0, promoted, removed },
  };
}

/**
 * @param {string} logicalPath
 * @param {readonly { canonicalLogicalPath: string, selectedLogicalPath: string }[]} selections
 */
export function sourceLogicalPathForPublishedLogicalPath(logicalPath, selections) {
  const selection = (selections || []).find((entry) => entry?.canonicalLogicalPath === logicalPath);
  if (Array.isArray(selection?.publishedRooms)) return logicalPath;
  return selection?.selectedLogicalPath || logicalPath;
}

export function validateProblemRoomSelectionPolicy(parsed, expectedProblems = 381) {
  if (![1, 2].includes(parsed?.schemaVersion) || !Array.isArray(parsed.selections)) {
    throw new Error('Unsupported problem-room selection policy schema.');
  }
  const expected = parsed?.scope?.problemsAssigned;
  if (expected !== expectedProblems || parsed.selections.length !== expected) {
    throw new Error(
      `Problem-room selection policy must assign all ${expectedProblems} problems; found ${parsed.selections.length}.`,
    );
  }

  if (parsed.schemaVersion === 2) {
    validateV2ProblemRoomSelections(parsed.selections);
    const extensionCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-extended'),
    ).length;
    const parentCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem'),
    ).length;
    const visualCueCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-visual-cue'),
    ).length;
    const googleCount = parsed.selections.filter((selection) =>
      selection.publishedRooms.some((room) => room.roomId === 'problem-google-enhanced'),
    ).length;
    const alternateCount = parsed.selections.reduce(
      (count, selection) =>
        count +
        selection.publishedRooms.filter((room) => room.roomId.startsWith('problem-alternate-'))
          .length,
      0,
    );
    const problemsWithTwoPublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 2,
    ).length;
    const problemsWithThreePublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 3,
    ).length;
    const problemsWithFourPublishedRooms = parsed.selections.filter(
      (selection) => selection.publishedRooms.length === 4,
    ).length;
    const expectedScope = {
      parentRoomsPublished: parentCount,
      extendedRoomsPublished: extensionCount,
      visualCueRoomsPublished: visualCueCount,
      roomsPublished:
        parentCount + extensionCount + visualCueCount + googleCount + alternateCount,
      problemsWithTwoPublishedRooms,
      problemsWithThreePublishedRooms,
      problemsPendingExtendedRoom: parsed.selections.filter((selection) =>
        selection.itemId !== 'prep-arrays-two-sum' &&
        !selection.publishedRooms.some((room) => room.roomId === 'problem-extended') &&
        !retiredRoomPairs.has(`${selection.itemId}/problem-extended`)).length,
      roomlessProblems: parsed.selections.filter(
        (selection) => selection.publishedRooms.length === 0,
      ).length,
      finalComplete: parsed.selections.every((selection) =>
        selection.publishedRooms.length === 0
          ? retiredRoomPairs.has(`${selection.itemId}/problem`) &&
            retiredRoomPairs.has(`${selection.itemId}/problem-extended`)
          : (selection.itemId === 'prep-arrays-two-sum' ||
            selection.publishedRooms.some((room) => room.roomId === 'problem-extended') ||
            retiredRoomPairs.has(`${selection.itemId}/problem-extended`))),
    };
    if (googleCount || Object.hasOwn(parsed.scope || {}, 'googleRoomsPublished')) {
      expectedScope.googleRoomsPublished = googleCount;
      expectedScope.problemsWithFourPublishedRooms = problemsWithFourPublishedRooms;
    }
    if (alternateCount || Object.hasOwn(parsed.scope || {}, 'alternateRoomsPublished')) {
      expectedScope.alternateRoomsPublished = alternateCount;
    }
    for (const [key, value] of Object.entries(expectedScope)) {
      if (parsed.scope?.[key] !== value) {
        throw new Error(`Schema v2 problem-room scope mismatch for ${key}.`);
      }
    }
    return parsed.selections;
  }

  const itemIds = new Set();
  const canonicalPaths = new Set();
  for (const selection of parsed.selections) {
    if (!selection?.itemId || itemIds.has(selection.itemId)) {
      throw new Error(
        `Duplicate or missing problem-room item id: ${selection?.itemId ?? '<missing>'}.`,
      );
    }
    if (!selection?.canonicalLogicalPath || canonicalPaths.has(selection.canonicalLogicalPath)) {
      throw new Error(
        `Duplicate or missing canonical problem-room path: ${selection?.canonicalLogicalPath ?? '<missing>'}.`,
      );
    }
    itemIds.add(selection.itemId);
    canonicalPaths.add(selection.canonicalLogicalPath);
  }
  return parsed.selections;
}

function loadProblemRoomSelections() {
  if (!existsSync(problemRoomSelectionsPath)) {
    throw new Error('Problem-room selection policy is required for asset publishing.');
  }
  const parsed = JSON.parse(readFileSync(problemRoomSelectionsPath, 'utf8'));
  return validateProblemRoomSelectionPolicy(parsed);
}

/**
 * wrangler@4 defaults `r2 object put` to local Miniflare. Production catalog
 * bytes must go to the remote bucket (`--remote`). `-y` skips the R2 Data
 * Catalog confirmation prompt so unattended publish can finish.
 *
 * @param {string} localPath
 * @param {string} r2Key under catalog/ (no bucket prefix)
 */
export function contentTypeForCatalogPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.png') return 'image/png';
  return 'image/webp';
}

export function wranglerPutCommand(localPath, r2Key, env = process.env) {
  const invocation = wranglerBaseInvocation();
  const contentType = contentTypeForCatalogPath(localPath);
  return {
    command: invocation.command,
    args: [
      ...invocation.args,
      'r2',
      'object',
      'put',
      catalogR2Object(r2Key, env),
      `--file=${localPath}`,
      `--content-type=${contentType}`,
      '--remote',
      '-y',
    ],
  };
}

export function wranglerGetCommand(outputPath, r2Key, env = process.env) {
  const invocation = wranglerBaseInvocation();
  // `r2 object get` has no -y/--force (unlike put); wrangler@4 rejects unknown args.
  return {
    command: invocation.command,
    args: [
      ...invocation.args,
      'r2',
      'object',
      'get',
      catalogR2Object(r2Key, env),
      `--file=${outputPath}`,
      '--remote',
    ],
  };
}

function wranglerBaseInvocation() {
  const override = (process.env.WRANGLER_BIN || '').trim();
  if (override) return { command: override, args: [] };
  return { command: 'npx', args: ['--yes', 'wrangler@4'] };
}

function wranglerPathEnv() {
  // wrangler@4 needs Node ≥ 22. Prefer the newest nvm Node ≥22 when present.
  const nvmRoot = path.join(process.env.HOME || '', '.nvm/versions/node');
  if (existsSync(nvmRoot)) {
    const versions = readdirSync(nvmRoot)
      .filter((name) => /^v(2[2-9]|[3-9]\d)\./.test(name))
      .sort()
      .reverse();
    for (const ver of versions) {
      const bin = path.join(nvmRoot, ver, 'bin');
      if (existsSync(path.join(bin, 'node'))) {
        return `${bin}:${process.env.PATH || ''}`;
      }
    }
  }
  return process.env.PATH;
}

/**
 * @param {string} localPath
 * @param {string} r2Key under catalog/
 * @param {{ dryRun: boolean, wranglerCwd: string, skip: boolean }} opts
 */
function uploadObject(localPath, r2Key, opts) {
  const remote = `catalog/${r2Key}`;
  if (opts.skip) {
    return Promise.resolve({ uploaded: false, skipped: true, dryRun: false, key: r2Key });
  }
  if (opts.dryRun) {
    console.log(`[dry-run] put ${remote} <= ${path.relative(repoRoot, localPath)}`);
    return Promise.resolve({ uploaded: false, skipped: false, dryRun: true, key: r2Key });
  }

  const invocation = wranglerPutCommand(localPath, remote);
  return runWrangler(invocation, {
    cwd: opts.wranglerCwd,
    timeoutMs: opts.timeoutMs,
    label: `wrangler r2 put for ${remote}`,
  }).then(() => ({ uploaded: true, skipped: false, dryRun: false, key: r2Key }));
}

function downloadR2Object(outputPath, r2Key, opts) {
  const invocation = wranglerGetCommand(outputPath, r2Key);
  return runWrangler(invocation, {
    cwd: opts.wranglerCwd,
    timeoutMs: opts.timeoutMs,
    label: `wrangler r2 get for catalog/${r2Key}`,
  });
}

function terminateWranglerProcess(child, signal) {
  if (child.pid && process.platform !== 'win32') {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // The process may have exited between the timeout and the signal.
    }
  }
  child.kill(signal);
}

function appendBoundedOutput(current, chunk) {
  const combined = current + String(chunk);
  return combined.length > 65_536 ? combined.slice(-65_536) : combined;
}

function runWrangler(invocation, opts) {
  const timeoutMs = Number(opts.timeoutMs);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new Error(`invalid Wrangler timeout for ${opts.label}`));
  }
  return new Promise((resolve, reject) => {
    const child = spawn(invocation.command, invocation.args, {
      cwd: opts.cwd,
      encoding: 'utf8',
      detached: process.platform !== 'win32',
      shell: false,
      env: { ...process.env, PATH: wranglerPathEnv() },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    let stdout = '';
    let timedOut = false;
    let settled = false;
    let killTimer;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      terminateWranglerProcess(child, 'SIGTERM');
      killTimer = setTimeout(() => terminateWranglerProcess(child, 'SIGKILL'), 5_000);
    }, timeoutMs);
    child.stderr?.on('data', (chunk) => {
      stderr = appendBoundedOutput(stderr, chunk);
    });
    child.stdout?.on('data', (chunk) => {
      stdout = appendBoundedOutput(stdout, chunk);
    });
    child.on('error', (error) => {
      finish(error);
    });
    child.on('close', (status) => {
      if (timedOut) {
        finish(new Error(`${opts.label} timed out after ${timeoutMs}ms`));
        return;
      }
      if (status !== 0) {
        const err = (stderr || stdout || '').trim();
        finish(new Error(`${opts.label} failed: ${err || `exit ${status}`}`));
        return;
      }
      finish();
    });
  });
}

export async function verifyR2OriginInventory(assets, options = {}) {
  const entries = Object.entries(assets || {}).sort(([a], [b]) => a.localeCompare(b));
  const results = new Array(entries.length);
  const scratch = mkdtempSync(path.join(tmpdir(), 'linearbits-r2-proof-'));
  const requestedRetries = Number(options.retries ?? 2);
  const retries = Number.isInteger(requestedRetries)
    ? Math.max(0, Math.min(2, requestedRetries))
    : 2;
  let completed = 0;
  try {
    await mapPool(
      entries,
      Math.max(1, Number(options.concurrency || 4)),
      async ([logical, entry], index) => {
        const outputPath = path.join(scratch, `${index}.bin`);
        try {
          for (let attempt = 0; ; attempt += 1) {
            try {
              await downloadR2Object(outputPath, entry.key, {
                wranglerCwd: options.wranglerCwd || process.cwd(),
                timeoutMs: Number(options.timeoutMs || 60_000),
              });
              break;
            } catch (error) {
              if (attempt >= retries || !isTransientR2ReadError(error)) throw error;
              rmSync(outputPath, { force: true });
              await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
            }
          }
          const bytes = readFileSync(outputPath);
          if (bytes.length !== entry.bytes) {
            throw new Error(`byte mismatch: expected ${entry.bytes}, got ${bytes.length}`);
          }
          const digest = sha256Hex(bytes);
          if (digest !== entry.sha256) {
            throw new Error(`sha256 mismatch: expected ${entry.sha256}, got ${digest}`);
          }
          results[index] = {
            logical,
            key: entry.key,
            ok: true,
            bytes: bytes.length,
            sha256: digest,
          };
        } catch (error) {
          results[index] = { logical, key: entry?.key ?? null, ok: false, error: String(error) };
        } finally {
          rmSync(outputPath, { force: true });
          completed += 1;
          options.onProgress?.(completed, entries.length);
        }
      },
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const failures = results.filter((result) => !result.ok);
  return {
    ok: failures.length === 0,
    count: results.length,
    verified: results.length - failures.length,
    results,
    failures,
  };
}

/**
 * Run async work with a fixed concurrency pool.
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<unknown>} worker
 */
async function mapPool(items, concurrency, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      await worker(items[i], i);
    }
  });
  await Promise.all(runners);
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

/**
 * A read-back worth retrying: our own timeout, or Cloudflare's API answering
 * code 10001 ("We encountered an internal error. Please try again.").
 */
export function isTransientR2ReadError(error) {
  const text = String(error);
  return text.includes('timed out after') || /"code":\s*10001\b/.test(text);
}

async function main(argv = process.argv.slice(2)) {
  checkPinnedBigOCityRelease();
  const manifestOnly = argv.includes('--manifest-only');
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  const replaceManifest = argv.includes('--replace-manifest');
  const onlyPrefix = argv.find((arg) => arg.startsWith('--only-prefix='))?.slice('--only-prefix='.length);
  if (manifestOnly && dryRun) {
    throw new Error('--manifest-only and --dry-run cannot be combined.');
  }
  if (onlyPrefix && (
    !CATALOG_SCAN_ROOTS.some(({ logicalPrefix }) => onlyPrefix === `${logicalPrefix}/`) ||
    manifestOnly || replaceManifest
  )) {
    throw new Error('--only-prefix requires a known scan-root prefix and cannot rewrite manifests.');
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
  const selectedDepthPreviewPaths = new Set(depthPreviewSources.assets.map(({ logicalPath }) => logicalPath));
  const selectedGraphWorkshopPaths = new Set(graphWorkshopSources.assets.map(({ logicalPath }) => logicalPath));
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
  console.log(`==> Proving ${Object.keys(initialAssets).length} catalog objects from ${proofSource}…`);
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
    console.log(`==> Verified ${proofCount} catalog objects under ${onlyPrefix}; full manifest was not rewritten.`);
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
