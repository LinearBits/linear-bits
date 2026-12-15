/**
 * Generate PNG app icons from favicon.svg for PWA installability.
 *
 * Usage:  npm run generate-pwa-icons
 *
 * Outputs (committed to repo so Railway/Docker builds don't need sharp):
 *   public/assets/favicon.png         32×32   browser favicon
 *   public/assets/favicon-192.png    192×192  Android home-screen
 *   public/assets/apple-touch-icon.png 512×512 iOS home-screen / OG image
 *   public/apple-touch-icon.png        180×180 the root URL iOS and crawlers probe
 *                                              without reading any <link>
 */

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const src = join(root, 'public', 'favicon.svg');
const assetsDir = join(root, 'public', 'assets');
const publicDir = join(root, 'public');

const icons = [
  { name: 'favicon.png', size: 32, dir: assetsDir },
  { name: 'favicon-192.png', size: 192, dir: assetsDir },
  { name: 'apple-touch-icon.png', size: 512, dir: assetsDir },
  // Safari and link-preview bots request /apple-touch-icon.png at the root
  // whatever the page links; it 404ed on every visit.
  { name: 'apple-touch-icon.png', size: 180, dir: publicDir },
];

const missing = icons.filter(({ name, dir }) => !existsSync(join(dir, name)));
if (missing.length === 0) {
  console.log('PWA icons already present — skipping generation.');
  process.exit(0);
}

if (!existsSync(src)) {
  console.error(`Missing source icon: ${src}`);
  process.exit(1);
}

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch (err) {
  console.error(
    'sharp is required to generate missing PWA icons. Install it or commit the PNG outputs under public/assets/.',
  );
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

mkdirSync(assetsDir, { recursive: true });

const names = new Set();
for (const icon of icons) {
  const output = join(icon.dir, icon.name);
  if (names.has(output)) {
    console.error(`Duplicate icon output: ${output}`);
    process.exit(1);
  }
  if (!Number.isInteger(icon.size) || icon.size <= 0) {
    console.error(`Invalid icon size for ${icon.name}: ${icon.size}`);
    process.exit(1);
  }
  names.add(output);
}

await Promise.all(
  missing.map(({ name, size, dir }) =>
    sharp(src)
      .resize(size, size)
      .png()
      .toFile(join(dir, name))
      .then(() => console.log(`  ✓ ${name} (${size}×${size})`)),
  ),
);

console.log('PWA icons generated.');
