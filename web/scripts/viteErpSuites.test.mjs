import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ERP_SUITES } from '../../packages/sdk/src/module.ts';
import {
  createErpSuiteViteHelpers,
  parseErpSuitesProfile,
  readErpModuleSuites,
  readErpShellFiles,
} from './viteErpSuites.mts';

test('the Vite suite profile reads the SDK suite list and its backend aliases', () => {
  for (const raw of [undefined, '', 'all', '*']) {
    const { active, restricted } = parseErpSuitesProfile(raw);
    assert.deepEqual([...active].sort(), [...ERP_SUITES].sort());
    assert.equal(restricted, false);
  }
  const { active, restricted } = parseErpSuitesProfile('crmops, people');
  assert.deepEqual([...active].sort(), ['crm-ops', 'kernel', 'people']);
  assert.equal(restricted, true);
  assert.throws(() => parseErpSuitesProfile('kernel,nope'), /Unknown ERP suite "nope"/);
});

test('module manifests default to kernel and reject unknown suites', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'erp-suites-'));
  const manifest = (folder, body) => {
    mkdirSync(path.join(dir, folder), { recursive: true });
    writeFileSync(path.join(dir, folder, 'module.ts'), body);
  };
  try {
    manifest('finance/tax', "export default defineModule({ suite: 'finance' });\n");
    manifest('overview/home', 'export default defineModule({});\n');
    manifest('overview/_starter', "export default defineModule({ suite: 'nope' });\n");
    assert.deepEqual(
      [...readErpModuleSuites(dir)],
      [
        ['finance/tax', 'finance'],
        ['overview/home', 'kernel'],
      ],
    );
    manifest('sales/pos', "export default defineModule({ suite: 'nope' });\n");
    assert.throws(() => readErpModuleSuites(dir), /declares unknown suite "nope"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('bundlePlugin emits explicit static imports for in-tree and sibling platform manifests', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'erp-platform-globs-'));
  const webModules = path.join(root, 'app/web/src/modules');
  const jobsModules = path.join(root, 'linear-job/web/modules');
  const memoryModules = path.join(root, 'linear-memory-language/web/modules');
  const writeManifest = (base, folder, body) => {
    mkdirSync(path.join(base, folder), { recursive: true });
    writeFileSync(path.join(base, folder, 'module.ts'), body);
  };
  try {
    writeManifest(webModules, 'learning/learn-studio', 'export default { id: "learn-studio" };\n');
    writeManifest(jobsModules, 'career/career-jobs', 'export default { id: "career-jobs" };\n');
    writeManifest(
      jobsModules,
      'career/erp-only',
      "import x from '@erp/foo';\nexport default { id: 'erp-only', x };\n",
    );
    writeManifest(memoryModules, 'learning/big-o-city', 'export default { id: "big-o-city" };\n');
    writeManifest(memoryModules, 'learning/_ignored', 'export default { id: "_ignored" };\n');

    const helpers = createErpSuiteViteHelpers(webModules, undefined, webModules, [
      jobsModules,
      memoryModules,
    ]);
    const plugin = helpers.bundlePlugin();
    const inTreeSource = [
      'const manifests = import.meta.glob<ModuleManifest>(',
      "  ['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts'],",
      '  { eager: true },',
      ');',
    ].join('\n');
    const inTreeId = path.join(root, 'app/web/src/lib/extensions/inTreeModules.ts');
    const inTreeOut = plugin.transform(inTreeSource, inTreeId);
    assert.ok(inTreeOut?.code);
    assert.doesNotMatch(inTreeOut.code, /import\.meta\.glob/);
    assert.match(
      inTreeOut.code,
      /import \* as __lbPlatformModule_0 from "\.\.\/\.\.\/modules\/learning\/learn-studio\/module\.ts";/,
    );
    assert.match(
      inTreeOut.code,
      /import \* as __lbPlatformModule_1 from "\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/linear-job\/web\/modules\/career\/career-jobs\/module\.ts";/,
    );
    assert.match(
      inTreeOut.code,
      /import \* as __lbPlatformModule_2 from "\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/linear-memory-language\/web\/modules\/learning\/big-o-city\/module\.ts";/,
    );
    assert.doesNotMatch(inTreeOut.code, /erp-only/);
    assert.doesNotMatch(inTreeOut.code, /_ignored/);
    assert.match(inTreeOut.code, /Object\.assign\(/);

    const presenceSource =
      "const inTree = Object.keys(\n  import.meta.glob(['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts']),\n);";
    const presenceId = path.join(root, 'app/web/src/lib/extensions/presence.ts');
    const presenceOut = plugin.transform(presenceSource, presenceId);
    assert.ok(presenceOut?.code);
    assert.doesNotMatch(presenceOut.code, /import\.meta\.glob/);
    assert.match(presenceOut.code, /"\.\.\/\.\.\/modules\/learning\/learn-studio\/module\.ts": 0,/);
    assert.match(
      presenceOut.code,
      /"\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/linear-job\/web\/modules\/career\/career-jobs\/module\.ts": 0,/,
    );
    assert.match(
      presenceOut.code,
      /"\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/linear-memory-language\/web\/modules\/learning\/big-o-city\/module\.ts": 0,/,
    );
    assert.throws(() => plugin.transform('export const x = 1;', inTreeId), /Expected/);
    assert.throws(() => plugin.transform('export const x = 1;', presenceId), /Expected/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ERP code behind the shared shell gets its own chunk, apart from the ERP screens', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'erp-shell-files-'));
  const app = path.join(root, 'linear-erp/web/apps/erp');
  const write = (file, body) => {
    mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
    writeFileSync(path.join(app, file), body);
  };
  try {
    write(
      'shell/ErpShellEntry.tsx',
      "const Rail = lazy(() => import('./ErpSidebar'));\nconst Apps = lazy(() => import('@erp/shell/Apps'));\n",
    );
    write('shell/Apps.tsx', "import { fieldsFor } from '@erp/kit/fields';\n");
    write('kit/fields/index.ts', 'export const fieldsFor = String;\n');
    write(
      'shell/ErpSidebar.tsx',
      [
        'import {',
        '  // read on every page',
        '  useErpPrefs,',
        "} from '@erp/hooks/useErpPrefs';",
        "import type { Row } from '@erp/components/EntityTablePage';",
        "const Home = lazy(() => import('./ErpHome'));",
      ].join('\n'),
    );
    write('shell/ErpHome.tsx', "import '../components/EntityTablePage';\n");
    write('hooks/useErpPrefs.ts', "import { humanize } from '../kit/entity';\n");
    write('kit/entity.ts', 'export const humanize = String;\n');
    write('platform/publicApi.ts', "import { apiWebSocketUrl } from './wsClient';\n");
    write('platform/wsClient.ts', 'export const apiWebSocketUrl = String;\n');
    write('components/EntityTablePage.tsx', "import '../kit/entity';\n");
    assert.deepEqual([...readErpShellFiles(app)].sort(), [
      'hooks/useErpPrefs.ts',
      'kit/entity.ts',
      'kit/fields/index.ts',
      'platform/publicApi.ts',
      'platform/wsClient.ts',
      'shell/Apps.tsx',
      'shell/ErpShellEntry.tsx',
      'shell/ErpSidebar.tsx',
    ]);

    const modules = path.join(root, 'linear-erp/web/modules');
    mkdirSync(modules, { recursive: true });
    const { coreChunkNameForId } = createErpSuiteViteHelpers(modules, undefined, modules);
    assert.equal(coreChunkNameForId(path.join(app, 'kit/entity.ts')), 'erp-shell-core');
    assert.equal(coreChunkNameForId(path.join(app, 'components/RefPicker.tsx')), 'erp-core');
    for (const file of ['components/EntityTablePage.tsx', 'kit/recordTemplates.ts']) {
      assert.equal(coreChunkNameForId(path.join(app, file)), 'erp-record-screens');
    }
    assert.equal(
      coreChunkNameForId(path.join(app, 'components/ShareLinkButton.tsx')),
      'erp-records',
    );
    for (const file of ['RecordTemplateSave.tsx', 'templates/TextTemplateBar.tsx']) {
      assert.equal(coreChunkNameForId(path.join(app, 'components', file)), 'erp-templates');
    }
    assert.deepEqual([...readErpShellFiles(path.join(root, 'missing'))], []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the SDK contract chunk stays free of screen components and the animation runtime', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'erp-sdk-chunks-'));
  try {
    const { platformLibChunkNameForId } = createErpSuiteViteHelpers(dir, undefined, dir);
    const chunkOf = (file) => platformLibChunkNameForId(`/repo/packages/sdk/src/${file}`);
    assert.equal(chunkOf('module.ts'), 'linearbits-sdk');
    assert.equal(chunkOf('components/page/format.ts'), 'linearbits-sdk');
    assert.equal(chunkOf('components/page/PageFrame.tsx'), 'linearbits-sdk-ui');
    assert.equal(chunkOf('components/EntityTablePage.tsx'), 'linearbits-sdk-ui');
    assert.equal(chunkOf('components/primitives.tsx'), 'linearbits-sdk-primitives');
    assert.equal(chunkOf('ui.ts'), null);
    assert.equal(chunkOf('plugin/coursePracticeReplay.ts'), 'linearbits-sdk-plugin');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a restricted build keeps only its suites of the per-suite generated ERP files', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'erp-per-suite-'));
  try {
    const plugin = createErpSuiteViteHelpers(dir, 'commerce', dir).bundlePlugin();
    const menuId = '/repo/linear-erp/web/apps/erp/shell/moduleMenu.ts';
    const source = "const files = import.meta.glob('./menu/*.generated.ts', { eager: true });";
    const out = plugin.transform(source, menuId)?.code ?? '';
    assert.match(out, /'\.\/menu\/commerce\.generated\.ts'/);
    assert.doesNotMatch(out, /finance|\*\.generated/);
    const fields = plugin.transform(
      "import.meta.glob('./fields/*.generated.ts')",
      '/repo/linear-erp/web/apps/erp/kit/fieldMetadata.ts',
    );
    assert.match(fields?.code ?? '', /'\.\/fields\/commerce\.generated\.ts'/);
    assert.throws(() => plugin.transform('export const x = 1;', menuId), /Expected/);
    const full = createErpSuiteViteHelpers(dir, undefined, dir).bundlePlugin();
    assert.equal(full.transform(source, menuId), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
