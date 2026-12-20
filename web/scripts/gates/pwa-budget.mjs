#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_PRECACHE_BYTES, MAX_PRECACHE_FILES } from '../lib/pwaBudget.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const swPath = join(dist, 'sw.js');

if (!existsSync(swPath)) {
  console.error('check:pwa-budget: dist/sw.js is missing; run npm run build first');
  process.exit(1);
}

const source = readFileSync(swPath, 'utf8');
const urls = [
  ...new Set([...source.matchAll(/url:"([^"]+)"/g)].flatMap((match) => match[1] ?? [])),
];
const missing = urls.filter((url) => !existsSync(join(dist, url)));
const totalBytes = urls.reduce((sum, url) => {
  const path = join(dist, url);
  return sum + (existsSync(path) ? statSync(path).size : 0);
}, 0);
const required = ['index.html', 'manifest.webmanifest'];
const absentRequired = required.filter((url) => !urls.includes(url));
const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');
const initialAssets = [...indexHtml.matchAll(/<(?:script|link|img|source)\b[^>]*>/g)]
  .filter(([tag]) => !/rel="apple-touch-icon"/.test(tag))
  .flatMap(([tag]) =>
    [...tag.matchAll(/(?:^|\s)(?:src|href|srcset)="\/(assets\/[^"]+)"/g)].map((match) => match[1]),
  )
  // This picture fallback uses the public-media runtime cache when loaded.
  .filter((url) => url !== 'assets/landing/two-sum-sorted-room-800.webp');
const absentInitialAssets = initialAssets.filter((url) => !urls.includes(url));
const unresolvedPublicUrl = indexHtml.includes('__LINEAR_LEARN_PUBLIC_URL__');

// Critical-route CSS must be applied as stylesheets with cors credentials that
// match Vite's runtime fetch. Preload-only never paints, and missing
// crossOrigin makes Chrome discard the link.
const criticalCssBootstrapOk =
  indexHtml.includes("l('stylesheet',h)") && indexHtml.includes("else e.crossOrigin='anonymous'");
// Cold gallery must resolve to a preload group containing learn-studio.css —
// otherwise rail + cards collapse. The bootstrap serializes groups as compact
// arrays to keep the production shell below 27 KiB, so assert its public seam
// rather than coupling this gate to an internal object shape.
const studioHasLearnStudioCss =
  indexHtml.includes("s('/learn/studio')") && /learn-studio-[^/"']+\.css/.test(indexHtml);

if (
  missing.length ||
  absentRequired.length ||
  absentInitialAssets.length ||
  unresolvedPublicUrl ||
  !criticalCssBootstrapOk ||
  !studioHasLearnStudioCss ||
  totalBytes > MAX_PRECACHE_BYTES ||
  urls.length > MAX_PRECACHE_FILES
) {
  console.error('check:pwa-budget: failures:\n');
  if (totalBytes > MAX_PRECACHE_BYTES) {
    console.error(
      `  precache ${(totalBytes / 1024 / 1024).toFixed(2)} MiB exceeds ${(MAX_PRECACHE_BYTES / 1024 / 1024).toFixed(2)} MiB`,
    );
  }
  if (urls.length > MAX_PRECACHE_FILES)
    console.error(`  precache uses ${urls.length} files; limit is ${MAX_PRECACHE_FILES}`);
  if (missing.length) console.error(`  missing files: ${missing.join(', ')}`);
  if (absentRequired.length)
    console.error(`  required entries absent: ${absentRequired.join(', ')}`);
  if (absentInitialAssets.length)
    console.error(`  initial assets absent: ${absentInitialAssets.join(', ')}`);
  if (unresolvedPublicUrl) console.error('  canonical public URL token was not resolved');
  if (!criticalCssBootstrapOk) {
    console.error('  critical CSS bootstrap must inject stylesheets with crossOrigin=anonymous');
  }
  if (!studioHasLearnStudioCss) {
    console.error('  /learn/studio critical CSS must include learn-studio-*.css');
  }
  process.exit(1);
}

console.log('check:pwa-budget: ok');
console.log(`  precache: ${urls.length} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MiB`);
