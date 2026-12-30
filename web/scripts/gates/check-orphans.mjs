#!/usr/bin/env node
// Orphan-module check (#97).  tsc happily compiles a file that nothing imports,
// so dead modules pile up silently after refactors. This walks the import graph
// from the entry point and flags any src/*.ts(x) that is never reached.
//   npm run check-orphans            (exit 1 if orphans found)

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';
import { resolveSiblingSuites, suiteMountFor } from '../lib/siblingSuites.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const srcDir = join(root, 'src');
const suites = resolveSiblingSuites(root);
const ENTRIES = ['src/main.tsx', 'src/main.ts'];
const EXTS = ['.ts', '.tsx'];
const TEST_ONLY_VISUAL_MODULES = new Set([
  'src/surfaces/collaboration/games/shell/ui/PanelGuard.tsx',
  // Admin console test scaffolding. Test files are excluded from the walk, so
  // their only importers are invisible to it.
  'src/surfaces/platform/admin/test/memoryStorage.ts',
  'src/surfaces/platform/admin/test/consoleChannels.tsx',
  'src/surfaces/platform/admin/modules/feedback/__fixtures__/liveFeedbackPayload.ts',
  'src/surfaces/platform/admin/modules/flags/__fixtures__/flagSnapshot.ts',
  // Board test helper: opens a folded menu group to reach an item.
  'src/surfaces/career/interview/board/boardMenuTestUtils.ts',
  // Whiteboard e2e suite helpers (payload builders, Yjs peers).
  'src/surfaces/career/interview/board/e2e/e2eTestUtils.ts',
  // Memory room tests read authoring previews from the memory-language sibling.
  'src/surfaces/learning/learn/memory-room/memoryScenePreviews.testSupport.ts',
  // Company plan payload builders shared by the enterprise and billing section tests.
  'src/surfaces/commerce/billing/enterprise/companyFixtures.testSupport.ts',
]);

const TEST_ONLY_CONTRACT_MODULES = new Set([
  'src/content/dojo/problem/loadProblemDojoDefinition.ts',
  'src/lib/_generated/discoveredErpPacks.ts',
  // OSS fallback role taxonomy mirror used by siteConfig.test.ts when ../linear-job is absent.
  'src/lib/jobsPlatform/unavailableJobs/shell/jobs/data/roleTaxonomy.ts',
  // Reference module: underscore folders are excluded from module discovery, so
  // only the contract tests (shell/extensions) load it.
  'src/modules/workspace/_starter/AdminPanel.tsx',
  'src/modules/workspace/_starter/HomePage.tsx',
  'src/modules/workspace/_starter/Panel.tsx',
  'src/modules/workspace/_starter/SettingsTab.tsx',
  'src/modules/workspace/_starter/StudioDrawer.tsx',
  'src/modules/workspace/_starter/module.ts',
  'src/content/companyInterviewData.testSupport.ts',
  'src/content/_generated/memoryRoomGrammar.ts',
  'src/content/curriculumContract.ts',
  'src/content/integrity.ts',
  'src/content/itemStatus.ts',
  'src/content/patternQuests/validate.ts',
  'src/content/quizFromApi.ts',
  'src/domain/learn/rollup.ts',
  'src/surfaces/learning/learn/studio/studioEvidence.ts',
  // Statistical-readiness policy: unit-tested after CatalogItemGate took the
  // live path.
  'src/domain/learn/personalizationPolicy.ts',
  // The live/fallback merge helper is exercised by techSkillsLive.test.ts.
  'src/content/mergeById.ts',
  // Pattern-memory music cues: consumed by patternMemoryScenes.test.ts after
  // the notebook scene dialog stopped importing the signature table.
  'src/surfaces/learning/learn/studio/notebook/pattern-memory/patternMusicSignatures.ts',
  // The catalog ../linear-memory-language/docs/TECHNICAL_CAST.md names as owner of its
  // eleven guest sheets. Its public gallery went with the 2026-10-24 private
  // authoring split; memoryLanguageTechnicalCast.test.ts keeps it in step with
  // the doc and the shipped sheets.
  'src/lib/memory/memoryLanguageTechnicalCast.ts',
  // The boot hero plate index.html preloads by hand; LandingMetadata.test.ts
  // keeps the inline markup in step with it after the /start walk retired.
  'src/surfaces/account/onboarding/rooms/firstRoomPreview.ts',
  // Frozen public-preview API schema validator, covered by publicProblemPreviewCollection.test.ts.
  'src/surfaces/learning/learn/public-problems/publicProblemPreviewCollection.ts',
]);

// Generated under src/ so Vite/@ aliases resolve for scripts and the judge
// server, but never imported from the browser entry graph (and must not be).
const SERVER_TOOLING_MODULES = new Set([
  'src/content/dojo/problem/problemDojoCatalog.ts',
  // Builds public/spa-routes.json, the production server's path allowlist
  // (scripts/generators/build-route-manifest.mts). No browser module needs it.
  'src/lib/navigation/spaRoutes.ts',
  // Build-time parser + showcase deriver for ../linear-memory-language/docs/memory-room-grammar.md
  // (scripts/generators/build-memory-room-grammar.mts). Since the 2026-10-24 private authoring
  // split no public page imports them or their generated outputs,
  // src/content/_generated/memoryRoomGrammar.ts and memoryLanguageShowcase.ts; only the admin
  // Memory Language review runs the parser, on the grammar the API serves it.
  'src/content/memoryRoomGrammar/parseGrammarMarkdown.ts',
  'src/content/memoryRoomGrammar/buildShowcase.ts',
  // Build-time inference parser + selector: scripts/generators/build-memory-room-specs.mts
  // parses the grammar's inference rows and buildShowcase picks from them. The
  // browser reads only the generated specs and showcase.
  'src/lib/memory/roomInferences.ts',
  'src/content/memoryRoomGrammar/selectInferences.ts',
  'src/lib/run/hiddenCases.generated.ts',
  'src/lib/run/javaRunnerSupport.generated.ts',
  'src/lib/run/judgeSupport.generated.ts',
  'src/plugins/packCurriculum.ts',
]);

/**
 * Explicit roots for authored/test/tooling graphs that must stay out of the
 * browser entry graph but are still maintained by tests and export scripts.
 * Their dependencies are allowed only when reachable from one of these roots;
 * an unrelated dead module still fails this check.
 */
const NON_BROWSER_GRAPH_ENTRIES = new Set([
  // Doodle layout rules: scribbleSpecs.test.ts checks problem specs with them and
  // scripts/lib/packLessonBookChecks.mts checks course-pack lesson doodles.
  'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpecRules.ts',
  'src/content/story/worlds.ts',
  'src/plugins/authoringCatalog.testSupport.ts',
  'src/content/allowlists/memoryRoomSimilarEdges.ts',
  'src/content/allowlists/similarProblemsCoverage.ts',
  'src/content/checkpoints/index.ts',
  'src/content/dojo/problem/problemDojoAuthoring.testSupport.ts',
  'src/content/romanNumeralPitfall.ts',
  'src/lib/utils/importNativeGeneratedModule.testSupport.ts',
  'src/lib/utils/migrationSeedRows.testSupport.ts',
  'src/content/lessons/index.ts',
  'src/content/memoryRoomSpecs.ts',
  // The chapters generator's detached fallback for @memory/reader/memoryLanguageQuizData.
  'src/lib/memory/unavailableMemoryLanguage/reader/memoryLanguageQuizData.ts',
  'src/content/patternQuests/index.ts',
  'src/content/_generated/codeEchoes.ts',
  'src/content/_generated/echoConceptSources.ts',
  'src/content/_generated/problemMemoryRoomIndex.ts',
  'src/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport.ts',
  // SEO asset export (scripts/generators/build-seo-assets.mts) and catalog lint/export scripts.
  // The browser reads the generated shells, not these authoring modules.
  'src/content/problemReference.ts',
  'src/content/problemTitleRules.ts',
  'src/lib/seo/cmsPagesFromMigrations.ts',
  'src/lib/seo/cmsMigrationFiles.testSupport.ts',
  'src/content/publicProblemPreviewAuthoring.ts',
  'src/surfaces/learning/learn/public-problems/publicStatement.ts',
  // Merged shard views are used by tests and generators; browser code loads individual shards.
  'src/content/_generated/publicProblemStatementMetadata.ts',
  'src/content/_generated/readTierPublicBriefs.ts',
  'src/lib/run/runnerVariantSupport.generated.ts',
  'src/surfaces/learning/panels/problem/animationCodeFocusAuto.generated.ts',
  // Memory Language authoring data, kept out of public chunks since the
  // 2026-10-24 private split: the showcase carries the authoring limits and the
  // book metadata the withdrawn download path, both markers that
  // strip-private-memory-language-2026-10-24.mjs --verify rejects. The book,
  // cipher-art and public-quiz generators and their tests read them (the cipher
  // entries feed build-memory-language-book.mts); the leak check below fails if
  // the browser graph reaches them again.
  'src/content/_generated/memoryLanguageShowcase.ts',
  'src/content/_generated/memoryLanguageBook.ts',
  'src/content/cipherEntries.ts',
  // Build-time SEO / shell asset helpers consumed by build-seo-assets and tests
  // after standalone public gallery and Pattern Verse pages consolidated into /learn/memory.
  'src/content/publicProblemGalleryLayout.ts',
  'src/surfaces/learning/learn/pattern-verse/patternVerseCharacters.ts',
]);

/**
 * Scene Book authoring source: the TS volumes, their problem records, and the
 * aggregate that assembles them.
 *
 * Unreachable from the browser entry graph BY DESIGN, and the one allowlist here
 * where being reachable is the bug. Scene prose is a paid payload; while these
 * modules were imported by app code they shipped inside a public JS chunk that
 * anyone could read by fetching its URL. `npm run export-scene-book` now carries
 * them to the backend, which serves them only to holders of `problem_scenes`.
 *
 * `npm run check-scene-book` is what keeps them honest — it fails when the
 * exported JSON drifts from these files, so they cannot rot unnoticed just
 * because nothing in src/ imports them.
 */
/**
 * A page's `defineRoute` declaration. Build-time source by design: the route
 * manifest generator reads it and writes the tables the browser imports, so a
 * page's SEO copy and nav metadata stay off the boot graph.
 * `npm run check:route-manifest` fails when a declaration and those tables drift.
 */
function isRouteDeclaration(path) {
  return path.endsWith('.route.ts');
}

/**
 * Copy-me starting points for a new server-state resource, described in the
 * folder's README. They stay under src/ so typecheck and lint keep them valid,
 * and nothing imports them until they are copied.
 */
function isQueryTemplate(path) {
  return path.startsWith('src/platform/api/queries/__templates/');
}

function isSceneAuthoringSource(path) {
  return (
    path.startsWith('src/surfaces/learning/learn/scenes/volumes/') ||
    path.startsWith('src/surfaces/learning/learn/scenes/problems/') ||
    path === 'src/surfaces/learning/learn/scenes/sceneBookData.ts'
  );
}

/**
 * Doodle explainer specs and their test-only render support.
 *
 * Unreachable from the browser entry graph BY DESIGN, for the same reason as
 * the Scene Book source: each spec carries a verbatim reference solution, and
 * `scribbleExplainers.ts` only globs them when `import.meta.env.MODE` is `test`
 * so no public chunk can ship them. The scribble spec tests keep them honest.
 */
function isScribbleSpecSource(path) {
  return (
    path.startsWith('src/surfaces/learning/learn/studio/notebook/scribble/specs/') ||
    path === 'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleScope.ts' ||
    path === 'src/surfaces/learning/learn/studio/notebook/scribble/spec/specRenderShard.tsx' ||
    path ===
      'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpecContract.testSupport.ts' ||
    path ===
      'src/surfaces/learning/learn/studio/notebook/scribble/spec/seedAlternates.testSupport.ts'
  );
}

/**
 * Built and tested, not yet mounted on a route. These are staged for wiring —
 * remove an entry the moment its module is imported from the live tree, so this
 * list stays a short to-do rather than a graveyard.
 */
const PENDING_WIRE_UP_MODULES = new Set([
  // MIT Tiptap block editor + Draft.js compatibility converter staged for Draft.js cutover.
  'src/components/shared/TiptapBlockEditor.tsx',
  'src/components/shared/tiptapDraftCompat.ts',
  // MIT single-WASM QuickJS sandbox staged to replace AsyncFunction in jsWorkerRunner.ts.
  'src/lib/run/quickJsRunner.ts',
]);

/**
 * Host modules only a sibling suite's own source imports. While that suite is
 * detached nothing in tree reaches them or the host modules they import, so
 * both are explained, not orphaned.
 */
const DETACHED_SUITE_HOST_SEAMS = new Set(
  suites
    .filter((suite) => suite.mounts.some((mount) => mount.stub && mount.root === suite.stubRoot))
    .flatMap((suite) => suite.hostSeams),
);

function rel(file) {
  return relative(root, file).replace(/\\/g, '/');
}

function isSourceModule(_path, name) {
  return (
    EXTS.some((ext) => name.endsWith(ext)) &&
    !name.endsWith('.d.ts') &&
    !/\.test\.(t|j)sx?$/.test(name)
  );
}

/** The file an import base names, trying it as-is, with an extension, then as a folder index. */
function resolveBase(base) {
  const candidates = [
    base,
    ...EXTS.map((e) => base + e),
    ...EXTS.map((e) => join(base, 'index' + e)),
  ];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

/** The suite mount a sub-path specifier (`alias/...`) belongs to; a bare alias is not followed. */
function subpathMount(spec) {
  const found = suiteMountFor(suites, spec);
  return found && spec !== found.mount.alias ? found : null;
}

/** Resolve a relative or `@/`/`@admin/`/suite-aliased import specifier to an absolute file path. */
function resolveImport(fromFile, spec) {
  // `@admin/` and the sibling-suite aliases first: they are longer prefixes
  // than `@/`, and the console's and each suite's whole internal graphs are
  // wired with them. Without this the walker cannot cross the alias and
  // declares every module dead.
  if (spec.startsWith('@admin/'))
    return resolveBase(resolve(srcDir, 'surfaces/platform/admin', spec.slice('@admin/'.length)));
  const mounted = subpathMount(spec);
  if (mounted) {
    const { mount, rest } = mounted;
    return resolveBase(resolve(mount.stub ? mount.root : mount.sourceDir, rest));
  }
  if (spec.startsWith('@/')) return resolveBase(resolve(srcDir, spec.slice(2))); // '@/' → src/
  if (spec.startsWith('.')) return resolveBase(resolve(dirname(fromFile), spec));
  return null;
}

/** The sibling file an import reaches, plus its stub twin so the detached build's stubs stay live. */
function resolveImportVariants(fromFile, spec) {
  const resolved = resolveImport(fromFile, spec);
  const mounted = subpathMount(spec);
  const fallback = mounted?.mount.stub
    ? resolveBase(resolve(mounted.suite.stubRoot, mounted.rest))
    : null;
  return [resolved, fallback].filter(Boolean);
}

const files = walkFiles(srcDir, isSourceModule).sort();
const graphFiles = [
  ...files,
  ...suites
    .flatMap((suite) => suite.graphDirs)
    .flatMap((directory) => (existsSync(directory) ? walkFiles(directory, isSourceModule) : [])),
].sort();

/** Resolve a Vite `import.meta.glob('./pat/*.tsx')` pattern to the matching files. */
function resolveGlob(fromFile, pattern) {
  if (!pattern.startsWith('.')) return [];
  const absPattern = resolve(dirname(fromFile), pattern);
  const rx = new RegExp(
    '^' +
      absPattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&') // escape regex metachars (leaves * and /)
        .replace(/\*\*/g, '__GLOBSTAR__') // ** placeholder
        .replace(/\*/g, '[^/]*') // * → one path segment
        .replace(/__GLOBSTAR__/g, '.*') + // ** → any depth
      '$',
  );
  return graphFiles.filter((c) => rx.test(c));
}

const importRe =
  /\b(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const sideEffectImportRe = /\bimport\s*['"]([^'"]+)['"]/g;
const globRe = /import\.meta\.glob\s*(?:<[^>]*>)?\s*\(\s*['"]([^'"]+)['"]/g;
// The array form: import.meta.glob(['./a/*.ts', '!./a/_*.ts']) — '!' entries exclude.
const globArrayRe = /import\.meta\.glob\s*(?:<[^>]*>)?\s*\(\s*\[([^\]]*)\]/g;
const importMetaUrlRe = /\bnew\s+URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g;
const graph = new Map(); // file -> Set(imported files)
const sources = new Map();
for (const f of graphFiles) {
  const src = readFileSync(f, 'utf8');
  sources.set(f, src);
  const deps = new Set();
  let m;
  while ((m = importRe.exec(src))) {
    const spec = m[1] ?? m[2];
    for (const resolved of resolveImportVariants(f, spec)) deps.add(resolved);
  }
  while ((m = sideEffectImportRe.exec(src))) {
    for (const resolved of resolveImportVariants(f, m[1])) deps.add(resolved);
  }
  while ((m = globRe.exec(src))) {
    for (const g of resolveGlob(f, m[1])) deps.add(g);
  }
  while ((m = globArrayRe.exec(src))) {
    const patterns = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((p) => p[1]);
    const excluded = new Set(
      patterns.filter((p) => p.startsWith('!')).flatMap((p) => resolveGlob(f, p.slice(1))),
    );
    for (const p of patterns.filter((p) => !p.startsWith('!'))) {
      for (const g of resolveGlob(f, p)) if (!excluded.has(g)) deps.add(g);
    }
  }
  while ((m = importMetaUrlRe.exec(src))) {
    for (const resolved of resolveImportVariants(f, m[1])) deps.add(resolved);
  }
  graph.set(f, deps);
}

function isPureBarrel(file) {
  if (!file.endsWith('/index.ts') && !file.endsWith('/index.tsx')) return false;
  const src = sources
    .get(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .trim();
  if (!src) return false;
  return src
    .split(';')
    .map((stmt) => stmt.trim())
    .filter(Boolean)
    .every((stmt) =>
      /^export\s+(?:type\s+)?(?:\*|\{[\s\S]*?\})\s+from\s+['"][^'"]+['"]$/.test(stmt),
    );
}

function reachableFrom(entries) {
  const visited = new Set();
  const queue = entries.map((entry) => join(root, entry)).filter((entry) => existsSync(entry));
  queue.forEach((entry) => visited.add(entry));
  while (queue.length) {
    const file = queue.shift();
    for (const dep of graph.get(file) ?? []) {
      if (visited.has(dep)) continue;
      visited.add(dep);
      queue.push(dep);
    }
  }
  return visited;
}

const reachable = reachableFrom(ENTRIES);
if (reachable.size === 0) {
  console.error('No entry point found (expected src/main.tsx).');
  process.exit(1);
}
const nonBrowserReachable = reachableFrom([...NON_BROWSER_GRAPH_ENTRIES]);
const nonBrowserOnly = new Set([...nonBrowserReachable].filter((file) => !reachable.has(file)));
const detachedSeamReachable = reachableFrom([...DETACHED_SUITE_HOST_SEAMS]);

const orphans = files
  .filter(
    (f) =>
      !reachable.has(f) &&
      !nonBrowserOnly.has(f) &&
      !detachedSeamReachable.has(f) &&
      !isPureBarrel(f),
  )
  .map(rel)
  .filter(
    (o) =>
      !isSceneAuthoringSource(o) &&
      !isRouteDeclaration(o) &&
      !isQueryTemplate(o) &&
      !isScribbleSpecSource(o) &&
      !TEST_ONLY_VISUAL_MODULES.has(o) &&
      !TEST_ONLY_CONTRACT_MODULES.has(o) &&
      !SERVER_TOOLING_MODULES.has(o) &&
      !PENDING_WIRE_UP_MODULES.has(o) &&
      !DETACHED_SUITE_HOST_SEAMS.has(o),
  )
  .sort();

/** Plugin folders on disk must match registry imports in plugins/index.ts (#97).
 * Implementations live in packages/anim-animations; local plugins/ keeps the
 * layer seam and _generated — skip imported group folders. */
const PLUGIN_SKIP = new Set(['imported', '_generated']);
const pluginsDir = join(srcDir, 'plugins');
const indexPath = join(pluginsDir, 'index.ts');
if (!existsSync(indexPath)) {
  console.error('No plugin registry found (expected src/plugins/index.ts).');
  process.exit(1);
}
const indexSrc = readFileSync(indexPath, 'utf8');
const registeredPlugins = new Set();
// Match both static `from './x'` and dynamic `import('./x')` (lazy group loaders).
for (const m of indexSrc.matchAll(/(?:from\s+|import\(\s*)['"]\.\/([^'"]+)['"]/g)) {
  registeredPlugins.add(m[1]);
}
const folderOrphans = [];
for (const name of readdirSync(pluginsDir).sort()) {
  const p = join(pluginsDir, name);
  if (!statSync(p).isDirectory() || PLUGIN_SKIP.has(name)) continue;
  if (!registeredPlugins.has(name)) folderOrphans.push(`src/plugins/${name}/`);
}

let failed = false;

if (orphans.length > 0) {
  failed = true;
  console.error(`✗ ${orphans.length} orphan module(s) not reachable from ${ENTRIES.join(' / ')}:`);
  for (const o of orphans) console.error('  ' + o);
}

if (folderOrphans.length > 0) {
  failed = true;
  console.error(`✗ ${folderOrphans.length} orphan plugin folder(s) not in plugins/index.ts:`);
  for (const o of folderOrphans) console.error('  ' + o);
}

// An allowlist entry is only ever a negative filter, so one naming a deleted
// file is inert forever and the list quietly becomes a graveyard rather than
// the short to-do it is documented as. Two entries were already stale, and the
// banner below counted them as if they were live.
let staleAllowlist = false;
let nonBrowserEntryLeak = false;
for (const [label, list] of [
  ['visual-contract', TEST_ONLY_VISUAL_MODULES],
  ['compatibility-contract', TEST_ONLY_CONTRACT_MODULES],
  ['pending wire-up', PENDING_WIRE_UP_MODULES],
  ['non-browser graph entry', NON_BROWSER_GRAPH_ENTRIES],
]) {
  for (const entry of list) {
    if (existsSync(join(root, entry))) continue;
    console.error(`✗ ${label} allowlist names a file that no longer exists: ${entry}`);
    staleAllowlist = true;
  }
}

// The other half of the pending-wire-up ratchet: an entry that IS reachable has
// been wired up, so the exemption is now hiding nothing and must go. Without
// this the list only ever grows, which is how an exemption list becomes the
// graveyard the comment above says it must not be.
for (const entry of PENDING_WIRE_UP_MODULES) {
  if (!reachable.has(join(root, entry))) continue;
  console.error(
    `✗ pending wire-up entry is now imported from the live tree — delete it from the list: ${entry}`,
  );
  staleAllowlist = true;
}

const suiteStubRoots = suites.map((suite) => `${suite.stubRoot}/`);
for (const entry of TEST_ONLY_CONTRACT_MODULES) {
  const fullPath = join(root, entry);
  // A detached sibling stub may become reachable only when the sibling repo is
  // attached (via resolveImportVariants), while staying test-only in OSS builds.
  if (suiteStubRoots.some((stubRoot) => fullPath.startsWith(stubRoot))) continue;
  if (!reachable.has(fullPath)) continue;
  console.error(
    `✗ compatibility-contract entry is now imported from the live tree — delete it from TEST_ONLY_CONTRACT_MODULES: ${entry}`,
  );
  staleAllowlist = true;
}

for (const entry of NON_BROWSER_GRAPH_ENTRIES) {
  if (!reachable.has(join(root, entry))) continue;
  console.error(`✗ non-browser graph entry is reachable from the browser: ${entry}`);
  nonBrowserEntryLeak = true;
}

if (failed || staleAllowlist || nonBrowserEntryLeak) process.exit(1);

console.log(`✓ no unexplained orphan modules across ${files.length} src files.`);
console.log(
  `✓ ${TEST_ONLY_VISUAL_MODULES.size} visual-contract modules are intentionally test-only.`,
);
console.log(
  `✓ ${TEST_ONLY_CONTRACT_MODULES.size} compatibility-contract modules are intentionally test-only.`,
);
console.log(
  `✓ ${NON_BROWSER_GRAPH_ENTRIES.size} explicit non-browser roots maintain ${nonBrowserOnly.size} authoring/tooling-only modules.`,
);
console.log(`✓ no orphan plugin folders — ${registeredPlugins.size} registered native plugin(s).`);
process.exit(0);
