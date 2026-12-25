import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverInstalledNpmPacks } from '../scripts/sync-installed-packs.mjs';
import { collectExternalImportInventory } from './scripts/gates/externalExportConsumers.mjs';
import { SIBLING_SUITES, resolveSiblingSuites } from './scripts/lib/siblingSuites.mjs';

const discoveredPackDeps = discoverInstalledNpmPacks().map((pack) => pack.packageName);
const root = dirname(fileURLToPath(import.meta.url));
const external = collectExternalImportInventory({
  root,
  sourceRoots: resolveSiblingSuites(root).flatMap((suite) => suite.graphDirs),
  configPath: resolve(root, 'tsconfig.json'),
});
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
for (const name of Object.keys(manifest.dependencies).filter((name) =>
  name.startsWith('@linearbits/'),
)) {
  const installed = JSON.parse(
    readFileSync(resolve(root, `../node_modules/${name}/package.json`), 'utf8'),
  );
  for (const dependency of Object.keys({
    ...installed.dependencies,
    ...installed.peerDependencies,
  })) {
    external.dependencies.add(dependency);
  }
}
const externalDependencies = Object.keys({
  ...manifest.dependencies,
  ...manifest.devDependencies,
}).filter(
  (name) =>
    external.dependencies.has(name) ||
    (name.startsWith('@types/') && external.dependencies.has(name.slice(7).replace('__', '/'))),
);

export default {
  entry: [
    'scripts/**/*.{mjs,mts}',
    'server/**/*.{mjs,mts}',
    'server/judge/judgeHarness.entry.ts',
    'src/**/*.test.{ts,tsx}',
    'src/**/*.route.ts',
    ...SIBLING_SUITES.map((suite) => `${suite.stubDir}/**/*.{ts,tsx}`),
    // Generated host seams imported by sibling suites (e.g. memory-language) whose dynamic shards knip must traverse.
    'src/content/_generated/depthRoomLanguageSteps.ts',
    '../.husky/pre-commit',
  ],
  project: ['src/**/*.{ts,tsx}', 'scripts/**/*.{mjs,mts}', 'server/**/*.{ts,mts}'],
  vite: { config: [] },
  vitest: { config: [] },
  ignore: [
    'src/content/_generated/echoConceptSources.ts',
    'src/surfaces/learning/learn/dashboard/analytics/**',
    'src/shell/{search,workspace}/index.ts',
    'src/surfaces/career/calendly/index.ts',
    'src/surfaces/collaboration/collab/yjs/index.ts',
    'src/surfaces/learning/learn/studio/index.ts',
    'src/platform/api/queries/__templates/**',
  ],
  ignoreIssues: {
    ...Object.fromEntries(
      [...external.consumers.keys()].map((path) => [relative(root, path), ['files']]),
    ),
    'src/**/_generated/**': ['exports', 'types'],
    'src/**/*.generated.ts': ['exports', 'types'],
  },
  ignoreDependencies: [
    ...externalDependencies,
    'mermaid',
    'lint-staged',
    // Installed at repo root devDependencies and consumed by web/test/msw.ts.
    'msw',
    // Referenced via @font-face url(...) in ../linear-erp/web/modules/sales/price-tags/fontFaces.css (knip ignores .css).
    '@fontsource/archivo-black',
    '@fontsource/inter',
    ...discoveredPackDeps.filter((name) => name !== '@linearbits/course-math'),
  ],
  ignoreUnresolved: ['scripts/generators/lint-memory-room-inferences.mts'],
  ignoreBinaries: ['go', 'gofmt', 'serve', 'uv'],
};
