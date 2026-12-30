// The sibling suites ("apps") this host mounts, one record per app.
//
// vite.config.ts, the vitest.<suite>.config.ts release configs, eslint.config.js,
// knip.js, the orphan, unused-export and dead-CSS gates, and the host tests
// that read suite source resolve every suite path from here.
// siblingSuites.test.mjs holds the files that cannot import this one to it:
// tsconfig.json `paths`, the Tailwind sources in src/styles/app-utilities.css,
// the root Dockerfile, the release gate and stager, the workspace manifest and
// CI checkout, each suite's release test config and script, and its lazy
// route and core module. To mount another app: add its record and its stub
// folder, then add whatever that test names.

import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * `id` is also the suite's core module id. `repo` is the checkout beside
 * linear-bits. `mounts` map an import alias to a folder in it; when the suite
 * is detached every alias points at `stubDir` (relative to web/). A mount with
 * `stub` has a typed twin there, mirrored in tsconfig.json `paths`, kept live
 * by the orphan gate, and sealed from static host imports by lint.
 * `modulesDir` holds its `<domain>/<id>/module.ts` platform modules,
 * `graphDirs` are its source roots (what the orphan, unused-code and dead-CSS
 * gates count as consumers of host code), `testDirs` hold its release tests,
 * and `requiredDirs` must exist when `requireEnv` is set for a build.
 * `hostSeams` are host modules (relative to web/) that only the suite's own
 * source imports, so the orphan gate excuses them while the suite is detached.
 */
export const SIBLING_SUITES = Object.freeze([
  {
    id: 'erp',
    title: 'ERP',
    repo: 'linear-erp',
    inRepoDir: null,
    requireEnv: 'LINEARBITS_REQUIRE_ERP_SOURCE',
    stubDir: 'src/lib/erpPlatform/unavailableErp',
    modulesDir: 'web/modules',
    mounts: [
      { alias: '@erp', dir: 'web/apps/erp', stub: true, hostContract: false },
      { alias: '@erp-platform', dir: 'web/erpPlatform', stub: true, hostContract: false },
      {
        alias: '@linearbits/erp-shared',
        dir: 'packages/erp-shared',
        stub: false,
        hostContract: false,
      },
      // The ERP's data add-ons, mounted from their TypeScript source.
      {
        alias: '@linearbits/industry-packs',
        dir: 'addons/industry-packs/src',
        stub: false,
        hostContract: false,
      },
      {
        alias: '@linearbits/label-templates',
        dir: 'addons/label-templates/src',
        stub: false,
        hostContract: false,
      },
      {
        alias: '@linearbits/locale-egypt',
        dir: 'addons/locale-egypt/src',
        stub: false,
        hostContract: false,
      },
    ],
    requiredDirs: [
      'web/apps/erp',
      'web/erpPlatform',
      'web/modules',
      'packages/erp-shared',
      'addons/industry-packs/src',
      'addons/label-templates/src',
      'addons/locale-egypt/src',
    ],
    graphDirs: [
      'web',
      'packages/erp-shared',
      'addons/industry-packs/src',
      'addons/label-templates/src',
      'addons/locale-egypt/src',
    ],
    testDirs: ['web/apps/erp', 'web/erpPlatform', 'web/modules'],
    hostSeams: ['src/lib/extensions/erpContributions.ts', 'src/lib/navigation/platformModules.ts'],
  },
  {
    id: 'jobs',
    title: 'Jobs',
    repo: 'linear-job',
    inRepoDir: null,
    requireEnv: 'LINEARBITS_REQUIRE_JOBS_SOURCE',
    stubDir: 'src/lib/jobsPlatform/unavailableJobs',
    modulesDir: 'web/modules',
    mounts: [
      { alias: '@jobs', dir: 'web/apps/jobs', stub: true, hostContract: false },
      { alias: '@jobs-platform', dir: 'web/jobsPlatform', stub: true, hostContract: false },
      {
        alias: '@linearbits/jobs-contracts',
        dir: 'web/host-contracts',
        stub: true,
        hostContract: true,
      },
    ],
    requiredDirs: ['web/apps/jobs', 'web/jobsPlatform', 'web/host-contracts', 'web/modules'],
    graphDirs: ['web'],
    testDirs: ['web/apps/jobs', 'web/jobsPlatform', 'web/modules'],
    hostSeams: ['src/lib/integrations/extensionStores.ts'],
  },
  {
    // The Memory Language reader, the memory rooms and the Memory House. The
    // room kernel other Learn features embed stays in Learn, and so do the
    // generators and the files they write.
    id: 'memory-language',
    title: 'Memory Language',
    repo: 'linear-memory-language',
    inRepoDir: null,
    requireEnv: 'LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE',
    stubDir: 'src/lib/memory/unavailableMemoryLanguage',
    modulesDir: 'web/modules',
    mounts: [
      { alias: '@memory', dir: 'web/apps/memory-language', stub: true, hostContract: false },
      { alias: '@memory-platform', dir: 'web/memoryPlatform', stub: true, hostContract: false },
    ],
    requiredDirs: ['web/apps/memory-language', 'web/memoryPlatform', 'web/modules'],
    graphDirs: ['web'],
    testDirs: ['web/apps/memory-language', 'web/memoryPlatform', 'web/modules'],
    hostSeams: [
      'src/content/_generated/depthRoomLanguageSteps.ts',
      'src/content/_generated/memoryLanguagePublicInferences2026_10_24.ts',
      'src/content/_generated/memoryLanguageQuizImages.ts',
      'src/content/_generated/memoryRoomPublicCast.ts',
      'src/content/_generated/twoPointerFamilyCodeShare.ts',
      'src/content/cipherArt.ts',
      'src/content/memory/twoSumSortedWoodenRodNotes.ts',
      'src/content/memoryRoomGrammar/grammarModel.ts',
      'src/platform/api/memoryRoomDefaultApi.ts',
      'src/lib/echoes/pairSimilarity.ts',
      'src/lib/memory/bigONotationArt.ts',
      'src/lib/memory/cipherArtGeometry.ts',
      'src/lib/memory/memoryLanguageCoreChapterIds.ts',
      'src/lib/memory/memoryLanguageSigns.ts',
      'src/lib/utils/rovingFocus.ts',
      'src/surfaces/learning/learn/memory-room/decoder/roomDecodeRegistry.ts',
      'src/surfaces/learning/learn/memory-room/study/depthLadder.ts',
      'src/surfaces/learning/learn/memory-room/study/languageStepCheck.ts',
      'src/surfaces/learning/learn/memory-room/study/memoryRoomSolutions.ts',
      'src/surfaces/learning/learn/memory-room/study/roomCodeCues.ts',
      'src/surfaces/learning/learn/orbit/OrbitReactionBar.tsx',
    ],
  },
]);

/**
 * Every suite with its paths made absolute for the `web/` folder at `webRoot`.
 * A mount's `root` is where its alias points: the sibling source when checked
 * out, else the stub folder.
 *
 * @param {string} webRoot
 */
export function resolveSiblingSuites(webRoot) {
  return SIBLING_SUITES.map((suite) => {
    const repoRoot = suite.inRepoDir
      ? path.resolve(webRoot, '..', suite.inRepoDir)
      : path.resolve(webRoot, '../..', suite.repo);
    const stubRoot = path.join(webRoot, suite.stubDir);
    const inRepo = (dir) => path.join(repoRoot, dir);
    return {
      id: suite.id,
      title: suite.title,
      repo: suite.repo,
      inRepoDir: suite.inRepoDir,
      requireEnv: suite.requireEnv,
      repoRoot,
      stubRoot,
      modulesDir: inRepo(suite.modulesDir),
      requiredDirs: suite.requiredDirs.map(inRepo),
      graphDirs: suite.graphDirs.map(inRepo),
      testDirs: suite.testDirs.map(inRepo),
      hostSeams: [...suite.hostSeams],
      mounts: suite.mounts.map((mount) => {
        const sourceDir = inRepo(mount.dir);
        return {
          alias: mount.alias,
          stub: mount.stub,
          sourceDir,
          root: existsSync(sourceDir) ? sourceDir : stubRoot,
        };
      }),
    };
  });
}

/**
 * The resolved suite with this id.
 *
 * @param {string} webRoot
 * @param {string} id
 */
export function resolveSiblingSuite(webRoot, id) {
  const suite = resolveSiblingSuites(webRoot).find((entry) => entry.id === id);
  if (!suite) throw new Error(`Unknown sibling suite "${id}"`);
  return suite;
}

export function isSiblingMountAttached(suites, alias) {
  const match = suiteMountFor(suites, alias);
  if (!match || match.rest) throw new Error(`Unknown sibling mount "${alias}"`);
  return match.mount.root === match.mount.sourceDir;
}

/**
 * The mount whose alias owns `specifier` (`@erp/kit/x` belongs to `@erp`, not
 * `@erp-platform`), with the path below the alias.
 *
 * @param {ReturnType<typeof resolveSiblingSuites>} suites
 * @param {string} specifier
 */
export function suiteMountFor(suites, specifier) {
  for (const suite of suites) {
    for (const mount of suite.mounts) {
      if (specifier === mount.alias) return { suite, mount, rest: '' };
      if (specifier.startsWith(`${mount.alias}/`)) {
        return { suite, mount, rest: specifier.slice(mount.alias.length + 1) };
      }
    }
  }
  return null;
}

/**
 * The directories of a suite that are missing from its checkout.
 *
 * @param {{ requiredDirs: string[] }} suite
 * @param {string[]} [dirs]
 */
export function missingSuiteDirs(suite, dirs = suite.requiredDirs) {
  return dirs.filter((directory) => !existsSync(directory));
}
