#!/usr/bin/env node
/**
 * Renders every raster brand icon from public/brand-mark.svg — the one Sampled
 * Line mark that `src/shell/EagleMark.tsx` draws in the header, the footer,
 * onboarding and the mobile shell.
 *
 * Before this existed the icon family drifted three ways: the tab/PWA icons
 * carried an unrelated "A" glyph, and `LOGO_PATH` (the schema.org Organization
 * logo, i.e. the mark Google may print beside the brand) was a headshot photo.
 * Keep the SVG as the only authoring source and re-run this whenever it changes.
 *
 * Run: npm run build:brand-icons
 */
import sharp from 'sharp';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const source = readFileSync(join(root, 'public', 'brand-mark.svg'));

/** `density` is what gives sharp a crisp raster: the SVG viewBox is only 64px. */
const render = (size) => sharp(source, { density: 384 }).resize(size, size, { fit: 'contain' });

const PNG_TARGETS = [
  ['public/assets/favicon.png', 32],
  ['public/assets/favicon-192.png', 192],
  ['public/assets/apple-touch-icon.png', 512],
  // The root URL Safari and link-preview bots request whatever the page links.
  ['public/apple-touch-icon.png', 180],
  ['public/assets/logo-icon.png', 512],
];

for (const [path, size] of PNG_TARGETS) {
  await render(size).png({ compressionLevel: 9 }).toFile(join(root, path));
}

// schema.org Organization logo — referenced by LOGO_PATH in src/lib/seo/site.ts.
await render(256).webp({ quality: 92 }).toFile(join(root, 'public/assets/logo-icon-256.webp'));

// Browsers still probe /favicon.ico even when <link rel="icon"> declares an SVG.
// A single-entry ICO wrapping a 32px PNG is the smallest thing every one of them
// accepts; sharp has no .ico encoder, so write the 22-byte header by hand.
const ico32 = await render(32).png({ compressionLevel: 9 }).toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // one image
header.writeUInt8(32, 6); // width
header.writeUInt8(32, 7); // height
header.writeUInt8(0, 8); // palette colours (0 = truecolour)
header.writeUInt8(0, 9); // reserved
header.writeUInt16LE(1, 10); // colour planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(ico32.length, 14);
header.writeUInt32LE(22, 18); // offset of the PNG payload
writeFileSync(join(root, 'public/favicon.ico'), Buffer.concat([header, ico32]));

// favicon.svg is the mark served verbatim; keep it byte-identical to the source.
writeFileSync(join(root, 'public/favicon.svg'), source);

for (const path of [
  ...PNG_TARGETS.map(([target]) => target),
  'public/assets/logo-icon-256.webp',
  'public/favicon.ico',
  'public/favicon.svg',
]) {
  const { size } = statSync(join(root, path));
  console.log(`${relative(root, join(root, path))} — ${(size / 1024).toFixed(1)} KiB`);
}
