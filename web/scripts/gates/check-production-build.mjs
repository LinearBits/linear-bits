import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { appChunkCycles } from '../lib/chunk-cycles.mjs';
import { erpShellChunkLeaks } from '../lib/erpShellChunks.mjs';
import { isSiblingMountAttached, resolveSiblingSuites } from '../lib/siblingSuites.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const buildEnv = { ...loadEnv('production', root, 'VITE_'), ...process.env };
const postHogVariables = [
  'VITE_POSTHOG_PROJECT_TOKEN',
  'VITE_POSTHOG_HOST',
  'VITE_POSTHOG_ASSET_HOST',
];
const configuredPostHogVariables = postHogVariables.filter((name) => buildEnv[name]?.trim());
if (configuredPostHogVariables.length > 0 && configuredPostHogVariables.length < 3) {
  throw new Error(
    `PostHog is partially configured. Set all of ${postHogVariables.join(', ')} or none of them.`,
  );
}
if (configuredPostHogVariables.length === 3) {
  for (const name of ['VITE_POSTHOG_HOST', 'VITE_POSTHOG_ASSET_HOST']) {
    let url;
    try {
      url = new URL(buildEnv[name]);
    } catch {
      throw new Error(`${name} must be a valid HTTPS URL.`);
    }
    if (url.protocol !== 'https:') throw new Error(`${name} must use HTTPS.`);
  }
}
const dist = path.join(root, 'dist');
const htmlPath = path.join(dist, 'index.html');
const html = readFileSync(htmlPath, 'utf8');

function filesBelow(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(absolute) : [absolute];
  });
}

const sourceMaps = filesBelow(dist).filter((file) => file.endsWith('.map'));
if (sourceMaps.length > 0) {
  throw new Error(`Production build exposes source maps: ${sourceMaps.join(', ')}`);
}

/**
 * Published room imagery in the homepage and chapter first paints brings the
 * shell to about 27 KiB; since 2026-11-30 it also paints two heroes, the
 * platform's at '/' and Learn's at '/home', which brings it to about 28 KiB.
 * The checks below also enforce route-import boundaries, eager preloads, and
 * critical markers.
 */
const MAX_SHELL_BYTES = 28 * 1024;
const htmlBytes = statSync(htmlPath).size;
if (htmlBytes > MAX_SHELL_BYTES) {
  throw new Error(
    `Production shell is ${htmlBytes} bytes; expected at most ${MAX_SHELL_BYTES / 1024} KiB.`,
  );
}

const MAX_EAGER_MODULEPRELOADS = 8;
const eagerModulePreloads = [...html.matchAll(/<link\b[^>]*\brel=["']modulepreload["'][^>]*>/gi)];
if (eagerModulePreloads.length > MAX_EAGER_MODULEPRELOADS) {
  throw new Error(
    `Production shell contains ${eagerModulePreloads.length} eager modulepreloads; ` +
      `expected at most ${MAX_EAGER_MODULEPRELOADS}.`,
  );
}

if (/"imports"\s*:/.test(html)) {
  throw new Error('Production shell embeds a transitive route-import manifest.');
}

const siblingSuites = resolveSiblingSuites(root);
const memoryLanguageAttached = isSiblingMountAttached(siblingSuites, '@memory');
for (const marker of [
  "s('/learn/memory/grammar')",
  "s('/learn/memory/rooms')",
  "p==='/learn/memory'?x[3]:s('/learn/memory/grammar')?(c.includes(p)?x[8]:x[4])",
  ...(memoryLanguageAttached ? ['ChapterReaderDrawer-'] : []),
  "p==='/plans'||p==='/learn/plans'?x[6]",
  "l('preload',a,'image')",
  "l('preload',",
  ",'fetch')",
  'use-credentials',
  'boot-preload-img',
  'data-boot-preload',
  "fetch(h,{credentials:'include',signal:AbortSignal.timeout(15e3)})",
]) {
  if (!html.includes(marker)) {
    throw new Error(
      `Production shell is missing the critical deep-route preload marker: ${marker}`,
    );
  }
}

const seoRouteShells = JSON.parse(
  readFileSync(path.join(root, 'public/seo-route-shells.json'), 'utf8'),
);
for (const route of ['/learn/memory/grammar/search-and-order']) {
  const { html: routeHtml, imageSrcSet, imageSizes } = seoRouteShells[route] ?? {};
  if (
    typeof imageSrcSet !== 'string' ||
    typeof imageSizes !== 'string' ||
    !routeHtml?.includes(`srcset="${imageSrcSet}" sizes="${imageSizes}" fetchpriority="high"`)
  ) {
    throw new Error(`Production shell is missing the high-priority responsive image for ${route}.`);
  }
}
if (!html.includes("if(a&&!Array.isArray(v))l('preload',a,'image')")) {
  throw new Error('Production shell may preload a second size of a responsive image.');
}
if (
  !html.includes(
    "e.fetchPriority=r==='modulepreload'&&document.documentElement.hasAttribute('data-lcp-image-shell')?'low':'high'",
  )
) {
  throw new Error('Production shell does not prioritize prerendered images over route modules.');
}
const coreStylePos = html.indexOf('data-core-style');
const preloadBootPos = html.indexOf('data-preload-boot');
if (coreStylePos === -1 || preloadBootPos === -1 || preloadBootPos < coreStylePos) {
  throw new Error(
    'Production shell must emit <script data-preload-boot> after <link data-core-style> so route utilities override index.css.',
  );
}

/**
 * Chunks that import each other cannot both be initialised first, so one of them
 * runs its top-level code against the other's uninitialised exports and throws
 * before React mounts — the app serves a blank page while every size, route and
 * budget gate still passes. `check:circular` cannot see this: it reads sources,
 * and the cycle is created by chunk splitting, not by the imports we wrote.
 *
 * Real occurrence: a `codeSplitting` group ranked above `app-initial` pulled
 * modules out of the entry chunk while their dependencies stayed in it, and
 * `STUDIO_TAB_PERSIST = STORAGE_KEYS.STUDIO_TAB` threw on every page load.
 * A cycle is always our own chunking, so it is always a latent boot failure.
 */
const chunkCycles = appChunkCycles(path.join(dist, 'assets'));
const describeCycles = () => chunkCycles.map((cycle) => `  ${cycle.join(' <-> ')}`).join('\n');
if (chunkCycles.length > 0) {
  throw new Error(
    `Production build emits ${chunkCycles.length} cyclic chunk group(s); each one boots into an ` +
      'uninitialised import:\n' +
      describeCycles() +
      '\nRank the offending codeSplitting group below `app-initial` in vite.config.ts, or give it ' +
      'its dependencies, so the edge to the entry chunk runs one way.',
  );
}

const erpShellLeaks = erpShellChunkLeaks(path.join(dist, 'assets'));
if (erpShellLeaks.length > 0) {
  throw new Error(
    `The ERP sidebar, app launcher and ⌘K sync, on every Learn and Jobs page, load ERP module ` +
      `definitions through ${erpShellLeaks.length} import chain(s):\n` +
      erpShellLeaks.map((chain) => `  ${chain.join(' -> ')}`).join('\n') +
      '\nRead linear-erp shell/moduleMenu.ts there, not shell/moduleRegistry.ts or a module.',
  );
}

for (const relative of [
  '.well-known/security.txt',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'llms-full.txt',
  'seo-route-shells.json',
  'seo-redirects.json',
  'software-licenses.txt',
  'dependency-licenses.txt',
]) {
  if (!existsSync(path.join(dist, relative))) {
    throw new Error(`Production build is missing /${relative}.`);
  }
}

const assetsDir = path.join(dist, 'assets');
const assetJsFiles = readdirSync(assetsDir).filter((name) => name.endsWith('.js'));
const inTreeChunks = assetJsFiles.filter((name) => name.startsWith('inTreeModules-'));
const manifestChunkText = (inTreeChunks.length > 0 ? inTreeChunks : assetJsFiles)
  .map((name) => readFileSync(path.join(assetsDir, name), 'utf8'))
  .join('\n');
const missingSiblingManifests = [];
for (const suite of siblingSuites) {
  if (suite.id === 'erp' || !existsSync(suite.modulesDir)) continue;
  for (const domain of readdirSync(suite.modulesDir, { withFileTypes: true })) {
    if (!domain.isDirectory()) continue;
    const domainDir = path.join(suite.modulesDir, domain.name);
    for (const entry of readdirSync(domainDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
      const manifestPath = path.join(domainDir, entry.name, 'module.ts');
      if (!existsSync(manifestPath)) continue;
      const source = readFileSync(manifestPath, 'utf8');
      if (source.includes("'@erp/") || source.includes('"@erp/')) continue;
      const key = `${suite.repo}/web/modules/${domain.name}/${entry.name}/module.ts`;
      if (!manifestChunkText.includes(key)) {
        missingSiblingManifests.push(key);
      }
    }
  }
}
if (missingSiblingManifests.length > 0) {
  throw new Error(
    `Production build dropped attached sibling platform module manifest(s):\n- ${missingSiblingManifests.join('\n- ')}`,
  );
}

console.log(
  `Production build contract: ${htmlBytes} byte shell, ` +
    `${eagerModulePreloads.length} eager modulepreloads, 0 source maps, ` +
    `${chunkCycles.length} cyclic chunk group(s).`,
);
