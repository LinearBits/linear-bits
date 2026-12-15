#!/usr/bin/env node
/**
 * Renders public/og-image.svg to public/og-image.png at 1200x630.
 *
 * The PNG is what ships in the og:image/twitter:image tags: Twitter/X, LinkedIn,
 * Slack and iMessage all drop SVG previews silently, so pointing the tags at the
 * SVG means every share renders with no image at all. The SVG stays the authoring
 * source; run this whenever it changes.
 *
 * Run: npm run build:og-image
 */
import sharp from 'sharp';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const source = join(root, 'public', 'og-image.svg');
const target = join(root, 'public', 'og-image.png');

// Social scrapers skip images over ~1 MB; a palette PNG of this art lands near 80 KiB.
const MAX_BYTES = 512 * 1024;

await sharp(readFileSync(source), { density: 144 })
  .resize(1200, 630, { fit: 'fill' })
  .png({ palette: true, quality: 90, effort: 10 })
  .toFile(target);

const { size } = statSync(target);
if (size > MAX_BYTES) {
  throw new Error(
    `og-image.png is ${(size / 1024).toFixed(0)} KiB; limit is ${MAX_BYTES / 1024} KiB`,
  );
}
console.log(`og-image.png written (${(size / 1024).toFixed(0)} KiB)`);
