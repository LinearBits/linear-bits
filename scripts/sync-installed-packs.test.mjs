import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, test } from 'node:test';
import {
  discoverInstalledNpmPacks,
  discoverStudyKits,
  syncInstalledPacks,
} from './sync-installed-packs.mjs';

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture(packages) {
  const root = mkdtempSync(join(tmpdir(), 'sync-packs-'));
  roots.push(root);
  mkdirSync(join(root, 'web'), { recursive: true });
  const dependencies = Object.fromEntries(Object.keys(packages).map((name) => [name, '*']));
  writeFileSync(
    join(root, 'web', 'package.json'),
    JSON.stringify({ name: 'web', dependencies }),
  );
  for (const [name, pkg] of Object.entries(packages)) {
    const dir = join(root, 'node_modules', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, ...pkg }));
  }
  return root;
}

const generated = (root, file) =>
  readFileSync(join(root, 'web', 'src', 'lib', '_generated', file), 'utf8');

test('a dual-surface pack registers its Pad manifest and its ERP modules', () => {
  const root = fixture({
    '@acme/field-notes': {
      peerDependencies: { '@linearbits/sdk': '*' },
      exports: { '.': './src/index.ts', './erp': './src/erp.ts' },
    },
    'left-pad': { exports: { '.': './index.js' } },
  });
  assert.deepEqual(
    discoverInstalledNpmPacks(root).map(({ packageName, hasPad, hasExtension }) => ({
      packageName,
      hasPad,
      hasErp: hasExtension,
    })),
    [{ packageName: '@acme/field-notes', hasPad: true, hasErp: true }],
  );
  syncInstalledPacks({ root });
  assert.match(generated(root, 'discoveredPacks.ts'), /import pack_0 from "@acme\/field-notes";/);
  const ext = generated(root, 'discoveredExtensionPacks.ts');
  assert.match(ext, /import \{ modulesOf, type PlatformModule \} from '@linearbits\/sdk';/);
  assert.match(ext, /import ext_0 from "@acme\/field-notes\/erp";/);
  assert.match(
    ext,
    /\{ source: "@acme\/field-notes\/erp", modules: modulesOf\(ext_0, "@acme\/field-notes\/erp"\) \},/,
  );
  assert.match(generated(root, 'discoveredErpPacks.ts'), /DISCOVERED_EXTENSION_PACKS as DISCOVERED_ERP_PACKS/);
});

test('packs built against current and legacy SDKs are discovered', () => {
  const root = fixture({
    '@acme/graph-course': {
      peerDependencies: { '@linearbits/sdk': '*' },
      exports: { '.': './src/index.ts' },
    },
    '@acme/legacy-course': {
      peerDependencies: { '@linearbits/plugin-sdk': '*' },
      exports: { '.': './src/index.ts' },
    },
    '@acme/older-course': {
      dependencies: { '@linear-pad/plugin-sdk': '*' },
      exports: { '.': './src/index.ts' },
    },
    '@linearbits/sdk': { exports: { '.': './dist/index.js' } },
    '@linearbits/plugin-sdk': { exports: { '.': './dist/index.js' } },
    '@linear-pad/plugin-sdk': { exports: { '.': './dist/index.js' } },
  });
  assert.deepEqual(
    discoverInstalledNpmPacks(root).map(({ packageName }) => packageName),
    ['@acme/graph-course', '@acme/legacy-course', '@acme/older-course'],
  );
});

test('a surface-agnostic extension and an addon register into their respective registries', () => {
  const root = fixture({
    '@acme/study-ext': {
      linearbits: { kind: 'extension', pack: true },
      exports: { '.': './dist/module.js' },
    },
    '@acme/payroll-export': {
      linearPad: { pack: true, surface: 'erp' },
      exports: { './erp': './src/erp.ts' },
    },
    '@acme/locale-pack': {
      linearbits: { kind: 'addon', targetModule: 'finance' },
      exports: { '.': './dist/index.js', './addon': './dist/addon.js' },
    },
  });
  syncInstalledPacks({ root });
  assert.doesNotMatch(generated(root, 'discoveredPacks.ts'), /study-ext|payroll-export|locale-pack/);
  assert.match(generated(root, 'discoveredExtensionPacks.ts'), /"@acme\/study-ext"/);
  assert.match(generated(root, 'discoveredExtensionPacks.ts'), /"@acme\/payroll-export\/erp"/);
  assert.match(generated(root, 'discoveredAddonPacks.ts'), /"@acme\/locale-pack\/addon"/);
  assert.match(generated(root, 'discoveredPacksPresence.ts'), /= 3;/);
});

test('no extension packs: the registry imports only the type', () => {
  const root = fixture({});
  syncInstalledPacks({ root });
  const ext = generated(root, 'discoveredExtensionPacks.ts');
  assert.match(ext, /import type \{ PlatformModule \} from '@linearbits\/sdk';/);
  assert.match(ext, /DISCOVERED_EXTENSION_PACKS: readonly DiscoveredExtensionPack\[\] = \[\n\];/);
});

test('an ERP-only pack without an ./erp export fails loudly', () => {
  const root = fixture({
    '@acme/broken': { linearPad: { pack: true, surface: 'erp' }, exports: { '.': './x.ts' } },
  });
  assert.throws(() => discoverInstalledNpmPacks(root), /needs an "\.\/erp" export/);
});

const STUDY_EXPORTS = {
  './toolkit': { types: './dist/toolkit.d.ts', import: './dist/toolkit.js' },
  './flashcards': './dist/flashcards.json',
  './glossary': './dist/glossary.json',
  './cheatsheet': './dist/cheatsheet.json',
};

function writeCheatsheet(root, name, cheatsheet) {
  const dir = join(root, 'node_modules', name, 'dist');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cheatsheet.json'), JSON.stringify(cheatsheet));
}

test('a package with all four study exports becomes a lazy study kit named by its cheatsheet', () => {
  const root = fixture({
    '@acme/course-rust': { exports: STUDY_EXPORTS },
    '@acme/notes': { exports: { './flashcards': './f.json', './glossary': './g.json' } },
  });
  writeCheatsheet(root, '@acme/course-rust', {
    courseId: 'rust-micro',
    courseTitle: 'Rust (Micro)',
  });
  assert.deepEqual(discoverStudyKits(root), [
    { packageName: '@acme/course-rust', id: 'rust-micro', title: 'Rust (Micro)' },
  ]);
  syncInstalledPacks({ root });
  const kits = generated(root, 'discoveredStudyKits.ts');
  assert.match(kits, /id: "rust-micro",\n {4}title: "Rust \(Micro\)",/);
  for (const part of ['toolkit', 'flashcards', 'glossary', 'cheatsheet']) {
    assert.match(kits, new RegExp(`${part}: \\(\\) => import\\("@acme/course-rust/${part}"\\),`));
  }
  assert.doesNotMatch(kits, /@acme\/notes/);
});

test('a study kit without a named cheatsheet, or with a taken id, fails loudly', () => {
  const unnamed = fixture({ '@acme/course-a': { exports: STUDY_EXPORTS } });
  writeCheatsheet(unnamed, '@acme/course-a', { sections: [] });
  assert.throws(() => discoverStudyKits(unnamed), /must be JSON with a courseId and courseTitle/);

  const clash = fixture({
    '@acme/course-a': { exports: STUDY_EXPORTS },
    '@acme/course-b': { exports: STUDY_EXPORTS },
  });
  writeCheatsheet(clash, '@acme/course-a', { courseId: 'go', courseTitle: 'Go' });
  writeCheatsheet(clash, '@acme/course-b', { courseId: 'go', courseTitle: 'Go again' });
  assert.throws(() => discoverStudyKits(clash), /"go" is already used by @acme\/course-a/);
});

test('a pack continuity export contributes its course moves and item renames', async () => {
  const root = fixture({
    '@acme/course-go': {
      peerDependencies: { '@linearbits/sdk': '*' },
      exports: { '.': './index.mjs', './continuity': './continuity.mjs' },
    },
  });
  const pkg = join(root, 'node_modules', '@acme/course-go');
  writeFileSync(
    join(pkg, 'continuity.mjs'),
    `export const moves = [
  { id: 'adopt-go', kind: 'adopt-course', courseId: 'golang-tiny' },
  { id: 'move-go', kind: 'move-course-progress', sourceCourseId: 'go', courseId: 'golang-tiny', items: [] },
];
export const renameSlices = {
  id: 'rename-slices', kind: 'rename-items', courseId: 'golang-tiny',
  items: [{ from: 'go-slices', to: 'go-slice-basics' }],
};
export const again = [renameSlices];
`,
  );
  writeFileSync(
    join(root, 'web', 'package.json'),
    JSON.stringify({ name: 'web', type: 'module', dependencies: { '@acme/course-go': '*' } }),
  );
  syncInstalledPacks({ root });
  assert.match(
    generated(root, 'discoveredContinuity.ts'),
    /import \* as continuity_0 from "@acme\/course-go\/continuity";/,
  );
  const file = join(root, 'web', 'src', 'lib', '_generated', 'discoveredContinuity.ts');
  const { DISCOVERED_COURSE_CONTINUITY } = await import(pathToFileURL(file).href);
  assert.deepEqual(
    DISCOVERED_COURSE_CONTINUITY.map(({ id, kind }) => [id, kind]).sort(),
    [
      ['move-go', 'move-course-progress'],
      ['rename-slices', 'rename-items'],
    ],
  );
});
