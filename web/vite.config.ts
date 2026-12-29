import { defineConfig, loadEnv, type Plugin, type UserConfig } from 'vite';
import { minify } from 'rolldown/utils';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';
import { cpSync, createReadStream, existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { paidIncidentsPlugin } from './scripts/vitePaidIncidents.mts';
import { softwareLicensesPlugin } from './scripts/viteSoftwareLicenses.mts';
import { catalogProxyPlugin } from './scripts/viteCatalogProxy.mts';
import { createErpSuiteViteHelpers } from './scripts/viteErpSuites.mts';
import {
  isSiblingMountAttached,
  missingSuiteDirs,
  resolveSiblingSuite,
  resolveSiblingSuites,
  suiteMountFor,
} from './scripts/lib/siblingSuites.mjs';
import { codeRunnerDisabled } from './scripts/productionServer.mjs';
import { articleCoverUploadPlugin } from './scripts/viteArticleCoverUpload.mts';
import { localCodeRunnerPlugin } from './scripts/viteLocalCodeRunner.mts';
import {
  codeRunnerProxyPlugin,
  loadPistonLinodeState,
  shouldEnableCodeRunnerProxy,
} from './scripts/viteCodeRunnerProxy.mts';
import { preloadImageUrl } from './scripts/criticalRoutePreload.mjs';
import {
  isPwaHashedMedia,
  isPwaLazyAsset,
  isPwaPublicMedia,
  isPwaSpaNavigation,
} from './scripts/pwaNavigation.mts';
import { viteCacheDir } from './scripts/viteCacheDir.mts';
import { viteFsDeny } from './scripts/viteFsDeny.mts';
import { PRIVATE_PUBLIC_ASSET_PATHS } from './scripts/productionPublicAssets.mts';
import { memoryLanguagePath } from './scripts/lib/memoryLanguage.mjs';
import { MAX_PRECACHE_BYTES, MAX_PRECACHE_FILES } from './scripts/lib/pwaBudget.mjs';
import {
  resolveSiblingCoursesDir,
  resolveSiblingEncyclopediaDir,
} from '../scripts/lib/siblingCourses.mjs';
import {
  deploymentSeoAssets,
  publicBuildOrigin,
  renderDeploymentHead,
} from './scripts/webDeployment.mts';
import { siteOperator } from './src/lib/seo/site.ts';
import { REFERENCE_LEARN_PROXY_HOSTS } from '@linearbits/shared/api/referenceHosts';
import { seoGraph } from './src/lib/seo/structuredData.ts';
import { MEMORY_LANGUAGE_CORE_CHAPTER_IDS } from './src/lib/memory/memoryLanguageCoreChapterIds.ts';
// Deliberately a relative path and not the package's `public-build-boundary`
// export: Vite externalises a bare specifier when it bundles this config, and
// Node then refuses the file with ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING
// because it is TypeScript under node_modules. A relative import is inlined and
// transpiled with the config instead.
//
// This assumes npm hoisted the package to the repo root, which it does for both
// dependency modes on a clean install. If a stale tree nests it under
// linear-learn instead, `rm -rf node_modules/@linear-anim
// web/node_modules/@linear-anim && npm install` restores the layout.
import { publicAnimationContentBoundary } from '../packages/anim-animations/src/publicBuildBoundary.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
// Vite serves and rewrites dynamic imports via the realpath, so a package that
// resolves outside `linear-pad` (a --local symlink into the sibling repo) needs
// both its link path and its realpath allowlisted or prep/imported chunks 403.
const resolveExisting = (candidate: string) => {
  try {
    return realpathSync(candidate);
  } catch {
    return candidate;
  }
};
/**
 * Locate an animation package, which is consumed in two dependency modes (see
 * scripts/anim-dependency-source.mjs) that npm installs to different places:
 * registry mode hoists real directories to the repo root, while an in-repo
 * file dependency may nest a symlink under linear-learn. Probe
 * nested-first, matching Node's own resolution order.
 *
 * Resolving through node_modules keeps the image independent of a sibling checkout.
 */
const ANIM_PACKAGE_DIRS: Record<string, string> = {
  runtime: 'anim-runtime',
  animations: 'anim-animations',
};
const animPackage = (pkg: string) => {
  const local = path.resolve(here, '../packages', ANIM_PACKAGE_DIRS[pkg] ?? pkg);
  if (existsSync(local)) return local;
  const nested = path.join(here, 'node_modules/@linear-anim', pkg);
  const hoisted = path.resolve(here, '../node_modules/@linear-anim', pkg);
  return existsSync(nested) ? nested : hoisted;
};
const ANIM_RUNTIME_SRC = path.join(animPackage('runtime'), 'src');
const ANIM_ANIMATIONS_SRC = path.join(animPackage('animations'), 'src');
// tsconfig.node.json has no `target`, so it typechecks this file as ES5: no Set
// spread, no flatMap, no Array.prototype.includes.
const siblingOrInstalled = (siblingRel: string, pkgName: string, distSubpath = 'dist') => {
  const sibling = path.resolve(here, siblingRel);
  if (existsSync(sibling)) return sibling;
  const nested = path.join(here, 'node_modules', pkgName, distSubpath);
  const hoisted = path.resolve(here, '../node_modules', pkgName, distSubpath);
  return existsSync(nested) ? nested : hoisted;
};
const SHARED_ROOT = siblingOrInstalled('../packages/shared/src', '@linearbits/shared');
const REALTIME_ROOT = siblingOrInstalled('../packages/realtime/src', '@linearbits/realtime');
const SDK_ROOT = siblingOrInstalled('../packages/sdk/src', '@linearbits/sdk');
// SDK_ROOT is the SDK's `src` (sibling checkout) or its built `dist` (installed package).
const sdkEntry = (rel: string) =>
  path.join(SDK_ROOT, rel + (SDK_ROOT.endsWith('src') ? '.ts' : '.js'));
// Course tooling ships as plain ESM next to `src`/`dist` in the package's `course/` directory.
const sdkCourseTool = (name: string) => path.join(SDK_ROOT, '..', 'course', name + '.mjs');
const EXT_ANIMATION_HUB_ROOT = siblingOrInstalled(
  '../extensions/animation-hub/src',
  '@linearbits/ext-animation-hub',
  'src',
);
const DESIGN_ROOT = siblingOrInstalled('../packages/design/src', '@linearbits/design');
// Sibling suites (ERP and Jobs) mount from scripts/lib/siblingSuites.mjs.
const SIBLING_SUITES = resolveSiblingSuites(here);
const SUITE_ALIASES: Record<string, string> = {};
SIBLING_SUITES.forEach((suite) => {
  suite.mounts.forEach((mount) => {
    SUITE_ALIASES[mount.alias] = mount.root;
  });
});
const ERP_MODULES_DIR = resolveSiblingSuite(here, 'erp').modulesDir;
// The reader and the Memory House preload from the memory-language checkout;
// a detached build mounts stubs and has no reader chunk to warm.
const MEMORY_LANGUAGE_ATTACHED = isSiblingMountAttached(SIBLING_SUITES, '@memory');
const ANIM_FS_ALLOW: string[] = [];
['runtime', 'animations'].forEach((pkg) => {
  const linked = animPackage(pkg);
  [linked, resolveExisting(linked)].forEach((entry) => {
    if (ANIM_FS_ALLOW.indexOf(entry) === -1) ANIM_FS_ALLOW.push(entry);
  });
});
SIBLING_SUITES.map((suite) => suite.repoRoot).forEach((sib) => {
  if (existsSync(sib)) {
    [sib, resolveExisting(sib)].forEach((entry) => {
      if (ANIM_FS_ALLOW.indexOf(entry) === -1) ANIM_FS_ALLOW.push(entry);
    });
  }
});
[resolveSiblingCoursesDir(repoRoot), resolveSiblingEncyclopediaDir(repoRoot)].forEach((sib) => {
  if (sib && existsSync(sib)) {
    [sib, resolveExisting(sib)].forEach((entry) => {
      if (ANIM_FS_ALLOW.indexOf(entry) === -1) ANIM_FS_ALLOW.push(entry);
    });
  }
});
const animSrc = (target: string) => resolveExisting(target);
const DEFAULT_DEV_PORT = 4321;
const MAX_PORT = 65535;

const parsePort = (value: string | undefined) => {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port <= MAX_PORT ? port : DEFAULT_DEV_PORT;
};

/**
 * Vite's CLI `--port` overrides `server.port` after this config runs, and it
 * does not set `PORT`. Two Learn servers (the app on 4321 and another on a
 * side port) otherwise share `node_modules/.vite` and rewrite each other's
 * prebundle. The page then keeps an old `react.js?v=` while `@xyflow/react`
 * loads the new one, and the canvas dies with
 * `Cannot read properties of null (reading 'useRef')`.
 */
const listenPortFromArgv = (fallback: number) => {
  const argv = (globalThis as { process?: { argv?: string[] } }).process?.argv ?? [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--port' || arg === '-p') return parsePort(argv[i + 1]);
    if (arg.indexOf('--port=') === 0) return parsePort(arg.slice('--port='.length));
  }
  return fallback;
};

const isEnabled = (value: string | undefined) => value === '1' || value === 'true';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Normalize third-party factories before Vite's recursive PluginOption union
// reaches the config boundary and exceeds TypeScript's comparison depth.
const definePlugins = (plugins: Plugin[]): Plugin[] => plugins;

/** Grammar packs that languageExtension.ts loads one at a time, so each gets a chunk. */
const EDITOR_GRAMMAR_PACKS = ['go', 'javascript', 'python', 'java'] as const;

export default defineConfig(({ command, mode }): UserConfig => {
  // Merge process.env with Vite .env* so .env.local applies without a shell export.
  // Linode state.env fills CODE_RUNNER_* when present; .env.local still wins.
  const envDir =
    (
      globalThis as { process?: { env?: Record<string, string | undefined> } }
    ).process?.env?.LINEAR_LEARN_VITE_ENV_DIR?.trim() || here;
  const fileEnv = loadEnv(mode, envDir, '');
  const env = {
    ...((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ??
      {}),
    ...(codeRunnerDisabled(fileEnv) ? {} : loadPistonLinodeState(repoRoot)),
    ...fileEnv,
  };

  if (command === 'build') {
    SIBLING_SUITES.forEach((suite) => {
      if (!isEnabled(env[suite.requireEnv])) return;
      const missing = missingSuiteDirs(suite);
      if (missing.length > 0) {
        throw new Error(
          `Production builds require the staged ${suite.repo} source: ${missing.join(', ')}`,
        );
      }
    });
    if (
      isEnabled(env.LINEARBITS_REQUIRE_COURSES_SOURCE) &&
      !resolveSiblingCoursesDir(repoRoot, env)
    ) {
      throw new Error('Production builds require the staged linear-courses source.');
    }
    if (
      isEnabled(env.LINEARBITS_REQUIRE_ENCYCLOPEDIA_SOURCE) &&
      !resolveSiblingEncyclopediaDir(repoRoot, env)
    ) {
      throw new Error('Production builds require the staged linear-encyclopedia source.');
    }
  }

  const devPort = parsePort(env.PORT);
  const optimizeCachePort = listenPortFromArgv(devPort);
  // Catalog objects are same-origin `/catalog/…` unless authoring against a
  // local assets server (`VITE_ASSETS_URL=http://localhost:4390`).
  const configuredAssetsUrl = (env.VITE_ASSETS_URL?.trim() || '').replace(/\/+$/, '');
  const sameOriginCatalog =
    !configuredAssetsUrl || configuredAssetsUrl === 'https://assets.linearbits.com';
  const assetsUrl = sameOriginCatalog ? '' : configuredAssetsUrl;
  const publicAppUrl = publicBuildOrigin(
    env.VITE_PUBLIC_APP_URL,
    `http://localhost:${optimizeCachePort}`,
  );
  const configuredApiServerUrl = env.VITE_API_SERVER_URL?.trim()?.replace(/\/+$/, '');
  const useSameOriginApi = env.VITE_API_SERVER_URL?.trim() === '/';
  const companionApi =
    configuredApiServerUrl &&
    /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(configuredApiServerUrl)
      ? configuredApiServerUrl
      : undefined;
  const operator = siteOperator(publicAppUrl, env.VITE_PUBLIC_OPERATOR);
  const analyze = isEnabled(env.ANALYZE);
  const runnerEnabled = !codeRunnerDisabled(env);
  const localCodeRunner = runnerEnabled && isEnabled(env.VITE_LOCAL_CODE_RUNNER);
  // Prefer the macOS sandbox when enabled; otherwise proxy to CODE_RUNNER_URL
  // (Linode / production Piston) the same way productionServer.mjs does.
  // Skip under Vitest — it merges this config and must not bind the live proxy.
  const remoteCodeRunner = runnerEnabled && !env.VITEST && shouldEnableCodeRunnerProxy(env);
  // Hashed catalog objects under /catalog/… — immutable CacheFirst (scene art).
  // Match the path on any origin: Learn serves `/catalog` on this host.
  // Video is deliberately absent: a <video> element asks for byte ranges, and a
  // CacheFirst route with no range support answers every one with the whole
  // file at 200, which Safari will not play. Catalog .mp4 goes to the network,
  // where the assets Worker answers 206.
  const catalogAssetsPattern = new RegExp(
    `${assetsUrl ? `^${escapeRegExp(assetsUrl)}` : '^https?://[^/?#]+'}/catalog/[^?#]*\\.(?:png|jpg|jpeg|svg|webp|avif)$`,
  );
  const pwaBuildOutputText = new Map<string, string>();
  const erpSuiteHelpers = createErpSuiteViteHelpers(
    path.join(here, 'src/modules'),
    env.VITEST ? undefined : env.VITE_ERP_SUITES,
    existsSync(ERP_MODULES_DIR) ? ERP_MODULES_DIR : path.join(here, 'src/modules'),
    SIBLING_SUITES.filter((suite) => suite.id !== 'erp').map((suite) => suite.modulesDir),
  );

  return {
    envDir,
    // Learn hides the Memory Language entry points when the build mounts stubs.
    // Vitest leaves it to the env, so tests can stub either build.
    define: env.VITEST
      ? {}
      : {
          'import.meta.env.VITE_MEMORY_LANGUAGE_ATTACHED': JSON.stringify(
            String(MEMORY_LANGUAGE_ATTACHED),
          ),
        },
    // One optimizer directory per dev server. See listenPortFromArgv and viteCacheDir.
    cacheDir: viteCacheDir(here, optimizeCachePort, process.argv),
    plugins: definePlugins([
      softwareLicensesPlugin(repoRoot, SIBLING_SUITES),
      paidIncidentsPlugin(),
      {
        name: 'linearbits-sibling-host-deps',
        enforce: 'pre',
        resolveId(source, importer, options) {
          if (!importer) return null;
          const cleanImporter = importer.split('?')[0];
          if (cleanImporter.startsWith(repoRoot + path.sep)) return null;
          if (
            source.startsWith('.') ||
            source.startsWith('/') ||
            source.startsWith('\0') ||
            source.startsWith('virtual:') ||
            source.startsWith('node:') ||
            source.startsWith('@/') ||
            source === '@admin' ||
            source.startsWith('@admin/') ||
            suiteMountFor(SIBLING_SUITES, source) !== null ||
            source.startsWith('@ext-') ||
            source === '@linearbits/sdk' ||
            source.startsWith('@linearbits/sdk/') ||
            source === '@linearbits/shared' ||
            source.startsWith('@linearbits/shared/') ||
            source === '@linearbits/realtime' ||
            source.startsWith('@linearbits/realtime/') ||
            source === '@linearbits/runtime' ||
            source.startsWith('@linearbits/runtime/') ||
            source.startsWith('@linear-anim/')
          ) {
            return null;
          }
          return this.resolve(source, path.join(here, 'package.json'), {
            ...options,
            skipSelf: true,
          });
        },
      },
      {
        name: 'private-memory-language-2026-10-24',
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
            if (
              pathname === '/downloads/memory-language-book.pdf' ||
              pathname === '/downloads/memory-language-book.json' ||
              pathname === '/downloads/memory-language-book-cover.webp' ||
              pathname.startsWith('/downloads/memory-language-diagrams/')
            ) {
              response.statusCode = 404;
              response.end('Not found.');
              return;
            }
            next();
          });
        },
      },
      {
        // Depth-room preview paintings live in ../linear-memory-language. Production serves
        // their catalog CDN copies; the dev server reads the originals from there.
        name: 'memory-language-scene-previews',
        configureServer(server) {
          const previews = memoryLanguagePath('assets', 'memory-scene-previews');
          server.middlewares.use('/assets/memory-scene-previews/', (request, response, next) => {
            const name = new URL(request.url ?? '/', 'http://localhost').pathname.slice(1);
            const file = path.join(previews, name);
            if (!/^[a-z0-9][a-z0-9.-]*\.png$/.test(name) || !existsSync(file)) return next();
            response.setHeader('Content-Type', 'image/png');
            createReadStream(file).pipe(response);
          });
        },
      },
      publicAnimationContentBoundary() as unknown as Plugin,
      erpSuiteHelpers.bundlePlugin(),
      deploymentSeoAssets(path.join(here, 'public'), publicAppUrl, env.VITE_PUBLIC_OPERATOR),
      {
        name: 'linear-learn-public-url',
        transformIndexHtml(html: string) {
          // The site-wide JSON-LD is built from src/lib/seo rather than written
          // out in index.html, so the first-paint graph and the per-route graph
          // the SPA swaps in describe the same entities with the same @ids.
          let next = renderDeploymentHead(html, publicAppUrl, env).replace(
            '__LINEAR_LEARN_SITE_JSONLD__',
            () => JSON.stringify(seoGraph(publicAppUrl, [], operator)).replace(/</g, '\\u003C'),
          );
          if (sameOriginCatalog) {
            next = next
              .replace(
                /\s*<link rel="preconnect" href="__LINEAR_LEARN_ASSETS_URL__" crossorigin \/>\n?/,
                '\n',
              )
              .replace(
                /\s*<link rel="dns-prefetch" href="__LINEAR_LEARN_ASSETS_URL__" \/>\n?/,
                '\n',
              );
          } else {
            next = next.replaceAll('__LINEAR_LEARN_ASSETS_URL__', assetsUrl);
          }
          return next;
        },
      },
      {
        name: 'linear-learn-critical-route-preload',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html, context) {
            const outputs = Object.values(context.bundle ?? {});
            const chunksByFileName = new Map(
              outputs
                .filter((candidate) => candidate.type === 'chunk')
                .map((candidate) => [candidate.fileName, candidate]),
            );
            const routeAsset = (moduleSuffix: string, includeImportedCss = false) => {
              const output = outputs.find(
                (candidate) =>
                  candidate.type === 'chunk' &&
                  Object.keys(candidate.modules).some((id) => id.endsWith(moduleSuffix)),
              );
              if (!output || output.type !== 'chunk') {
                throw new Error(`Unable to resolve critical route chunk for ${moduleSuffix}`);
              }
              const chunks = [output];
              if (includeImportedCss) {
                const visited = new Set([output.fileName]);
                for (let index = 0; index < chunks.length; index += 1) {
                  for (const fileName of chunks[index]?.imports ?? []) {
                    const imported = chunksByFileName.get(fileName);
                    if (!imported || visited.has(imported.fileName)) continue;
                    visited.add(imported.fileName);
                    chunks.push(imported);
                  }
                }
              }
              return {
                js: output.fileName.replace(/^assets\//, ''),
                css: chunks.flatMap((chunk) => {
                  const metadata = (
                    chunk as typeof chunk & {
                      viteMetadata?: { importedCss?: Set<string> };
                    }
                  ).viteMetadata;
                  return Array.from(metadata?.importedCss ?? [], (fileName) =>
                    fileName.replace(/^assets\//, ''),
                  );
                }),
              };
            };
            const landing = routeAsset('/src/surfaces/marketing/home/LandingPage.tsx');
            const routePreload = (assets: Array<{ js: string; css: string[] }>) => {
              const js = Array.from(new Set(assets.map((asset) => asset.js)));
              return {
                js,
                css: Array.from(new Set(assets.flatMap((asset) => asset.css))).filter(
                  (file) => !file.startsWith('index-'),
                ),
              };
            };
            const publicShellStyles = [
              'app-utilities',
              'landing-chrome',
              'theme-cb-layer',
              'learn-dashboard-critical',
            ].map((stem) => {
              const stylesheet = outputs.find(
                (candidate) =>
                  candidate.type === 'asset' &&
                  candidate.fileName.startsWith(`assets/${stem}-`) &&
                  candidate.fileName.endsWith('.css'),
              );
              if (!stylesheet) {
                throw new Error(`Unable to resolve the ${stem} stylesheet`);
              }
              return stylesheet.fileName.replace(/^assets\//, '');
            });
            const withAppUtilities = (route: { js: string[]; css: string[] }) => ({
              ...route,
              css: [...publicShellStyles, ...route.css],
            });
            // /learn and /learn/plans (plus legacy /plans) mount Workspace first,
            // then the hub page.
            // Preload Workspace + CatalogProvider — not the old direct LearnDashboard entry.
            // learnStudioCss is the Workspace-owned static CSS entry — include it
            // explicitly so cold /learn/studio always gets gallery layout styles
            // even if chunk CSS metadata attribution drifts.
            const learnStudioCss = routeAsset('/src/styles/learnStudioCss.ts', true);
            const studioShell = withAppUtilities(
              routePreload([
                routeAsset('/src/shell/workspace/WorkspaceRoot.tsx', true),
                learnStudioCss,
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx', true),
              ]),
            );
            const hubCanvas = routeAsset('/src/surfaces/learning/learn/hub/LearningHubCanvas.tsx');
            const studioLibrary = withAppUtilities(
              routePreload([
                routeAsset('/src/shell/workspace/WorkspaceRoot.tsx', true),
                learnStudioCss,
                hubCanvas,
                routeAsset('/src/surfaces/learning/learn/studio/browser/StudioBrowser.tsx', true),
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx', true),
              ]),
            );
            const learnMap = withAppUtilities(
              routePreload([
                routeAsset('/src/surfaces/learning/learn/map/LearnMapPage.tsx', true),
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx', true),
              ]),
            );
            const learn = withAppUtilities(
              routePreload([
                routeAsset('/src/shell/workspace/WorkspaceRoot.tsx'),
                hubCanvas,
                routeAsset('/src/surfaces/learning/learn/dashboard/LearnDashboard.tsx'),
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx'),
              ]),
            );
            const plans = withAppUtilities(
              routePreload([
                routeAsset('/src/shell/workspace/WorkspaceRoot.tsx', true),
                learnStudioCss,
                hubCanvas,
                routeAsset('/src/surfaces/learning/learn/plans/PlansPage.tsx', true),
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx', true),
              ]),
            );
            const memoryHub = withAppUtilities(
              routePreload([routeAsset('/src/surfaces/learning/learn/memory/MemoryHubPage.tsx')]),
            );
            // Only the reader reaches these chunks; a detached build has none to warm.
            const readerAsset = (moduleSuffix: string) =>
              MEMORY_LANGUAGE_ATTACHED ? [routeAsset(moduleSuffix)] : [];
            const memoryLanguageAsset = (file: string) =>
              readerAsset(`/web/apps/memory-language/${file}`);
            const memoryLanguageAssets = [
              ...memoryLanguageAsset('reader/MemoryLanguageBiblePage.tsx'),
              ...memoryLanguageAsset('reader/memoryLanguageQuizData.ts'),
              ...memoryLanguageAsset('reader/memoryLanguageQuizCore.ts'),
              ...memoryLanguageAsset('reader/memoryLanguageQuizExpansion.ts'),
              ...readerAsset('/src/content/_generated/memoryLanguageCipherArt.ts'),
              ...readerAsset('/src/content/_generated/memoryLanguagePublicInferences2026_10_24.ts'),
              ...readerAsset('/src/lib/memory/cipherArtGeometry.ts'),
              ...readerAsset('/src/lib/memory/cipherArtKeys.ts'),
              ...readerAsset('/src/lib/memory/roomSpec.ts'),
              ...readerAsset('/src/lib/memory/memoryLanguageQuizQuestionIds.ts'),
              ...readerAsset('/src/lib/memory/memoryLanguageSeo.ts'),
            ];
            const memoryLanguage = withAppUtilities(
              routePreload([
                routeAsset('/src/surfaces/learning/learn/memory/MemoryHubPage.tsx'),
                ...memoryLanguageAssets,
              ]),
            );
            const memoryLanguageChapter = withAppUtilities(
              routePreload([
                routeAsset('/src/surfaces/learning/learn/memory/MemoryHubPage.tsx'),
                ...memoryLanguageAssets,
                ...memoryLanguageAsset('reader/ChapterReaderDrawer.tsx'),
                routeAsset('/src/components/shared/ContentMark.tsx'),
              ]),
            );
            const memoryLanguageCoreChapter = withAppUtilities(
              routePreload([
                routeAsset('/src/surfaces/learning/learn/memory/MemoryHubPage.tsx'),
                ...memoryLanguageAsset('reader/MemoryLanguageBiblePage.tsx'),
                ...memoryLanguageAsset('reader/ChapterReaderDrawer.tsx'),
                ...memoryLanguageAsset('reader/memoryLanguageQuizCore.ts'),
                ...readerAsset('/src/lib/memory/memoryLanguageSeo.ts'),
                ...readerAsset('/src/lib/memory/memoryLanguageQuizQuestionIds.ts'),
                ...readerAsset('/src/content/_generated/memoryLanguageCipherArt.ts'),
                ...readerAsset('/src/lib/memory/cipherArtGeometry.ts'),
                routeAsset('/src/components/shared/ContentMark.tsx'),
              ]),
            );
            const memoryRooms = withAppUtilities(
              routePreload([
                routeAsset('/src/surfaces/learning/learn/memory/MemoryHubPage.tsx'),
                ...memoryLanguageAsset('house/MemoryRoomsContent.tsx'),
                routeAsset('/src/surfaces/learning/content/CatalogProvider.tsx'),
              ]),
            );
            const routeAssets = [
              routePreload([landing]),
              learn,
              memoryHub,
              memoryLanguage,
              memoryLanguageChapter,
              memoryRooms,
              plans,
              studioShell,
              memoryLanguageCoreChapter,
              // Every other page: without the utilities its first paint has no layout.
              withAppUtilities({ js: [], css: [] }),
              studioLibrary,
              learnMap,
            ].map((assets) => [assets.js, assets.css]);
            const assetNames = Array.from(new Set(routeAssets.flat(2)));
            const routeIndices = routeAssets.map((route) =>
              route.map((files) => files.map((name) => assetNames.indexOf(name))),
            );
            const routes = `(f=>${JSON.stringify(routeIndices)}.map(r=>r.map(a=>a.map(i=>f[i]))))(${JSON.stringify(assetNames)})`;
            const coreChapterPaths = `${JSON.stringify(MEMORY_LANGUAGE_CORE_CHAPTER_IDS)}.map(i=>'/learn/memory/grammar/'+i)`;
            const seoRouteShells = JSON.parse(
              readFileSync(path.join(here, 'public/seo-route-shells.json'), 'utf8'),
            ) as Record<string, { image?: unknown; imageSrcSet?: unknown; imageSizes?: unknown }>;
            const routeImages = JSON.stringify(
              Object.fromEntries(
                Object.entries(seoRouteShells).flatMap(([route, shell]) =>
                  route === '/learn/memory/grammar/search-and-order' &&
                  typeof shell.image === 'string'
                    ? (() => {
                        const imageUrl = preloadImageUrl(
                          shell.image,
                          publicAppUrl,
                          path.join(here, 'public'),
                        );
                        const responsive =
                          typeof shell.imageSrcSet === 'string' &&
                          typeof shell.imageSizes === 'string'
                            ? [imageUrl, shell.imageSrcSet, shell.imageSizes]
                            : imageUrl;
                        return [[route, responsive]];
                      })()
                    : [],
                ),
              ),
            );
            const padHostCheck = `${JSON.stringify(REFERENCE_LEARN_PROXY_HOSTS)}.includes(o.hostname)`;
            const apiBaseUrl = useSameOriginApi
              ? 'o.origin'
              : configuredApiServerUrl
                ? `(()=>{const a=${JSON.stringify(configuredApiServerUrl).replace(/</g, '\\u003c')};try{const v=new URL(a);if((v.hostname==='localhost'||v.hostname==='127.0.0.1')&&(o.hostname==='localhost'||o.hostname==='127.0.0.1'))v.hostname=o.hostname;if(${padHostCheck}&&v.hostname!==o.hostname)return o.origin.replace(/\\/+$/,'');if(v.hostname==='api.linearbits.com'||v.hostname==='api-dev.linearbits.com')return /^(localhost|127\\.0\\.0\\.1)$/.test(o.hostname)?o.protocol+'//'+o.hostname+':8070':/(^|\\.)linearbits\\.com$/.test(o.hostname)?'https://linearbits.com':o.origin;return v.href.replace(/\\/+$/,'')}catch{return a}})()`
                : `${padHostCheck}?o.origin:/(^|\\.)linearbits\\.com$/.test(o.hostname)?'https://linearbits.com':/^(localhost|127\\.0\\.0\\.1)$/.test(o.hostname)?o.protocol+'//'+o.hostname+':8070':o.origin`;
            // Apply critical CSS as stylesheets (not preload-only). Preload alone
            // never paints; /learn/studio used to miss learn-studio.css entirely
            // because Workspace's static CSS import was elided. crossOrigin must
            // match Vite's runtime stylesheet fetch or Chrome ignores the link.
            // Image/fetch preloads must also be consumed before window.load:
            // the matching <img> or fetch() lives in a lazy route, and Chrome
            // warns when a hint sits unused. Stamp a clipped boot <img> and
            // kick the credentialed config fetch in this same helper.
            // The crawler shell already exposes responsive images. Its <img>
            // chooses one size; a second dynamic hint can fetch another size.
            const bootstrap = `(()=>{const o=location,p=o.pathname.replace(/\\/+$/,'')||'/',x=${routes},c=${coreChapterPaths},u=${apiBaseUrl},s=q=>p===q||p.startsWith(q+'/'),r=p==='/home'?x[0]:p==='/learn'?x[1]:p==='/learn/memory'?x[3]:s('/learn/memory/grammar')?(c.includes(p)?x[8]:x[4]):s('/learn/memory/rooms')?x[5]:s('/learn/memory')?x[2]:p==='/plans'||p==='/learn/plans'?x[6]:p==='/learn/studio'&&!/[?&](item|similar)=/.test(o.search)?x[10]:s('/workspace')||s('/learn/studio')?x[7]:p==='/learn/map'?x[11]:p==='/'?null:x[9],v=${routeImages}[p],a=Array.isArray(v)?v[0]:v,l=(r,h,a,m)=>{if(!a)h='/assets/'+h;const e=document.createElement('link');e.rel=r;e.href=h;if(a){e.as=a;if(a==='fetch')e.crossOrigin='use-credentials';if(a==='image'){e.type='image/webp';if(Array.isArray(v)){e.setAttribute('imagesrcset',v[1]);e.setAttribute('imagesizes',v[2])}}}else e.crossOrigin='anonymous';e.fetchPriority=r==='modulepreload'&&document.documentElement.hasAttribute('data-lcp-image-shell')?'low':'high';document.head.append(e);if(a==='image'){const n=()=>{if(document.querySelector('img[data-boot-preload]'))return;const i=document.createElement('img');i.className='boot-preload-img';i.src=h;if(Array.isArray(v)){i.setAttribute('srcset',v[1]);i.setAttribute('sizes',v[2])}i.alt='';i.setAttribute('aria-hidden','true');i.setAttribute('decoding','async');i.setAttribute('data-boot-preload','');(document.querySelector('#root')||document.body).appendChild(i)};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',n):n()}if(a==='fetch'){const q=fetch(h,{credentials:'include',signal:AbortSignal.timeout(15e3)});if(m){globalThis.__linearBitsAuthMeFetch__=q;q.catch(()=>{})}else{globalThis.__linearBitsConfigFetch__=q;q.then(e=>{if(e.ok)e.clone().json().then(d=>globalThis.__linearBitsConfigData__=d,()=>{})},()=>{})}}};if(a&&!Array.isArray(v))l('preload',a,'image');if(p!=='/home'&&(p!=='/'||(()=>{try{return localStorage.getItem('linear-pad:auth-signed-in-hint')==='1'}catch(e){return!1}})()))l('preload',u+'/api/auth/me','fetch',1);l('preload',u+'/api/config/site','fetch');if(!r)return;for(const h of r[1])l('stylesheet',h);for(const h of r[0])l('modulepreload',h)})();`;
            const charset = '<meta charset="UTF-8" />';
            if (!html.includes(charset)) {
              throw new Error('Critical route preload requires the UTF-8 charset marker');
            }
            const coreStyle = html.match(
              /<link rel="stylesheet" crossorigin href="(\/assets\/index-[^"]+\.css)">/,
            );
            if (!coreStyle?.[1]) {
              throw new Error('Critical route preload requires the core stylesheet');
            }
            // data-preload-boot marks this as already hand-minified: the inline
            // minifier below must not rewrite it, because
            // check-production-build.mjs asserts on its literal route markers.
            return html.replace(
              coreStyle[0],
              `<link rel="preload" as="style" crossorigin href="${coreStyle[1]}">` +
                `<link rel="stylesheet" data-core-style crossorigin href="${coreStyle[1]}" media="print" onload="this.media='all';document.documentElement.setAttribute('data-core-styles-ready','true')" onerror="document.documentElement.setAttribute('data-core-styles-ready','true')">` +
                `<noscript>${coreStyle[0]}</noscript>\n    <script data-preload-boot>${bootstrap}</script>`,
            );
          },
        },
      },
      {
        name: 'linear-learn-production-html-comments',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html: string) {
            return html.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '> <');
          },
        },
      },
      {
        // Vite minifies module scripts; the classic inline ones it leaves
        // verbatim, comments and all. The consent bootstrap is the big one —
        // it has to run before paint, so it cannot be a module, and it is
        // heavily commented because it is the thing that decides whether a
        // visitor is measured at all. Those comments were being shipped to
        // every visitor and counted against the shell budget, which made
        // documenting the file expensive. Minifying here makes it free.
        name: 'linear-learn-production-inline-script-minify',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          async handler(html: string) {
            // tsconfig.node.json has no `target`, so this file typechecks as ES5:
            // exec in a loop rather than spreading matchAll's iterator.
            const pattern =
              /<script(?![^>]*\s(?:src|type)=)(?![^>]*\sdata-preload-boot)([^>]*)>([\s\S]*?)<\/script>/gi;
            const found: { match: string; attrs: string; body: string }[] = [];
            let hit: RegExpExecArray | null;
            while ((hit = pattern.exec(html))) {
              found.push({ match: hit[0], attrs: hit[1] || '', body: hit[2] || '' });
            }
            let out = html;
            for (let i = 0; i < found.length; i += 1) {
              const script = found[i]!;
              if (!script.body.trim()) continue;
              const minified = await minify('inline-shell-script.js', script.body, {
                module: false,
              });
              if (minified.errors.length) throw new Error(minified.errors[0]!.message);
              out = out.replace(
                script.match,
                () =>
                  `<script${script.attrs}>${minified.code.trim().replace(/<\/script/gi, '<\\/script')}</script>`,
              );
            }
            return out;
          },
        },
      },
      ...(react() as unknown as Plugin[]),
      localCodeRunnerPlugin(localCodeRunner),
      codeRunnerProxyPlugin(
        env,
        localCodeRunner ? 'local' : remoteCodeRunner ? 'proxy' : undefined,
      ),
      catalogProxyPlugin(env),
      articleCoverUploadPlugin(),
      {
        name: 'linear-learn-pwa-build-output',
        apply: 'build',
        enforce: 'post',
        buildStart() {
          pwaBuildOutputText.clear();
        },
        generateBundle: {
          order: 'post',
          handler(_options, bundle) {
            pwaBuildOutputText.clear();
            for (const output of Object.values(bundle)) {
              const text =
                output.type === 'chunk'
                  ? output.code
                  : typeof output.source === 'string'
                    ? output.source
                    : new TextDecoder().decode(output.source);
              pwaBuildOutputText.set(output.fileName, text);
            }
          },
        },
      },
      ...(analyze
        ? [
            visualizer({
              filename: 'dist/stats.html',
              template: 'treemap',
              gzipSize: true,
              brotliSize: true,
              open: false,
            }) as unknown as Plugin,
          ]
        : []),
      {
        name: 'linear-learn-copy-public-assets',
        apply: 'build',
        writeBundle({ dir }) {
          if (!dir) return;
          const publicDir = path.join(here, 'public');
          cpSync(publicDir, dir, {
            recursive: true,
            force: false,
            filter: (file) =>
              !PRIVATE_PUBLIC_ASSET_PATHS.includes(
                path.relative(publicDir, file).split(path.sep).join('/'),
              ),
          });
        },
      },
      ...(VitePWA({
        // Keep reload timing in main.tsx, including its idle/hidden-tab guard.
        // The new worker must stay `waiting` until main.tsx (or the stale-chunk
        // recovery in staleChunkRecovery.ts) posts SKIP_WAITING: workbox-window
        // only emits `waiting` when the worker is still `installed` 200 ms after
        // install, so an eager skipWaiting in the worker races past that and
        // neither onNeedRefresh nor onNeedReload ever fires for the tab that
        // found the update.
        registerType: 'prompt',
        // Keep the hand-crafted manifest.webmanifest in public/ rather than
        // having the plugin generate one — it already has all the right fields.
        manifest: false,
        workbox: {
          // Ship the workbox runtime inside sw.js instead of a sibling
          // `workbox-<hash>.js` pulled in with importScripts. That second file is
          // served no-store exactly like sw.js (productionServer
          // isServiceWorkerScript), so inlining costs no extra bytes over an
          // update check — it just merges two uncached requests into one and
          // removes a failure mode: when the origin blipped a 502 on
          // `/workbox-<hash>.js`, importScripts threw and the whole SW install
          // failed, leaving that session with no offline shell at all.
          inlineWorkboxRuntime: true,
          // avif is globbed so the mobile hero index.html preloads
          // (<source type="image/avif">) can be precached; manifestTransforms
          // below still keeps only the files index.html references.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,avif,webmanifest,woff2}'],
          globIgnores: [
            'downloads/memory-language-book-cover.webp',
            'downloads/memory-language-diagrams/**',
            // Jobs loads these on demand: the state work-search form templates
            // (~7 MB of PDFs) and the résumé PDF fallback font (~1.6 MB).
            'assets/**/*.pdf',
            'assets/**/unifont-*.woff2',
          ],
          maximumFileSizeToCacheInBytes: 8_000_000,
          manifestTransforms: [
            (entries) => {
              const html = pwaBuildOutputText.get('index.html');
              if (!html) {
                return {
                  manifest: [],
                  warnings: ['PWA generation skipped because the client bundle did not render'],
                };
              }
              // `modulePreload: true` makes Vite emit the whole HTML graph as
              // modulepreload tags; seeding the precache from it costs 150+ files.
              const coreUrls = new Set(
                Array.from(
                  html.matchAll(/<(?:script|link|img|source)\b[^>]*>/g),
                  (match) => match[0],
                )
                  .filter((tag) => !/rel="modulepreload"/.test(tag))
                  .filter((tag) => !/rel="apple-touch-icon"/.test(tag))
                  .map((tag) => tag.match(/(?:src|href|srcset)="\/(assets\/[^"]+)"/)?.[1])
                  .filter((url): url is string => Boolean(url)),
              );
              // The picture's 800px WebP is only a fallback for browsers without
              // AVIF. Its public-media runtime cache stores it when requested;
              // the mobile AVIF and desktop WebP stay in the offline shell.
              coreUrls.delete('assets/landing/two-sum-sorted-room-800.webp');
              for (const url of Array.from(
                html.matchAll(/"\/(assets\/[^"]+\.css)"/g),
                (match) => match[1],
              )) {
                if (url && /^assets\/LandingPage[-.]/.test(url)) coreUrls.add(url);
              }
              // Precache only the first-visit marketing shell. Learn, editor, and
              // catalog chunks are cached by the runtime rule after a visitor uses
              // them instead of being downloaded by every ad landing.
              for (const entry of entries) {
                if (/^assets\/(?:LandingPage|appRoute|workbox-window)[-.]/.test(entry.url)) {
                  coreUrls.add(entry.url);
                }
              }

              // Follow static imports for the landing shell. Studio/editor,
              // language, course, and animation chunks stay runtime-cached.
              const pending = Array.from(coreUrls);
              while (pending.length) {
                const url = pending.pop();
                if (!url?.endsWith('.js')) continue;
                const source = pwaBuildOutputText.get(url);
                if (!source) throw new Error(`PWA build output is missing ${url}`);
                for (const match of Array.from(
                  source.matchAll(/(?:from\s*|import\s*)["']\.\/([^"']+)["']/g),
                )) {
                  const dependency = match[1] ? `assets/${match[1]}` : '';
                  if (dependency && !coreUrls.has(dependency)) {
                    coreUrls.add(dependency);
                    pending.push(dependency);
                  }
                }
              }

              const corePublicFiles = new Set([
                'index.html',
                'manifest.webmanifest',
                'og-image.svg',
                ...(operator.icon192Path
                  ? [operator.icon192Path.slice(1)]
                  : ['favicon.svg', 'assets/favicon.png', 'assets/favicon-192.png']),
              ]);
              if (operator.logoPath) corePublicFiles.add(operator.logoPath.slice(1));
              const manifest = entries.filter(
                (entry) => corePublicFiles.has(entry.url) || coreUrls.has(entry.url),
              );
              const totalBytes = manifest.reduce((sum, entry) => sum + entry.size, 0);
              if (totalBytes > MAX_PRECACHE_BYTES) {
                throw new Error(
                  `PWA precache is ${(totalBytes / 1024 / 1024).toFixed(2)} MiB; limit is ${MAX_PRECACHE_BYTES / 1024 / 1024} MiB`,
                );
              }
              if (manifest.length > MAX_PRECACHE_FILES) {
                throw new Error(
                  `PWA precache uses ${manifest.length} files; limit is ${MAX_PRECACHE_FILES}`,
                );
              }
              return {
                manifest,
                warnings: [
                  `PWA precache: ${manifest.length} core files, ${(totalBytes / 1024 / 1024).toFixed(2)} MiB; ${entries.length - manifest.length} lazy files use runtime caches`,
                ],
              };
            },
          ],
          cleanupOutdatedCaches: true,
          // No `skipWaiting: true` — see the registerType comment above. The
          // generated worker still answers SKIP_WAITING messages.
          clientsClaim: true,
          navigateFallback: null,
          runtimeCaching: [
            {
              // Online navigations must fetch the current module graph. An old
              // precached index can point to chunks removed by a deploy.
              urlPattern: isPwaSpaNavigation,
              handler: 'NetworkOnly',
              options: { precacheFallback: { fallbackURL: '/index.html' } },
            },
            {
              // Keep the POS web manifest available when a paired terminal reloads offline.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname === '/pos-manifest.webmanifest',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'linear-pos-manifest-v1',
                networkTimeoutSeconds: 4,
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 4, maxAgeSeconds: 30 * 24 * 60 * 60 },
              },
            },
            {
              // NetworkFirst + v2 cache name: drop any HTML-as-JS entries poisoned by
              // the old SPA fallback, and never cache non-200 (e.g. opaque/404).
              urlPattern: isPwaLazyAsset,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'linear-learn-lazy-assets-v2',
                // Asset URLs are content-hashed, so the cache can only ever answer
                // with the exact bytes requested — the fallback is never stale. What
                // 4s did cause was a chunk-load failure on a slow connection whose
                // hash is not in the cache yet: the request was abandoned seconds
                // before it would have succeeded. Wait long enough for a real mobile
                // network to finish.
                networkTimeoutSeconds: 12,
                cacheableResponse: { statuses: [200] },
                // Keep enough entries that browsing Learn/ERP never evicts cached POS terminal chunks.
                expiration: { maxEntries: 400, maxAgeSeconds: 14 * 24 * 60 * 60 },
              },
            },
            {
              // Content-hashed build output only. The filename changes with the
              // bytes, so a long CacheFirst window can never serve stale art.
              // The lookahead is the one in productionServer.mjs HASHED_ASSET:
              // a kebab-case public file whose last eight characters happen to
              // fit the hash alphabet (logo-icon-256.webp) is not a hash.
              urlPattern: isPwaHashedMedia,
              handler: 'CacheFirst',
              options: {
                // v2 cache name: evict the opaque entries the old `statuses: [0, 200]`
                // stored. A cross-origin image that was blocked or failed came back as
                // an opaque status 0, and CacheFirst then served that failure for the
                // full 60 days — one bad CDN moment permanently broke the asset.
                cacheName: 'linear-learn-media-v2',
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 24 * 60 * 60 },
              },
            },
            {
              // Catalog `/catalog/…` on this origin — content-hashed filenames,
              // so CacheFirst is safe. CORS 200 only (no opaque 0).
              urlPattern: catalogAssetsPattern,
              handler: 'CacheFirst',
              options: {
                cacheName: 'linear-learn-catalog-assets-v1',
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 24 * 60 * 60 },
              },
            },
            {
              // Remaining same-origin public chrome (logo, favicons) keeps its
              // authored filename — revalidate so a replaced logo reaches visitors.
              // `/api/` images stay out: they are access-checked per request.
              urlPattern: isPwaPublicMedia,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'linear-learn-public-media-v1',
                cacheableResponse: { statuses: [200] },
                expiration: { maxEntries: 40, maxAgeSeconds: 7 * 24 * 60 * 60 },
              },
            },
          ],
        },
        // No SW in dev — avoids stale-cache confusion during development.
        devOptions: { enabled: false },
      }) as unknown as Plugin[]),
    ]),
    optimizeDeps: {
      exclude: ['@linearbits/sdk', '@linearbits/design'],
      // Mermaid code-splits every diagram type (flowchart, sequence, class, …)
      // into lazy chunks it dynamically imports at render time. If Vite discovers
      // them mid-session it re-optimizes and the already-loaded page 504s with
      // "Outdated Optimize Dep". Pre-bundling mermaid at cold start optimizes all
      // its diagram chunks in one consistent pass so the design-blueprint node can
      // switch tabs (flowchart / sequence) without a stale-dep fetch failure.
      include: [
        // Keep the React family in one optimize pass. A mid-session re-optimize
        // that rewrites only `react-dom/client` (or only `react`) leaves the tab
        // with two Reacts: hooks read a null dispatcher and boot dies with
        // `Cannot read properties of null (reading 'useSyncExternalStore')`.
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        // First imported from the lazy studio canvas. A later discovery pass
        // rewrites React's prebundle hash while the open tab still runs the
        // previous one, so HandleConfigProvider throws
        // `Cannot read properties of null (reading 'useRef')`.
        '@xyflow/react',
        'mermaid',
        // First imported from a lazy studio/admin/billing/collab surface. If Vite
        // discovers these after first paint (or after a mid-session npm install)
        // import-analysis 500s the route with "Failed to resolve import".
        '@tanstack/react-virtual',
        '@radix-ui/react-accordion',
        '@radix-ui/react-dropdown-menu',
        '@stripe/stripe-js',
        '@stripe/react-stripe-js',
        '@hocuspocus/provider',
        'html-to-image',
        'posthog-js',
        '@sentry/react',
        '@dagrejs/dagre',
        'elkjs/lib/elk.bundled.js',
        'shiki/core',
        'shiki/engine/javascript',
        '@shikijs/themes/github-dark',
        '@shikijs/langs/go',
        '@shikijs/langs/javascript',
        '@shikijs/langs/typescript',
        '@shikijs/langs/python',
        '@shikijs/langs/sql',
        '@shikijs/langs/java',
        '@shikijs/langs/rust',
        '@codemirror/view',
        '@codemirror/state',
        '@codemirror/language',
        '@codemirror/commands',
        '@codemirror/autocomplete',
        // Editor grammars, loaded by `languageExtension.ts` the first time a
        // learner opens a file in that language. Discovering one mid-session
        // re-optimizes and 504s the editor chunk that is already on the page.
        '@codemirror/lang-go',
        '@codemirror/lang-javascript',
        '@codemirror/lang-python',
        '@codemirror/lang-java',
        // Jobs loads these on demand: the state work-search forms, the
        // résumé PDF export and the original-file PDF view.
        'pdf-lib',
        '@pdf-lib/fontkit',
        'pdfjs-dist',
        // ERP apps load these on demand: Docs code-block grammars and light
        // theme, PriceTag PDF/ZIP/XLSX export, and the Résumé Parser's Office
        // intake and PDF/DOCX export.
        '@shikijs/themes/github-light',
        '@shikijs/langs/shellscript',
        '@shikijs/langs/jsx',
        '@shikijs/langs/tsx',
        '@shikijs/langs/json',
        '@shikijs/langs/yaml',
        '@shikijs/langs/toml',
        '@shikijs/langs/css',
        '@shikijs/langs/diff',
        'jspdf',
        'jszip',
        'docx',
        // First imported when the Course Workbench opens a language or Calculus
        // course or the encyclopedia loads entry names.
        // The courses' glossary, flashcard and cheatsheet entries are JSON, which
        // Vite serves without prebundling.
        '@linearbits/course-go/toolkit',
        '@linearbits/course-java/toolkit',
        '@linearbits/course-math/toolkit',
        '@linearbits/course-python/toolkit',
        '@linearbits/encyclopedia',
        '@linearbits/encyclopedia/comparisons',
        '@linearbits/encyclopedia/guides',
        '@linearbits/encyclopedia/stacks',
        '@linearbits/recording-tools',
        '@linearbits/block-editor',
        '@linearbits/code-puzzle/ReassemblePane',
        '@linearbits/code-puzzle/codeRenderer',
        '@linearbits/draft-editor',
        '@linearbits/rooms-3d/rooms',
        '@linearbits/shared',
        '@linearbits/shared/feedback',
        '@linearbits/shared/api/walletAuthApi',
        '@linearbits/sdk/ui',
        '@replit/codemirror-vim',
      ],
    },
    ssr: {
      // Keep external @linearbits/* packs (e.g. @linearbits/ext-study-journal,
      // @linearbits/rooms-3d) inside Vite's module graph so vite-node scripts
      // resolve their `@linearbits/sdk` peer import through Vite's alias table,
      // while externalizing icon/React vendor barrels from SSR transformation.
      noExternal: [/@linearbits\//],
      external: ['lucide-react', 'react', 'react-dom', 'react/jsx-runtime'],
    },
    resolve: {
      alias: {
        // `path.join(here, …)` rather than `new URL(…).pathname`: the latter yields
        // a leading-slash path like `/C:/repo/src` on Windows and leaves `%20`
        // undecoded in paths containing spaces, so neither resolves.
        //
        // `@admin` is the back-office console's own root. It comes before `@` so
        // the prefix match wins, and it exists so every admin-only import reads as
        // one — the console is a sealed surface that may import from `@/` seams it
        // declares (auth, appearance, navigation) and nothing in the learner app
        // may import back out of it.
        '@admin': path.join(here, 'src/surfaces/platform/admin'),
        // `@jobs`, `@jobs-platform`, `@erp`, `@erp-platform`, and the ERP's `@linearbits/*`
        // packages mount the sibling suites when present (or their stubs for standalone OSS builds).
        ...SUITE_ALIASES,
        ...(command === 'build'
          ? {
              '@/content/problemBriefs': path.join(here, 'src/content/runtimeProblemBriefs.ts'),
            }
          : {}),
        '@linearbits/ext-animation-hub/AnimationHub': path.join(
          EXT_ANIMATION_HUB_ROOT,
          'AnimationHub.tsx',
        ),
        '@linearbits/ext-animation-hub': path.join(EXT_ANIMATION_HUB_ROOT, 'module.ts'),
        '@': path.join(here, 'src'),
        '@linearbits/design': DESIGN_ROOT,
        '@linearbits/shared': SHARED_ROOT,
        '@linearbits/realtime': REALTIME_ROOT,
        // `@linearbits/sdk` subpaths, most specific first (aliases match by prefix).
        '@linearbits/sdk/plugin/testing': sdkEntry('plugin/testing'),
        '@linearbits/sdk/plugin': sdkEntry('plugin/index'),
        '@linearbits/sdk/course-authoring': sdkEntry('plugin/courseAuthoring'),
        '@linearbits/sdk/course-toolkit': sdkEntry('plugin/courseToolkit'),
        '@linearbits/sdk/course-practice-checks': sdkCourseTool('course-practice-checks'),
        '@linearbits/sdk/course-practice': sdkEntry('plugin/course-practice'),
        '@linearbits/sdk/micro-coding-authoring': sdkEntry('plugin/microCodingAuthoring'),
        '@linearbits/sdk/course-pages': sdkCourseTool('course-pages'),
        '@linearbits/sdk/course-preview-server': sdkCourseTool('course-preview-server'),
        '@linearbits/sdk/course-track-review': sdkCourseTool('course-track-review'),
        '@linearbits/sdk/course-review-content': sdkCourseTool('course-review-content'),
        '@linearbits/sdk/course-review-site': sdkCourseTool('course-review-site'),
        '@linearbits/sdk/course-study-compiler': sdkCourseTool('course-study-compiler'),
        '@linearbits/sdk/course-study-formatters': sdkCourseTool('course-study-formatters'),
        '@linearbits/sdk/course-cli': sdkCourseTool('course-cli'),
        '@linearbits/sdk/addon': sdkEntry('addon'),
        '@linearbits/sdk/ui': sdkEntry('ui'),
        '@linearbits/sdk/testing': sdkEntry('testing'),
        '@linearbits/sdk': sdkEntry('index'),
        '@linearbits/runtime/core/types': animSrc(path.join(ANIM_RUNTIME_SRC, 'core/types.ts')),
        '@linearbits/runtime/core/effectTypes': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/effectTypes.ts'),
        ),
        '@linearbits/runtime/core/usePlayer': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/usePlayer.ts'),
        ),
        '@linearbits/runtime/core/recordFrames': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/recordFrames.ts'),
        ),
        '@linearbits/runtime/core/retainedBytes': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/retainedBytes.ts'),
        ),
        '@linearbits/runtime/board': animSrc(path.join(ANIM_RUNTIME_SRC, 'board/index.ts')),
        '@linearbits/runtime/viz': animSrc(path.join(ANIM_RUNTIME_SRC, 'viz/index.ts')),
        '@linearbits/runtime/effects': animSrc(path.join(ANIM_RUNTIME_SRC, 'effects/index.ts')),
        '@linearbits/runtime': animSrc(path.join(ANIM_RUNTIME_SRC, 'index.ts')),
        // In-repo animation packages. Runtime is bundled into the host.
        // More specific subpath aliases must come before bare package aliases —
        // Vite matches string aliases by prefix.
        '@linear-anim/runtime/core/types': animSrc(path.join(ANIM_RUNTIME_SRC, 'core/types.ts')),
        '@linear-anim/runtime/core/effectTypes': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/effectTypes.ts'),
        ),
        '@linear-anim/runtime/core/usePlayer': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/usePlayer.ts'),
        ),
        '@linear-anim/runtime/core/recordFrames': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/recordFrames.ts'),
        ),
        '@linear-anim/runtime/core/retainedBytes': animSrc(
          path.join(ANIM_RUNTIME_SRC, 'core/retainedBytes.ts'),
        ),
        '@linear-anim/runtime/board': animSrc(path.join(ANIM_RUNTIME_SRC, 'board/index.ts')),
        '@linear-anim/runtime': animSrc(path.join(ANIM_RUNTIME_SRC, 'index.ts')),
        '@linear-anim/animations/src': animSrc(ANIM_ANIMATIONS_SRC),
        '@linear-anim/animations/authoring': animSrc(path.join(ANIM_ANIMATIONS_SRC, 'entry.ts')),
        '@linear-anim/animations/manifest.json': animSrc(
          path.join(animPackage('animations'), 'manifest.json'),
        ),
        '@linear-anim/animations/problemVariants.json': animSrc(
          path.join(animPackage('animations'), 'problemVariants.json'),
        ),
        '@linear-anim/animations': animSrc(
          path.join(ANIM_ANIMATIONS_SRC, command === 'build' ? 'publicEntry.ts' : 'entry.ts'),
        ),
        '@linearbits/runtime/loader': animSrc(path.join(ANIM_RUNTIME_SRC, 'loader.ts')),
        '@linear-anim/runtime/loader': animSrc(path.join(ANIM_RUNTIME_SRC, 'loader.ts')),
      },
      dedupe: [
        'react',
        'react-dom',
        '@linear-anim/runtime',
        '@xyflow/react',
        '@xyflow/system',
        '@fontsource/archivo-black',
        '@fontsource/inter',
      ],
    },
    server: {
      port: devPort,
      // Dense 43xx band — falling back steals neighboring app ports (see anim-cdn :4330).
      strictPort: true,
      host: process.env.VITE_LAN_DEV === '1' ? true : '127.0.0.1',
      // Local OAuth clients allow this origin, not the API port.
      // The browser returns here, and the configured API completes the callback.
      proxy: {
        // A local Job Companion build can be pinned to the app origin even when
        // the app uses a separate API port. Keep its pairing and feature reads there.
        ...(companionApi
          ? {
              '/api/extension/v1/': { target: companionApi, changeOrigin: false },
              '/api/config/site': { target: companionApi, changeOrigin: false },
            }
          : {}),
        '/api/auth/google/callback': {
          target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
          changeOrigin: false,
        },
        '/api/auth/github/callback': {
          target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
          changeOrigin: false,
        },
        ...(useSameOriginApi
          ? {
              '/api': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
                ws: true,
              },
              '/ws': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
                ws: true,
              },
              '/collab': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
                ws: true,
              },
              '/v1': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/uploads/public': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/openapi.json': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/docs': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/.well-known': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/workerz': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
              '/startupz': {
                target: env.PAD_API_DEV_UPSTREAM?.trim() || 'http://127.0.0.1:8070',
                changeOrigin: false,
              },
            }
          : {}),
      },
      fs: {
        allow: [here, repoRoot, ...ANIM_FS_ALLOW],
        deny: viteFsDeny([repoRoot, ...ANIM_FS_ALLOW]),
      },
      // Batch rapid saves (e.g. bulk codemods) so one HMR pass replaces dozens of full reloads.
      watch: {
        ignored: /(?:^|[/\\])coverage(?:[/\\]|$)/,
        awaitWriteFinish: {
          stabilityThreshold: 800,
          pollInterval: 100,
        },
      },
    },
    preview: {
      port: devPort,
      strictPort: true,
      host: process.env.VITE_LAN_DEV === '1' ? true : '127.0.0.1',
    },
    build: {
      target: 'es2023',
      copyPublicDir: false,
      license: { fileName: 'dependency-licenses.txt' },
      cssCodeSplit: true,
      // The build extracts hidden maps outside dist before the public artifact gate.
      sourcemap: 'hidden',
      modulePreload: true,
      // ~1000 chunks: gzip-measuring each one is pure console output and real
      // build time. check:bundle-budget measures the sizes that are gated.
      reportCompressedSize: false,
      // App-owned generated chunks and heavy lazy vendor libs are split below;
      // keep the warning ceiling low so newly growing chunks surface in build output.
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        // Without this, importing one name from a host seam or the platform index
        // loads every module it lists. A function written in one of these files
        // undoes it: they may only re-export.
        treeshake: {
          moduleSideEffects: [
            {
              test: /[\\/]src[\\/](?:shell[\\/]\w+Seam|platform[\\/]index)\.ts$/,
              sideEffects: false,
            },
          ],
        },
        output: {
          // Vendor libs in long-cached chunks; the large plugin groups each get a
          // named lazy chunk (only fetched when a problem in that group is opened).
          codeSplitting: {
            minSize: 20 * 1024,
            // Groups are matched highest-priority-first. Anything ranked above
            // `app-initial` is carved out of the entry chunk, so it must be a
            // LEAF — every module it takes has to bring its own dependencies or
            // import nothing that stays behind. Otherwise the entry chunk and the
            // group import each other, the second one evaluated sees the first's
            // exports uninitialised, and boot dies on the first top-level read.
            // The lucide groups qualify (icons import nothing of ours); app
            // source generally does not, so it belongs below `app-initial`.
            groups: [
              {
                name: 'lucide-initial',
                test: /node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/]/,
                tags: ['$initial'],
                priority: 100,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'lucide-panel-chrome',
                test: /node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](?:chevrons-down-up|crosshair|file-text|keyboard|lock|lock-open|maximize-2|minimize-2|palette|panel-right-open|rotate-ccw|trash-2|trending-up)\.js$/,
                priority: 90,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Icons used strictly by ERP / Admin workbenches so adding admin
                // or platform-console chrome never bloats Learn routes like
                // Memory Rooms.
                name: 'lucide-erp-ops',
                test: /node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](?:arrow-down-a-z|arrow-down-left|arrow-up-left|badge-percent|barcode|bring-to-front|building|calendar-minus|calendar-x-2|case-lower|case-sensitive|case-upper|circle-arrow-up|circle-gauge|circle-user|clipboard-plus|component|database-zap|file-chart-column-increasing|file-clock|file-image|file-minus|file-pen|file-pen-line|file-warning|hand-coins|heart-handshake|import|key-square|locate|mail-x|message-square-heart|package-search|package-x|paint-bucket|piggy-bank|plug-zap|power-off|rectangle-vertical|replace-all|rows-4|scan-barcode|search-check|send-to-back|server-cog|shield-off|shield-plus|shopping-cart|siren|smile-plus|square-plus|store|tablet|test-tube-diagonal|text-search|ticket-percent|timer-reset|toggle-right|tree-palm|truck|user-cog|user-minus|user-round-x|user-search|wifi)\.js$/,
                priority: 90,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Everything lucide outside the initial chunk. Left ungrouped,
                // each icon is its own ~150-byte chunk: 164 of them across the
                // build, 70 on /learn's eager graph alone — 70 requests for
                // 20 KB. One shared chunk is 49 KB raw / ~14 KB gzip, fetched
                // once and reused by every lazy surface after it.
                name: 'lucide',
                test: /node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/]/,
                priority: 85,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // `pluginRecordCache` sits on every Workspace route's static
                // graph and needs only these two leaves. Unpinned, the
                // imported-simulator registry group swallowed them, and that
                // chunk statically imports xyflow: /learn and the collaboration
                // board fetched ~180 KiB gzip for two functions.
                name: 'record-frames',
                test: /anim-runtime[\\/]src[\\/]core[\\/](?:recordFrames|retainedBytes)\.ts$/,
                priority: 96,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // The shared-document runtime, a vendor leaf family. Ranked
                // above the catch-all group so the live provider's recursive
                // capture (`hocuspocus`, below) cannot pull it in: a solo board
                // loads the document without the socket. (The old name test,
                // a bare `has('yjs')`, also caught `dayjs`.)
                name: 'yjs-collab',
                test: /node_modules[\\/](?:yjs|y-protocols|lib0)[\\/]/,
                priority: 95,
                includeDependenciesRecursively: false,
              },
              {
                // Shared state + shim used by both Three/R3F (`events`) and `@xyflow`.
                // Must outrank the `@xyflow` catch-all group (`priority: 90`) so
                // `@xyflow` never captures `use-sync-external-store` recursively and
                // forces 3D scenes (`CityPage`, `MemoryRoomsWorkspace`) to download it.
                name: 'zustand',
                test: /node_modules[\\/](?:zustand|use-sync-external-store)[\\/]/,
                priority: 95,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'app-initial',
                tags: ['$initial'],
                priority: 80,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'browser-clipboard',
                test: /(?:(?:node_modules[\\/]@linearbits[\\/]shared[\\/]dist|packages[\\/]shared[\\/]src)[\\/]browser[\\/](?:clipboard|permissionsPolicy)|src[\\/]lib[\\/]utils[\\/]copyFeedback)\.[jt]s$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'extension-runtime',
                test: /src[\\/](?:core[\\/]packAnimations|lib[\\/]extensions[\\/]installedPackContent)\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'note-time-formatters',
                test: /(?:(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/]ui[\\/]relativeTime\.[jt]s$|src[\\/](?:shell|surfaces[\\/]learning)[\\/]learn[\\/]notes[\\/]noteDate\.[jt]s$)/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'workspace-labels',
                test: /(?:(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/]ui[\\/](?:ChromeLabel|chromeTypography)\.[jt]sx?$|packages[\\/]design[\\/]src[\\/]components[\\/]MlBadge\.[jt]sx?$|node_modules[\\/]@linearbits[\\/]design[\\/]dist[\\/]components[\\/]MlBadge\.[jt]sx?$)/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'formControls',
                test: /(?:(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/]ui[\\/]formControls\.[jt]sx?$|src[\\/]components[\\/]shared[\\/]formControls\.[jt]sx?$)/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // The Profile's account-card leaves, fetched together. The
                // `/api/people/me` client is shared with the admin People
                // directory, so it became a one-module chunk and pushed
                // ProfilePage to 100 deferred files. Both import only the
                // entry and vendor chunks.
                name: 'profileUi',
                test: /src[\\/](?:surfaces[\\/]account[\\/]profile[\\/]profileUi\.tsx|platform[\\/]api[\\/]peopleApi\.ts)$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'bigOCityCastSummary',
                test: /(?:src[\\/]lib[\\/]memory|src[\\/]surfaces[\\/]marketing[\\/]home[\\/]city)[\\/]bigOCityCastSummary\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Every Level 1, Level 2, and Level 3 landing page renders
                // LandingShell + productCatalog together; co-locating them keeps
                // landing chrome in one chunk instead of micro-chunks.
                name: 'landing-shell',
                test: /src[\\/](?:shell[\\/]landing[\\/][^\\/]+\.[jt]sx?$|lib[\\/]products[\\/]productCatalog\.ts$)/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'shared-boot',
                test: /(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/](?:ui[\\/](?:cx|tone|animationFrameScheduler|Skeleton)|billing[\\/]money)\.[jt]sx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'jobs-shared',
                test: /web[\\/]apps[\\/]jobs[\\/](?:design[\\/]jobsHue|lib[\\/](?:resumeLimits|dom[\\/]typingTarget|events[\\/]applicationsChanged|format[\\/](?:daysSince|formatDate|formatMoney|isoDate)|persistence[\\/]localId|utils[\\/]url)|platform[\\/]api[\\/](?:jobsAccessSignal|liveRead)|shell[\\/]pipeline[\\/]followUpDay|hooks[\\/](?:confirmDiscard|useGuestMigrationRefresh|useJobsPrivateSurface|useSignedIn)|store[\\/](?:guestPersistence[\\/]resumeFiles|jobsAccountScope))\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // The unsaved-changes hooks and the Cancel button every Jobs panel
                // loads together; apart they cost three requests a page.
                name: 'jobs-panel-guard',
                test: /web[\\/]apps[\\/]jobs[\\/](?:hooks[\\/](?:panelContext|useGuardedClose|useUnsavedEdits|useUnsavedGuard)|shell[\\/]pipeline[\\/]PanelCancel)\.tsx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // WorkspacePageHeader always renders inside PageLayout's container.
                name: 'page-header',
                test: /(?:packages[\\/]design[\\/]src|node_modules[\\/]@linearbits[\\/]design[\\/]dist)[\\/]ui[\\/](?:PageContainer|PageLayout|WorkspacePageHeader)\.[jt]sx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'practice-plan',
                test: /src[\\/]surfaces[\\/]learning[\\/]learn[\\/]plans[\\/](?:data[\\/]freePracticeProjection|planOpenRequest|planState[\\/]usePlanItemsAccess)\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'workspace-chrome',
                test: /src[\\/](?:shell[\\/](?:chromeUi|auth[\\/]authEvents)|components[\\/]ProLockBadge|hooks[\\/]useTokens|store[\\/]persistence[\\/]sync[\\/]syncSession)\.tsx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'brand-logo',
                test: /src[\\/]shell[\\/](?:BrandLogo|EagleMark)\.tsx$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'landing-links',
                test: /src[\\/](?:lib[\\/]navigation[\\/](?:legalPages|pageScroll|openInterviewCanvas)|surfaces[\\/]marketing[\\/](?:legal[\\/]legalPages|home[\\/]landingLinks))\.tsx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'free-tier-policy',
                test: /src[\\/](?:hooks[\\/]useFree(?:SetConfig|TierPolicy)|surfaces[\\/]commerce[\\/]billing[\\/]catalog[\\/]freeTierCopy)\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Co-locate tailwind-merge, clsx, and the thin cn() wrappers so
                // deferred routes pay one request instead of two micro-chunks.
                name: 'tailwind-merge',
                test: /(?:node_modules[\\/](?:tailwind-merge|clsx)[\\/]|packages[\\/](?:design|shared)[\\/]src[\\/]ui[\\/]cn\.ts$|web[\\/]src[\\/]lib[\\/]utils[\\/]cn\.ts$)/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'pricing-anchors',
                test: /src[\\/]surfaces[\\/]commerce[\\/]billing[\\/]pages[\\/]pricingCompareIntent\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'plugin-meta-summary',
                test: /src[\\/](?:core|plugins[\\/]_generated)[\\/]pluginMetaSummary\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // The lookup tables `content/catalog` builds items from. They
                // are always fetched together and never alone, so one chunk
                // costs one request where the default split cost two.
                //
                // MUST rank below `app-initial`. `courseGrouping` imports the
                // taxonomy tables, and those ARE in the entry closure; ranked
                // above, this group would carve them out of the entry chunk and
                // drag the whole thing back onto the boot graph as an eager
                // 20 KiB preload — measured, not hypothetical.
                name: 'catalog-data',
                test: /src[\\/]content[\\/](?:difficultyMeta|courseGrouping|courseCompletion|_generated[\\/]difficultyCalibration)\.ts$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Thin catalog/entitlement access leaves shared by LearnDashboard
                // and Analytics; each imports only the initial entry/shared-boot, so
                // co-locating them avoids tiny micro-chunk requests.
                name: 'learn-catalog-access',
                test: /src[\\/](?:content[\\/](?:unlock|catalogLive)|surfaces[\\/]learning[\\/]learn[\\/]premium[\\/]useMemorizationEntitlement)\.tsx?$/,
                priority: 75,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // The animation runtime package (boards, viz kit, code pieces):
                // ~75 KiB the collaboration board and the problem stages share.
                // Left to the recursive capture of the imported-simulator
                // registry below, it rode that 690 KiB chunk, and the board
                // fetched every simulator to draw one array card. Ranked under
                // `app-initial` so the entry keeps its own members, and above
                // `studioSpineStore` save for `usePlayer`, which that group owns.
                name: 'anim-runtime',
                test: /packages[\\/]anim-runtime[\\/]src[\\/](?!core[\\/]usePlayer\.)/,
                priority: 72,
                includeDependenciesRecursively: false,
              },
              {
                // The Scratch stores, fetched together. The board's code and
                // problem cards (each its own chunk) reach the multi-scratch
                // store without the quick-scratch one, which split them in two
                // and cost the lesson surface an extra request.
                name: 'scratch-stores',
                test: /src[\\/](?:store[\\/]persistence[\\/](?:multiScratchStore|multiScratch[\\/][^\\/]+|scratchTemplates|canonicalInterviewStubs|scratchNoteBlocks)|store[\\/]learn[\\/]quickScratchStore|surfaces[\\/]learning[\\/]learn[\\/]scratch[\\/]drawer[\\/]quickScratchStore)\.ts$/,
                priority: 71,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // WorkspaceRoot's static closure: tiny modules co-located with
                // studioSpineStore so they do not each become their own request.
                //
                // MUST rank below `app-initial`. `includeDependenciesRecursively`
                // is off, so a member that IS in an entry's static closure gets
                // pulled out of the entry chunk while the modules it imports
                // (STORAGE_KEYS, the stores) stay behind — the entry chunk then
                // imports this one and this one imports the entry chunk back.
                // Whichever side of that cycle evaluates second has its exports
                // still uninitialised, and the first top-level read of one throws
                // before React mounts: the whole app served a blank page on
                // `STUDIO_TAB_PERSIST = STORAGE_KEYS.STUDIO_TAB`. Below
                // `app-initial`, eager members stay in the entry chunk with their
                // dependencies and only the lazy-only ones co-locate here, so the
                // edge to the entry chunk runs one way. `check-production-build`
                // fails the build if a cyclic chunk group comes back.
                name: 'studioSpineStore',
                test: /(?:(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/]ui[\\/]useBodyScrollLock\.[jt]sx?$|src[\\/](?:content[\\/]difficultyTint|core[\\/]usePlayer|hooks[\\/]useSoundCues|lib[\\/](?:analytics[\\/]origin|editor[\\/](?:recallEditorSettings|resizeSplit)|memory[\\/](?:memoryLanguageQuizPrompt|memoryLanguageQuizQuestionIds|memoryLanguageStorageKeys)|performance[\\/]animationFrameScheduler|run[\\/]runnerVariantIdentity|utils[\\/](?:completionPercent|relativeTime|useBodyScrollLock|webAudio))|shell[\\/](?:chromeMetrics|copyFeedback)|surfaces[\\/]learning[\\/]learn[\\/](?:marks[\\/]useProblemMarksAccount|memory-room[\\/]decoder[\\/]hotspotPlacement|studio[\\/]prefetchStudioNeighbors|tokens[\\/]tokenActions)|store[\\/](?:persistence[\\/](?:announceStorageKey|memoryLanguageGuestProgress|normalize|scratchViews|sync[\\/](?:requestBudget|syncStatus))|study[\\/]studioStageCarry|user-prefs[\\/](?:bookAppearancePrefs|overviewLayoutPrefs|programmingLanguage)))\.[jt]sx?$)/,
                priority: 70,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name(id: string) {
                  const normalized = id.replace(/\\/g, '/');
                  const has = (s: string) => normalized.indexOf(s) !== -1;
                  if (
                    (has('/packages/shared/src/') ||
                      has('/node_modules/@linearbits/shared/dist/')) &&
                    ['/api/credentialsApi.ts', '/api/coachingApi.ts', '/api/usersApi.ts'].some(
                      (file) => has(file) || has(file.replace(/\.tsx?$/, '.js')),
                    )
                  ) {
                    // Reached through lazy studio/certifications/admin/marketing routes,
                    // never on initial boot. Parking them in their own lazy chunk keeps
                    // them out of both `shared-boot` and the heavy Editor.js/Canvas chunks.
                    return 'shared-lazy-api';
                  }
                  if (
                    (has('/packages/shared/src/') ||
                      has('/node_modules/@linearbits/shared/dist/')) &&
                    [
                      '/catalogSync.ts',
                      '/permissions.ts',
                      '/api/config.ts',
                      '/api/client.ts',
                      '/api/types.ts',
                      '/billing/api.ts',
                      '/billing/helpers.ts',
                      '/billing/types.ts',
                      '/billing/EntitlementsProvider.tsx',
                      // Re-exports the billing leaves above; left unpinned it lands in
                      // the admin billing chunk and the admin chunks import in a cycle.
                      '/api/billingApi.ts',
                    ].some((file) => has(file) || has(file.replace(/\.tsx?$/, '.js')))
                  ) {
                    return 'shared-boot';
                  }
                  // A dependency-free leaf that thirteen modules across as many
                  // routes import. It rode the entry chunk for free while
                  // `content/catalog` was eager; once that moved off the boot
                  // graph it became a 130-byte chunk of its own, i.e. one extra
                  // request per route for nothing. Park it back in the boot
                  // chunk rather than pay for it everywhere.
                  if (
                    has('/src/lib/utils/clamp.ts') ||
                    has('/src/lib/utils/codePoints.ts') ||
                    has('/src/lib/utils/plural.ts') ||
                    has('/src/lib/utils/trimToNull.ts') ||
                    has('/src/lib/extensions/events.ts')
                  ) {
                    return 'shared-boot';
                  }
                  // Same trap, same shape: a dependency-free leaf (one
                  // `useSyncExternalStore` over `prefers-reduced-motion`) that a
                  // dozen modules across as many routes import, so unpinned it
                  // becomes a per-route request for a couple of hundred bytes.
                  if (has('/src/lib/utils/useReducedMotion.ts')) return 'shared-boot';
                  if (
                    has('/src/components/shared/ContentMark.tsx') ||
                    has('/src/lib/editor/languageAliases.ts') ||
                    has('/src/lib/programmingLanguage.ts')
                  ) {
                    return 'shared-boot';
                  }
                  if (has('node_modules')) {
                    if (
                      has('/node_modules/react/') ||
                      has('/node_modules/react-dom/') ||
                      has('/node_modules/scheduler/')
                    )
                      return 'react';
                    // Icons are grouped above: $initial ones in `lucide-initial`,
                    // the rest in the shared `lucide` chunk. Left to fall through
                    // here they did not "stay with their owning route" — each one
                    // became its own ~150-byte chunk (164 across the build).
                    if (has('/node_modules/lucide-react/')) return null;
                    if (
                      has('/node_modules/@tanstack/react-query/') ||
                      has('/node_modules/@tanstack/query-core/')
                    )
                      return 'react-query';
                    if (has('@xyflow')) return 'xyflow';
                    // yjs / lib0 are the `yjs-collab` group above. The provider
                    // is imported only when a board goes live: a solo board
                    // needs the document, not the socket.
                    if (has('/node_modules/@hocuspocus/')) return 'hocuspocus';
                    if (has('/mermaid/node_modules/elkjs/')) return 'mermaid-elkjs';
                    if (has('/elkjs/')) return 'elkjs';
                    // One chunk per editor grammar. languageExtension.ts loads each
                    // pack with its own dynamic import; folding the packs (and their
                    // @lezer grammars) into the shared `codemirror` bucket below made
                    // every language download all four.
                    for (const lang of EDITOR_GRAMMAR_PACKS) {
                      if (has(`/@codemirror/lang-${lang}/`) || has(`/@lezer/${lang}/`)) {
                        return `codemirror-lang-${lang}`;
                      }
                    }
                    if (has('/@replit/codemirror-vim/')) return 'codemirror-vim';
                    if (has('/@codemirror/') || has('/codemirror/') || has('/@lezer/'))
                      return 'codemirror';
                    return null;
                  }
                  // React.lazy route boundaries own app-source splitting. Manual route buckets
                  // pull their transitive dependencies together and defeat those boundaries.
                  if (has('/content/_generated/problemBriefs')) return 'content-problem-briefs';
                  if (has('/plugins/_generated/pluginMetaSummary')) return null;
                  if (has('/plugins/_generated/')) return 'plugins-generated-meta';
                  if (has('/styles/themes/sources/')) return 'theme-sources';
                  if (has('/anim-animations/src/imported/prepManifest'))
                    return 'plugins-prep-manifest';
                  if (has('/anim-animations/src/imported/manifest'))
                    return 'plugins-imported-manifest';
                  if (has('/anim-animations/src/imported/ports/')) return 'plugins-imported-ports';
                  if (has('/anim-animations/src/imported/practice/'))
                    return 'plugins-imported-practice';
                  if (has('/anim-animations/src/imported/story/')) return 'plugins-imported-story';
                  if (has('/anim-animations/src/imported/prepSimulators/')) return null;
                  if (has('/anim-animations/src/imported/simulators/')) return null;
                  if (has('/anim-animations/src/imported/prep')) return 'plugins-prep-runtime';
                  if (has('/anim-animations/src/imported/')) return 'plugins-imported-runtime';
                  return null;
                },
                priority: 90,
              },
              {
                // These lazy registries import shared boot code. Above
                // app-initial, their recursive closure bloats the PWA precache;
                // below it, the import edges remain one way. Only the registries
                // belong here: `problems/` and `alternatives/` hold one lazily
                // imported simulator per file, and grouping those would download
                // every simulator to open one problem.
                name(id: string) {
                  const registry =
                    /\/anim-animations\/src\/imported\/(prepSimulators|simulators)\/(?:index|runtime|alternativeRuntime)\.ts$/.exec(
                      id.replace(/\\/g, '/'),
                    );
                  if (!registry) return null;
                  return registry[1] === 'prepSimulators'
                    ? 'plugins-prep-sim-registry'
                    : 'plugins-imported-sim-registry';
                },
                priority: 70,
              },
              {
                name: 'learn-navigation',
                test: /src[\\/](?:content[\\/](?:interviewCompanies|techInterviewQuestions)|hooks[\\/](?:useAppLink|useDocumentTitle)|lib[\\/](?:extensions[\\/]packTrackSections|hooks[\\/]useTimedKey|navigation[\\/](?:interviewQuestionRoute|learnMapRoute))|shell[\\/]chrome[\\/]sidebarSections)\.ts$/,
                priority: 69,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'learn-shared-leaves',
                // Co-locate dependency-free / boot-leaf helpers shared by LearnDashboardContent
                // and AnalyticsPage below `app-initial` so Rolldown does not emit a separate
                // 100–600 byte HTTP request per micro-module on lazy route entry.
                test: /(?:(?:node_modules[\\/]@linearbits[\\/](?:design|shared)[\\/]dist|packages[\\/](?:design|shared)[\\/]src)[\\/](?:api[\\/]learningContracts|assets[\\/](?:catalog-url|config)|ui[\\/](?:confirmPhrase|focusable|imeComposing))\.[jt]s$|src[\\/](?:content[\\/](?:microCodingCourses|problemBriefPoints)|domain[\\/]learn[\\/]reviewQueue|lib[\\/](?:integrations[\\/]aiProviderLabels|navigation[\\/]scrollToBillingAnchor|progression[\\/]serverLevelProgress|utils[\\/](?:currencyMinorUnits|escapeRegExp|rovingFocus|scrollDidMove))|platform[\\/]api[\\/](?:learningActivityApi|learningRemindersApi|query[\\/]liveQuery)|store[\\/](?:createKeyedStore|guestPersistence[\\/]localId|learn[\\/]firstRunLearner)|surfaces[\\/](?:career[\\/]interview[/]study[\\/]studyBoardHandoff|learning[\\/]learn[\\/]dashboard[\\/]interviewCountdown))\.[jt]sx?$)/,
                priority: 69,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'seo-routes',
                // Co-locate `useSeoRoute` with `lib/seo/routes` (and the rows generated
                // from the pages' `*.route.ts`) since `useSeoRoute` always imports
                // `routes.ts`, avoiding an extra tiny chunk in PWA core precache.
                test: /src[\\/](?:hooks[\\/]useSeoRoute|lib[\\/]seo[\\/](?:routes|routeSeo\.generated))\.[jt]s$/,
                priority: 69,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name: 'design-extended-ui',
                // Extended studio primitives shared across erp-core and lazy shells.
                // Below `app-initial` so boot stays clean, above `erp-core` so
                // Rolldown cannot hoist one into ErpRouterShell and form a cycle.
                test: /(?:packages[\\/]design[\\/]src|node_modules[\\/]@linearbits[\\/]design[\\/]dist)[\\/]ui[\\/](?:AlertError|AuditDiffViewer|LiveButton|NoPermission|NoSearchResults)\.[jt]sx?$/,
                priority: 68,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name(id: string) {
                  return erpSuiteHelpers.platformLibChunkNameForId(id.replace(/\\/g, '/'));
                },
                priority: 67,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name(id: string) {
                  return erpSuiteHelpers.coreChunkNameForId(id.replace(/\\/g, '/'));
                },
                priority: 66,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                name(id: string) {
                  return erpSuiteHelpers.suiteChunkNameForId(id.replace(/\\/g, '/'));
                },
                priority: 65,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
              {
                // Heavy lazy vendor libraries ranked below `app-initial` without recursive
                // dependency capture so they never pull shared runtime helpers out of boot.
                name(id: string) {
                  const normalized = id.replace(/\\/g, '/');
                  if (!normalized.includes('/node_modules/')) return null;
                  if (normalized.includes('/node_modules/@sentry/')) return 'vendor-sentry';
                  if (normalized.includes('/node_modules/pdfjs-dist/')) return 'vendor-pdfjs';
                  if (
                    normalized.includes('/node_modules/@pdf-lib/fontkit/') ||
                    normalized.includes('/node_modules/fontkit/')
                  ) {
                    return 'vendor-fontkit';
                  }
                  if (normalized.includes('/node_modules/pdf-lib/')) return 'vendor-pdf-lib';
                  return null;
                },
                priority: 64,
                minSize: 0,
                includeDependenciesRecursively: false,
              },
            ],
          },
        },
      },
    },
  };
});
