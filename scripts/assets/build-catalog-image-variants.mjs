#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../../web/scripts/lib/memoryLanguage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(root, 'web/package.json'));
const sharp = require('sharp');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const output = memoryLanguagePath('catalog/generated/image-variants');
const indexPath = path.join(
  root,
  'node_modules/@linearbits/shared/dist/assets/catalog-image-variants.json',
);
const sources = JSON.parse(
  readFileSync(memoryLanguagePath('catalog/designed/depth-room-preview-sources.json')),
).assets;
const catalog = JSON.parse(
  readFileSync(
    path.join(root, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json'),
  ),
).assets;
const check = process.argv.includes('--check');
const previous = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath)).assets : {};
const rows = {};
let originalBytes = 0;
let variantBytes = 0;
mkdirSync(output, { recursive: true });
for (const source of sources) {
  const entry = catalog[source.logicalPath];
  if (!entry || entry.sha256 !== source.sha256)
    throw new Error(`Catalog source mismatch: ${source.logicalPath}`);
  const input = readFileSync(memoryLanguagePath(source.sourcePath));
  if (digest(input) !== source.sha256)
    throw new Error(`Source checksum mismatch: ${source.sourcePath}`);
  const metadata = await sharp(input).metadata();
  if (metadata.pages > 1 || metadata.orientation > 1)
    throw new Error(`Unsupported source: ${source.sourcePath}`);
  const variants = [];
  for (const width of [...new Set([320, 800, 1280, metadata.width])].sort((a, b) => a - b)) {
    if (width > metadata.width) continue;
    const file = `${source.sha256.slice(0, 12)}.w${width}.webp`;
    const target = path.join(output, file);
    let bytes;
    const previousHash = previous[source.sha256.slice(0, 12)]?.[1].find(
      ([size]) => size === width,
    )?.[1];
    const reusable =
      previousHash &&
      existsSync(target) &&
      digest(readFileSync(target)).slice(0, 12) === previousHash;
    if (check || reusable) {
      if (!existsSync(target)) throw new Error(`Missing derivative; run generator first: ${file}`);
      bytes = readFileSync(target);
      const actual = await sharp(bytes).metadata();
      if (
        actual.format !== 'webp' ||
        actual.width !== width ||
        Math.abs(actual.height - (metadata.height * width) / metadata.width) > 1
      ) {
        throw new Error(`Invalid derivative dimensions: ${file}`);
      }
    } else {
      bytes = await sharp(input)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 86, effort: 6 })
        .toBuffer();
    }
    if (bytes.length >= input.length) continue;
    if (!check) writeFileSync(target, bytes);
    variants.push([width, digest(bytes).slice(0, 12)]);
    variantBytes += bytes.length;
  }
  const key = source.sha256.slice(0, 12);
  const row = [metadata.width, variants];
  if (rows[key] && JSON.stringify(rows[key]) !== JSON.stringify(row))
    throw new Error(`Source hash collision: ${key}`);
  rows[key] = row;
  originalBytes += input.length;
}
const body = `${JSON.stringify({ schemaVersion: 1, assets: Object.fromEntries(Object.entries(rows).sort()) })}\n`;
if (check) {
  if (readFileSync(indexPath, 'utf8') !== body)
    throw new Error('Variant index is stale or derivative bytes changed.');
} else writeFileSync(indexPath, body);
console.log(JSON.stringify({ sources: sources.length, originalBytes, variantBytes, check }));
