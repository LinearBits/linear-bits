import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIVATE_PUBLIC_ASSET_PATHS } from '../productionPublicAssets.mts';
import { isSiblingMountAttached, resolveSiblingSuites } from '../lib/siblingSuites.mjs';
import { withoutMemoryLanguageUrls } from '../lib/memoryLanguageSitemap.mjs';

const web = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const dist = join(web, 'dist');
if (!existsSync(dist)) throw new Error('Production output does not exist.');
// A detached build serves stubs at the Memory Language routes, so its sitemap
// must not list them.
const sitemap = join(dist, 'sitemap.xml');
if (!isSiblingMountAttached(resolveSiblingSuites(web), '@memory') && existsSync(sitemap)) {
  const listed = readFileSync(sitemap, 'utf8');
  const stripped = withoutMemoryLanguageUrls(listed);
  if (process.argv.includes('--verify') && stripped !== listed)
    throw new Error('Detached build sitemap lists Memory Language pages.');
  writeFileSync(sitemap, stripped);
}
for (const relative of PRIVATE_PUBLIC_ASSET_PATHS) {
  const file = join(dist, relative);
  if (!existsSync(file)) continue;
  if (process.argv.includes('--verify'))
    throw new Error(`Private Memory Language artifact in public build: ${relative}`);
  rmSync(file, { recursive: true, force: true });
}
if (process.argv.includes('--verify')) {
  const assets = join(dist, 'assets');
  for (const name of readdirSync(assets)) {
    if (!name.endsWith('.js')) continue;
    const code = readFileSync(join(assets, name), 'utf8');
    for (const marker of [
      'memory-room-grammar-v3-human-inference.md',
      '/downloads/memory-language-book.pdf',
      'Authoring limits:',
    ]) {
      if (code.includes(marker))
        throw new Error(`Private Memory Language source referenced by ${name}`);
    }
  }
}
console.log('Private Memory Language downloads absent from public build.');
