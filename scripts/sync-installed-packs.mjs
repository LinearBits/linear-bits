#!/usr/bin/env node
/**
 * Zero-bridge npm plugin-pack auto-discovery.
 *
 * Scans `web/package.json` dependencies for packages that target
 * the current or legacy pack SDKs (via `linearPad.pack === true` or an SDK
 * dependency or peer dependency) and generates gitignored
 * build-time registries under `web/src/plugins/_generated/`.
 *
 * Installing or removing a pack in `web/package.json` requires zero
 * hand-written bridge files in `src/plugins/`.
 *
 * A `@linearbits/sdk` pack that also contributes ERP modules exports them at
 * `./erp` (a `defineModule` export or list of modules); those land in
 * `src/lib/_generated/discoveredErpPacks.ts` for the `/erp` shell. A pack with
 * `linearPad.surface: "erp"` contributes to the ERP only.
 *
 * Any dependency that exports all four study entries (`./toolkit`,
 * `./flashcards`, `./glossary`, `./cheatsheet`) is also listed in
 * `discoveredStudyKits.ts` as a study kit of lazy loaders behind
 * `host.courseStudy`, named by its cheatsheet's `courseId` and `courseTitle`.
 * The kits have a file of their own because every platform host reads them, and
 * `discoveredPacks.ts` imports each pack's whole content.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  discoverSiblingCoursePacks,
  resolveSiblingEncyclopediaDir,
} from './lib/siblingCourses.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function writeIfChanged(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && readFileSync(path, 'utf8') === content) return false;
  writeFileSync(path, content, 'utf8');
  return true;
}

function resolveDepDir(root, depName) {
  const candidates = [
    join(root, 'web', 'node_modules', depName),
    join(root, 'node_modules', depName),
  ];
  const fromNodeModules = candidates.find((dir) => existsSync(join(dir, 'package.json')));
  if (fromNodeModules) return fromNodeModules;
  if (resolve(root) === resolve(repoRoot)) {
    const siblingCourse = discoverSiblingCoursePacks(root).find(
      (entry) => entry.packageName === depName,
    );
    if (siblingCourse) return siblingCourse.dir;
    if (depName === '@linearbits/encyclopedia') {
      return resolveSiblingEncyclopediaDir(root);
    }
  }
  return null;
}

function resolveDepPackageJson(root, depName) {
  const dir = resolveDepDir(root, depName);
  return dir ? JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) : null;
}

function hasExport(pkgJson, subpath) {
  const exportsField = pkgJson?.exports;
  if (!exportsField || typeof exportsField !== 'object') {
    return subpath === '.';
  }
  return Object.prototype.hasOwnProperty.call(exportsField, subpath);
}

function exportTarget(pkgJson, subpath) {
  const target = pkgJson?.exports?.[subpath];
  if (typeof target === 'string') return target;
  return target?.import ?? target?.default ?? null;
}

function webDependencyNames(root) {
  const names = new Set();
  const learnPkgPath = join(root, 'web', 'package.json');
  if (existsSync(learnPkgPath)) {
    const learnPkg = JSON.parse(readFileSync(learnPkgPath, 'utf8'));
    for (const name of Object.keys(learnPkg.dependencies ?? {})) names.add(name);
  }
  if (resolve(root) === resolve(repoRoot)) {
    for (const course of discoverSiblingCoursePacks(root)) {
      names.add(course.packageName);
    }
    if (resolveSiblingEncyclopediaDir(root)) {
      names.add('@linearbits/encyclopedia');
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'en'));
}

const STUDY_KIT_PARTS = ['toolkit', 'flashcards', 'glossary', 'cheatsheet'];

export function discoverStudyKits(root = repoRoot) {
  const kits = [];
  for (const name of webDependencyNames(root)) {
    const dir = resolveDepDir(root, name);
    if (!dir) continue;
    const pkgJson = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    if (!STUDY_KIT_PARTS.every((part) => hasExport(pkgJson, `./${part}`))) continue;
    const cheatsheetFile = exportTarget(pkgJson, './cheatsheet');
    let cheatsheet = null;
    try {
      cheatsheet = cheatsheetFile
        ? JSON.parse(readFileSync(join(dir, cheatsheetFile), 'utf8'))
        : null;
    } catch {
      cheatsheet = null;
    }
    const id = typeof cheatsheet?.courseId === 'string' ? cheatsheet.courseId.trim() : '';
    const title = typeof cheatsheet?.courseTitle === 'string' ? cheatsheet.courseTitle.trim() : '';
    if (!id || !title) {
      throw new Error(`${name}: "./cheatsheet" must be JSON with a courseId and courseTitle`);
    }
    const clash = kits.find((kit) => kit.id === id);
    if (clash) {
      throw new Error(`${name}: study kit id "${id}" is already used by ${clash.packageName}`);
    }
    kits.push({ packageName: name, id, title });
  }
  return kits;
}

const SDK_PACKAGES = ['@linearbits/sdk', '@linearbits/plugin-sdk', '@linear-pad/plugin-sdk'];

export function discoverInstalledNpmPacks(root = repoRoot) {
  const discovered = [];
  for (const name of webDependencyNames(root)) {
    if (SDK_PACKAGES.includes(name)) continue;
    const pkgJson = resolveDepPackageJson(root, name);
    if (!pkgJson) continue;
    const lbKind = pkgJson.linearbits?.kind;
    if (lbKind === 'lib') continue;
    const explicit = pkgJson.linearbits?.pack ?? pkgJson.linearPad?.pack;
    const targetsSdk = SDK_PACKAGES.some(
      (sdk) => pkgJson.peerDependencies?.[sdk] || pkgJson.dependencies?.[sdk],
    );
    if (lbKind !== undefined && !['plugin', 'extension', 'addon'].includes(lbKind)) {
      throw new Error(
        `${name}: unknown linearbits.kind "${lbKind}" (expected plugin, extension, addon, or lib)`,
      );
    }
    if (explicit === false || (!explicit && !targetsSdk && !lbKind)) continue;

    if (lbKind === 'addon') {
      if (!hasExport(pkgJson, './addon')) {
        throw new Error(`${name}: linearbits.kind "addon" needs an "./addon" export`);
      }
      discovered.push({
        packageName: name,
        kind: 'addon',
        hasPad: false,
        hasExtension: false,
        extensionImport: null,
        hasAddon: true,
        hasNavigation: false,
        hasCurriculum: false,
        hasContinuity: false,
      });
      continue;
    }

    const hasRoot = hasExport(pkgJson, '.');
    const hasErp = hasExport(pkgJson, './erp');
    const erpOnly = pkgJson.linearPad?.surface === 'erp';
    const isExtension = lbKind === 'extension' || erpOnly;
    if (erpOnly && !hasErp) {
      throw new Error(`${name}: linearPad.surface "erp" needs an "./erp" export`);
    }
    if (isExtension) {
      if (!hasRoot && !hasErp) {
        throw new Error(`${name}: extension pack needs a "." or "./erp" export`);
      }
      discovered.push({
        packageName: name,
        kind: 'extension',
        hasPad: false,
        hasExtension: true,
        extensionImport: hasErp && erpOnly ? `${name}/erp` : hasRoot ? name : `${name}/erp`,
        hasAddon: false,
        hasNavigation: false,
        hasCurriculum: false,
        hasContinuity: false,
      });
      continue;
    }

    if (!hasRoot) continue;
    discovered.push({
      packageName: name,
      kind: 'plugin',
      hasPad: true,
      hasExtension: hasErp,
      extensionImport: hasErp ? `${name}/erp` : null,
      hasAddon: false,
      hasNavigation: hasExport(pkgJson, './navigation'),
      hasCurriculum: hasExport(pkgJson, './curriculum'),
      hasContinuity: hasExport(pkgJson, './continuity'),
    });
  }
  return discovered;
}

export function syncInstalledPacks({ root = repoRoot } = {}) {
  const packs = discoverInstalledNpmPacks(root);
  const libOutDir = join(root, 'web', 'src', 'lib', '_generated');
  const pluginsOutDir = join(root, 'web', 'src', 'plugins', '_generated');

  const banner = '// AUTO-GENERATED by scripts/sync-installed-packs.mjs — DO NOT EDIT BY HAND.\n';

  const packImports = [];
  const packEntries = [];
  packs.forEach((entry, index) => {
    if (!entry.hasPad) return;
    const packVar = `pack_${index}`;
    packImports.push(`import ${packVar} from ${JSON.stringify(entry.packageName)};`);
    if (entry.hasNavigation) {
      const navVar = `nav_${index}`;
      packImports.push(
        `import ${navVar} from ${JSON.stringify(`${entry.packageName}/navigation`)};`,
      );
      packEntries.push(
        `  { source: ${JSON.stringify(entry.packageName)}, pack: ${packVar}, navigation: ${navVar} },`,
      );
    } else {
      packEntries.push(`  { source: ${JSON.stringify(entry.packageName)}, pack: ${packVar} },`);
    }
  });

  const discoveredPacksTs = [
    banner,
    "import type { CoursePackNavigation, LinearPadPluginPack } from '@linearbits/sdk/plugin';",
    ...packImports,
    '',
    'export interface DiscoveredNpmPack {',
    '  readonly source: string;',
    '  readonly pack: LinearPadPluginPack;',
    '  readonly navigation?: CoursePackNavigation;',
    '}',
    '',
    `export const DISCOVERED_NPM_PACKS: readonly DiscoveredNpmPack[] = [`,
    ...packEntries,
    '];',
    '',
  ].join('\n');

  const discoveredStudyKitsTs = [
    banner,
    "import type { CourseStudyPart } from '@linearbits/sdk';",
    '',
    'export interface DiscoveredStudyKit {',
    '  readonly id: string;',
    '  readonly title: string;',
    '  readonly source: string;',
    '  readonly load: Readonly<Record<CourseStudyPart, () => Promise<unknown>>>;',
    '}',
    '',
    'export const DISCOVERED_STUDY_KITS: readonly DiscoveredStudyKit[] = [',
    ...discoverStudyKits(root).flatMap((kit) => [
      '  {',
      `    id: ${JSON.stringify(kit.id)},`,
      `    title: ${JSON.stringify(kit.title)},`,
      `    source: ${JSON.stringify(kit.packageName)},`,
      '    load: {',
      ...STUDY_KIT_PARTS.map(
        (part) => `      ${part}: () => import(${JSON.stringify(`${kit.packageName}/${part}`)}),`,
      ),
      '    },',
      '  },',
    ]),
    '];',
    '',
  ].join('\n');

  const curriculaImports = [];
  const curriculaEntries = [];
  packs
    .filter((entry) => entry.hasCurriculum)
    .forEach((entry, index) => {
      const currVar = `curriculum_${index}`;
      curriculaImports.push(
        `import ${currVar} from ${JSON.stringify(`${entry.packageName}/curriculum`)};`,
      );
      curriculaEntries.push(
        `  { source: ${JSON.stringify(`${entry.packageName}/curriculum`)}, curriculum: ${currVar} },`,
      );
    });

  const discoveredCurriculaTs = [
    banner,
    "import type { PackCurriculum } from '@linearbits/sdk/plugin';",
    ...curriculaImports,
    '',
    'export interface DiscoveredPackCurriculum {',
    '  readonly source: string;',
    '  readonly curriculum: PackCurriculum;',
    '}',
    '',
    'export const DISCOVERED_PACK_CURRICULA: readonly DiscoveredPackCurriculum[] = [',
    ...curriculaEntries,
    '];',
    '',
  ].join('\n');

  const presenceTs = `${banner}export const DISCOVERED_NPM_PACK_COUNT = ${packs.length};\n`;

  const extensionPacks = packs.filter((entry) => entry.hasExtension && entry.extensionImport);
  const discoveredExtensionPacksTs = [
    banner,
    extensionPacks.length
      ? "import { modulesOf, type PlatformModule } from '@linearbits/sdk';"
      : "import type { PlatformModule } from '@linearbits/sdk';",
    ...extensionPacks.map(
      (entry, index) => `import ext_${index} from ${JSON.stringify(entry.extensionImport)};`,
    ),
    '',
    'export interface DiscoveredExtensionPack {',
    '  readonly source: string;',
    '  readonly modules: readonly PlatformModule[];',
    '}',
    '',
    'export const DISCOVERED_EXTENSION_PACKS: readonly DiscoveredExtensionPack[] = [',
    ...extensionPacks.map((entry, index) => {
      const source = JSON.stringify(entry.extensionImport);
      return `  { source: ${source}, modules: modulesOf(ext_${index}, ${source}) },`;
    }),
    '];',
    '',
  ].join('\n');

  const discoveredErpPacksTs = [
    banner,
    "export { DISCOVERED_EXTENSION_PACKS as DISCOVERED_ERP_PACKS, type DiscoveredExtensionPack as DiscoveredErpPack } from './discoveredExtensionPacks';",
    '',
  ].join('\n');

  const addonPacks = packs.filter((entry) => entry.hasAddon);
  const discoveredAddonPacksTs = [
    banner,
    "import type { AddonManifest } from '@linearbits/sdk/addon';",
    ...addonPacks.map(
      (entry, index) => `import { addon as addon_${index} } from ${JSON.stringify(`${entry.packageName}/addon`)};`,
    ),
    '',
    'export interface DiscoveredAddonPack {',
    '  readonly source: string;',
    '  readonly addon: AddonManifest;',
    '}',
    '',
    'export const DISCOVERED_ADDON_PACKS: readonly DiscoveredAddonPack[] = [',
    ...addonPacks.map((entry, index) => {
      const source = JSON.stringify(entry.packageName);
      return `  { source: ${source}, addon: addon_${index} },`;
    }),
    '];',
    '',
  ].join('\n');

  const continuityImports = [];
  const continuityVars = [];
  packs
    .filter((entry) => entry.hasContinuity)
    .forEach((entry, index) => {
      const contVar = `continuity_${index}`;
      continuityImports.push(
        `import * as ${contVar} from ${JSON.stringify(`${entry.packageName}/continuity`)};`,
      );
      continuityVars.push(contVar);
    });

  const discoveredContinuityTs = [
    banner,
    "import type { PackCourseMigration } from '@linearbits/sdk/plugin';",
    ...continuityImports,
    '',
    "export type DiscoveredCourseMove = Extract<PackCourseMigration, { kind: 'move-course-progress' }>;",
    "export type DiscoveredItemRename = Extract<PackCourseMigration, { kind: 'rename-items' }>;",
    'export type DiscoveredContinuity = DiscoveredCourseMove | DiscoveredItemRename;',
    '',
    "const CONTINUITY_KINDS: ReadonlySet<unknown> = new Set(['move-course-progress', 'rename-items']);",
    '',
    'function collectContinuity(modules: readonly Record<string, unknown>[]): DiscoveredContinuity[] {',
    '  const seen = new Set<string>();',
    '  const out: DiscoveredContinuity[] = [];',
    '  for (const mod of modules) {',
    '    for (const value of Object.values(mod)) {',
    '      const items = Array.isArray(value) ? value : [value];',
    '      for (const item of items) {',
    '        if (',
    '          item &&',
    "          typeof item === 'object' &&",
    '          CONTINUITY_KINDS.has((item as { kind?: unknown }).kind)',
    '        ) {',
    '          const migration = item as DiscoveredContinuity;',
    '          if (!seen.has(migration.id)) {',
    '            seen.add(migration.id);',
    '            out.push(migration);',
    '          }',
    '        }',
    '      }',
    '    }',
    '  }',
    '  return out;',
    '}',
    '',
    `export const DISCOVERED_COURSE_CONTINUITY: readonly DiscoveredContinuity[] = collectContinuity([${continuityVars.join(', ')}]);`,
    '',
  ].join('\n');

  let changed = false;
  changed = writeIfChanged(join(libOutDir, 'discoveredPacks.ts'), discoveredPacksTs) || changed;
  changed =
    writeIfChanged(join(libOutDir, 'discoveredStudyKits.ts'), discoveredStudyKitsTs) || changed;
  changed =
    writeIfChanged(join(libOutDir, 'discoveredContinuity.ts'), discoveredContinuityTs) || changed;
  changed =
    writeIfChanged(join(pluginsOutDir, 'discoveredCurricula.ts'), discoveredCurriculaTs) || changed;
  changed = writeIfChanged(join(libOutDir, 'discoveredPacksPresence.ts'), presenceTs) || changed;
  changed =
    writeIfChanged(join(libOutDir, 'discoveredExtensionPacks.ts'), discoveredExtensionPacksTs) ||
    changed;
  changed =
    writeIfChanged(join(libOutDir, 'discoveredErpPacks.ts'), discoveredErpPacksTs) || changed;
  changed =
    writeIfChanged(join(libOutDir, 'discoveredAddonPacks.ts'), discoveredAddonPacksTs) || changed;
  return { changed, count: packs.length };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { count } = syncInstalledPacks();
  console.log(`✓ synced ${count} auto-discovered npm plugin pack(s).`);
}
