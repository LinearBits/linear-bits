#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';
import { buildPublishedRoomMetadata } from './sync-designed-memory-rooms.mjs';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = memoryLanguagePath('catalog/designed');
const generatedRoot = memoryLanguagePath('catalog/generated');
const promotionsPath = path.join(sourceRoot, 'problems/scene-texture-promotions.json');
const selectionsPath = path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json');
const catalogPath = path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json');
const check = process.argv.includes('--check');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const promotions = readJson(promotionsPath);
const policy = readJson(selectionsPath);
const catalog = check ? readJson(catalogPath) : null;
const problemIndex = new Map(readJson(path.join(sourceRoot, 'problems/problems.json')).map((problem) => [problem.id, problem]));
const roomIndex = new Map(readJson(path.join(sourceRoot, 'problems/rooms.json')).map((room) => [room.id, room]));
const assetIndex = readJson(path.join(sourceRoot, 'assets/asset-index.json'));
const extensionIndex = readJson(path.join(sourceRoot, 'problems/room-extensions.json')).rooms;
const cueReviews = readJson(path.join(sourceRoot, 'problems/visual-cue-reviews.json')).reviews;

if (promotions.schemaVersion !== 1 || promotions.rooms?.length !== 29) {
  throw new Error('Expected exactly 29 reviewed Arrays scene-texture promotions.');
}

const selections = new Map(policy.selections.map((selection) => [selection.itemId, selection]));
const seen = new Set();
let changed = 0;

for (const promotion of promotions.rooms) {
  const { itemId, roomId, logicalPath, sourceImagePath, sourceSha256, mnemonic } = promotion;
  if (seen.has(itemId)) throw new Error(`Duplicate promotion: ${itemId}`);
  seen.add(itemId);
  if (!/^problems\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/variants\/room-audit-scene-texture-v\d+\.png$/.test(sourceImagePath) ||
      sourceImagePath.split('/')[3] !== itemId ||
      !/^memory-scenes\/problems\/[a-z0-9/_.-]+\.webp$/.test(logicalPath) ||
      logicalPath.includes('..')) {
    throw new Error(`Invalid promotion path: ${itemId}`);
  }
  const selection = selections.get(itemId);
  const room = selection?.publishedRooms.find((entry) => entry.roomId === roomId);
  if (selection?.courseId !== 'arrays' || selection.selectedRoomId !== roomId ||
      selection.selectedLogicalPath !== logicalPath || room?.logicalPath !== logicalPath) {
    throw new Error(`Promotion does not match the selected Arrays room: ${itemId}`);
  }
  const source = path.join(sourceRoot, sourceImagePath);
  const sourceBytes = readFileSync(source);
  if (sha256(sourceBytes) !== sourceSha256) {
    throw new Error(`Reviewed PNG changed: ${itemId}`);
  }
  const sourceMeta = await sharp(sourceBytes).metadata();
  if (sourceMeta.format !== 'png') throw new Error(`Reviewed image is not PNG: ${itemId}`);
  const webp = await sharp(sourceBytes)
    .flatten({ background: '#ffffff' })
    .resize(1376, 768, { fit: 'cover', position: 'centre' })
    .webp({ quality: 88, effort: 6 })
    .toBuffer();
  const digest = sha256(webp);
  const entry = {
    key: `${logicalPath.slice(0, -5)}.${digest.slice(0, 12)}.webp`,
    sha256: digest,
    bytes: webp.length,
    width: 1376,
    height: 768,
  };
  const target = path.join(generatedRoot, logicalPath);
  const current = existsSync(target) ? readFileSync(target) : null;
  const canonicalRoom = roomIndex.get(itemId);
  const metadata = buildPublishedRoomMetadata(
    problemIndex.get(itemId), canonicalRoom, assetIndex, extensionIndex[itemId], room.role,
  );
  if (typeof mnemonic !== 'string' || !mnemonic.trim()) {
    throw new Error(`Reviewed room needs an exact-example mnemonic: ${itemId}`);
  }
  metadata.mnemonic = mnemonic;
  if (room.role === 'extension') {
    metadata.enrichment = roomId === 'problem-visual-cue'
      ? (cueReviews[itemId]?.replacement ?? cueReviews[itemId])?.metadata?.enrichment
      : canonicalRoom.oddity;
  }
  const selectionCurrent = room.assetKey === entry.key && room.sha256 === digest &&
    room.sourceImagePath === sourceImagePath && selection.selectedAssetKey === entry.key &&
    selection.selectedCatalogEntry.sha256 === digest &&
    JSON.stringify(room.metadata) === JSON.stringify(metadata);
  if (check) {
    if (!current?.equals(webp) || !selectionCurrent ||
        catalog.assets[logicalPath]?.sha256 !== digest) {
      throw new Error(`Reviewed room promotion is stale: ${itemId}`);
    }
    continue;
  }
  if (!current?.equals(webp)) {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, webp);
    changed++;
  }
  room.assetKey = entry.key;
  room.sha256 = digest;
  room.dimensions = { width: 1376, height: 768 };
  room.sourceImagePath = sourceImagePath;
  room.metadata = metadata;
  selection.selectedAssetKey = entry.key;
  selection.selectedCatalogEntry = entry;
}

if (!check) {
  policy.reviewedAt = promotions.reviewedAt;
  writeFileSync(selectionsPath, `${JSON.stringify(policy, null, 2)}\n`);
  console.log(`Promoted ${promotions.rooms.length} reviewed Arrays paintings (${changed} rendered WebPs changed).`);
  console.log('Run npm run assets:manifest, then npm run check:reviewed-room-images.');
} else {
  console.log(`All ${promotions.rooms.length} reviewed Arrays paintings match the selected rooms and catalog.`);
}
