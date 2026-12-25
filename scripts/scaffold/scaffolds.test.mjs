import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function scaffoldFixture(t, script) {
  const cwd = mkdtempSync(join(tmpdir(), 'contributor-scaffold-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const target = join(cwd, script);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(repoRoot, script), target);
  return {
    cwd,
    run: (...args) => spawnSync(process.execPath, [target, ...args], { cwd, encoding: 'utf8' }),
  };
}

test('new-problem --dry-run emits valid drop-in plugin, quiz, and community item', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'web/scripts/scaffold/new-problem.mjs'),
      'demo-sliding',
      'Demo Sliding',
      '--course',
      'arrays',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /timeComplexity:\s*'O\(n\)'/);
  assert.match(out, /spaceComplexity:\s*'O\(1\)'/);
  assert.match(out, /splitCodeIntoPieces\(goSolution\)/);
  assert.match(out, /src\/content\/community\/entries\/demo-sliding\.ts/);
  assert.match(out, /defineCommunityItems/);
});

test('new-panel --dry-run emits zero-conflict panel PlatformModule and lazy body', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'web/scripts/scaffold/new-panel.mjs'),
      'demo-panel',
      'Demo Panel',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /src\/modules\/learning\/demo-panel\/module\.ts/);
  assert.match(out, /defineModule/);
  assert.match(out, /from '@linearbits\/sdk'/);
  assert.match(out, /DemoPanelPanelBody/);
});

test('new-panel writes a safe TSX title and rejects malformed ids', (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-panel.mjs');
  assert.equal(fixture.run('bad--id', '--dry-run').status, 1);
  const result = fixture.run('demo-panel', 'Prefix <T> {x} & "y"');
  assert.equal(result.status, 0, result.stderr);
  const body = readFileSync(
    join(fixture.cwd, 'web/src/modules/learning/demo-panel/DemoPanelPanelBody.tsx'),
    'utf8',
  );
  assert.ok(body.includes('{"Prefix <T> {x} & \\"y\\""}'));
});

test('frontend scaffolds reject malformed arguments before creating source files', async (t) => {
  const commonInvalid = [
    ['demo-item', 'Demo item', '-x'],
    ['demo-item', 'Demo item', 'unexpected'],
    ['demo-item', '--dry-ru'],
    ['demo-item', '--dry-run=false'],
  ];
  for (const [script, invalid] of [
    ['new-panel', [...commonInvalid, ['demo-item', '--category'], ['demo-item', '--category', '--dry-run']]],
    ['new-problem', [...commonInvalid, ['demo-item', '--course'], ['demo-item', '--difficulty'], ['demo-item', '--course', '--no-register']]],
  ]) {
    for (const args of invalid) {
      await t.test(`${script}: ${args.join(' ')}`, (subtest) => {
        const fixture = scaffoldFixture(subtest, `web/scripts/scaffold/${script}.mjs`);
        const result = fixture.run(...args);
        assert.equal(result.status, 1, result.stderr);
        assert.match(result.stderr, /Usage:/);
        assert.equal(existsSync(join(fixture.cwd, 'web/src')), false);
        assert.equal(existsSync(join(fixture.cwd, 'packages')), false);
      });
    }
  }
});

test('frontend scaffold options preserve defaults, explicit values and no-register writes', (t) => {
  const panel = scaffoldFixture(t, 'web/scripts/scaffold/new-panel.mjs');
  const panelDefault = panel.run('demo-panel', '--dry-run');
  assert.equal(panelDefault.status, 0, panelDefault.stderr);
  assert.match(panelDefault.stdout, /title: "demo-panel"/);
  assert.match(panelDefault.stdout, /category: "Practice"/);
  const panelCustom = panel.run('demo-panel', 'Custom panel', '--category', 'Code', '--dry-run');
  assert.equal(panelCustom.status, 0, panelCustom.stderr);
  assert.match(panelCustom.stdout, /title: "Custom panel"/);
  assert.match(panelCustom.stdout, /category: "Code"/);
  assert.equal(existsSync(join(panel.cwd, 'web/src')), false);

  const problem = scaffoldFixture(t, 'web/scripts/scaffold/new-problem.mjs');
  const problemDefault = problem.run('demo-problem', '--dry-run');
  assert.equal(problemDefault.status, 0, problemDefault.stderr);
  assert.match(problemDefault.stdout, /title: "demo-problem"/);
  assert.match(problemDefault.stdout, /difficulty: "Easy"/);
  assert.match(problemDefault.stdout, /tags: \["arrays"\]/);
  const problemCustom = problem.run('demo-problem', 'Custom problem', '--difficulty', 'Hard', '--course', 'graphs', '--no-register');
  assert.equal(problemCustom.status, 0, problemCustom.stderr);
  assert.equal(existsSync(join(problem.cwd, 'web/src/content/community')), false);
  const generated = readFileSync(join(problem.cwd, 'packages/anim-animations/src/demo-problem/index.tsx'), 'utf8');
  assert.match(generated, /title: "Custom problem"/);
  assert.match(generated, /difficulty: "Hard"/);
  assert.match(generated, /tags: \["graphs"\]/);
});

test('new-extension writes an isolated in-tree @linearbits/sdk module with every requested contribution', async (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-extension.mjs');
  assert.equal(fixture.run('Bad_Id').status, 1);
  assert.equal(fixture.run('acme', '--unknown').status, 1);
  const result = fixture.run(
    'study-buddy',
    'Study <Buddy> {x} & "y"',
    '--panel',
    '--settings',
    '--admin',
    '--nav',
    '--command',
    '--search',
    '--studio-action',
    '--shortcut',
    '--language',
    '--test',
  );
  assert.equal(result.status, 0, result.stderr);
  const dir = join(fixture.cwd, 'web/src/modules/workspace/study-buddy');
  assert.deepEqual(readdirSync(dir).sort(), [
    'AdminPanel.tsx',
    'HomePage.tsx',
    'Panel.tsx',
    'SettingsTab.tsx',
    'StudioDrawer.tsx',
    'module.test.tsx',
    'module.ts',
  ]);
  const manifest = readFileSync(join(dir, 'module.ts'), 'utf8');
  assert.match(manifest, /from '@linearbits\/sdk'/);
  assert.match(manifest, /id: "study-buddy"/);
  assert.match(manifest, /suite: "kernel"/);
  assert.match(manifest, /id: "ext-study-buddy-panel"/);
  assert.match(manifest, /id: "ext-study-buddy-admin"/);
  assert.match(manifest, /id: "ext-study-buddy-open"/);
  assert.match(manifest, /id: "ext-study-buddy-search"/);
  assert.match(manifest, /id: "ext-study-buddy-studio"/);
  assert.match(manifest, /id: "ext-study-buddy-shortcut"/);
  assert.match(manifest, /id: "study-buddy-lang"/);
  assert.match(manifest, /key: "ext_study_buddy_enabled"/);
  assert.ok(readFileSync(join(dir, 'HomePage.tsx'), 'utf8').includes('{"Study <Buddy> {x} & \\"y\\""}'));
  assert.match(readFileSync(join(dir, 'SettingsTab.tsx'), 'utf8'), /host\.state\.writeCloud\('enabled', next\)/);
  const { extensionImportViolations } = await import(
    join(repoRoot, 'web/scripts/gates/check-extension-isolation.mjs')
  );
  assert.deepEqual(extensionImportViolations(join(fixture.cwd, 'web/src/modules')), []);

  // Verify every @linearbits/sdk* named import in in-tree scaffolded files resolves against the public API lock
  const siblingSdkRoot = join(repoRoot, 'packages/sdk');
  const installedSdkRoot = join(repoRoot, 'node_modules/@linearbits/sdk');
  const useSiblingSdk = existsSync(join(siblingSdkRoot, 'api/linearbits-sdk.api.d.ts'));
  const linearbitsApiLock = readFileSync(
    useSiblingSdk
      ? join(siblingSdkRoot, 'api/linearbits-sdk.api.d.ts')
      : join(installedSdkRoot, 'dist/index.d.ts'),
    'utf8',
  );
  const linearbitsUiSource = readFileSync(
    useSiblingSdk ? join(siblingSdkRoot, 'src/ui.ts') : join(installedSdkRoot, 'dist/ui.d.ts'),
    'utf8',
  );
  const linearbitsTestingSource = readFileSync(
    useSiblingSdk
      ? join(siblingSdkRoot, 'src/testing.ts')
      : join(installedSdkRoot, 'dist/testing.d.ts'),
    'utf8',
  );
  const linearbitsExportMap = {
    '@linearbits/sdk': linearbitsApiLock,
    '@linearbits/sdk/ui': linearbitsUiSource,
    '@linearbits/sdk/testing': linearbitsTestingSource,
  };
  const panelOut = execFileSync(
    process.execPath,
    [join(repoRoot, 'web/scripts/scaffold/new-panel.mjs'), 'demo-panel', 'Demo Panel', '--dry-run'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  const generatedTexts = [
    ...readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')),
    panelOut,
  ];
  const lbImportRe = /import\s*\{([^}]+)\}\s*from\s*'(@linearbits\/sdk(?:\/[a-z-]+)?)'/g;
  for (const text of generatedTexts) {
    for (const match of text.matchAll(lbImportRe)) {
      const targetSource = linearbitsExportMap[match[2]];
      assert.ok(targetSource, `unexpected @linearbits/sdk subpath ${match[2]}`);
      const symbols = match[1]
        .split(',')
        .map((part) => part.replace(/^type\s+/, '').trim())
        .filter(Boolean);
      for (const sym of symbols) {
        assert.match(
          targetSource,
          new RegExp(`\\b${sym}\\b`),
          `scaffold imported missing symbol ${sym} from ${match[2]}`,
        );
      }
    }
  }

  assert.equal(fixture.run('study-buddy').status, 1, 'refuses to overwrite an existing module');
});

test('new-extension --erp scaffolds a unified @linearbits/sdk ERP module under its category domain', async (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-extension.mjs');
  assert.equal(fixture.run('field-notes', '--erp', 'retail').status, 1, 'unknown suite');
  const result = fixture.run('field-notes', 'Field Notes', '--erp', 'crmops', '--test');
  assert.equal(result.status, 0, result.stderr);
  const dir = join(fixture.cwd, 'web/src/modules/customers/field-notes');
  const manifest = readFileSync(join(dir, 'module.ts'), 'utf8');
  assert.match(manifest, /from '@linearbits\/sdk'/);
  assert.match(manifest, /suite: "crm-ops"/);
  assert.match(manifest, /category: "Customers"/);
  assert.match(manifest, /scope: "workspace"/);
  assert.match(manifest, /load: \(\) => import\('\.\/HomePage'\)/);
  assert.match(readFileSync(join(dir, 'HomePage.tsx'), 'utf8'), /usePlatformHost\(\)/);
  assert.ok(readdirSync(dir).includes('module.test.tsx'));
  const { extensionImportViolations } = await import(
    join(repoRoot, 'web/scripts/gates/check-extension-isolation.mjs')
  );
  assert.deepEqual(extensionImportViolations(join(fixture.cwd, 'web/src/modules')), []);
  const again = fixture.run('field-notes', '--category', 'Sales');
  assert.equal(again.status, 1, 'a module ID is unique across domains');
  assert.match(again.stderr, /src\/modules\/customers\/field-notes already exists/);
});

test('new-extension --backend scaffolds a full-stack module behind one switch', (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-extension.mjs');
  assert.equal(fixture.run('crm-invoices', '--privacy').status, 1);
  assert.equal(fixture.run('crm-invoices', '--requires', 'crm-invoices').status, 1);
  assert.equal(fixture.run('crm-invoices', '--requires', 'contacts,contacts').status, 1);
  assert.equal(fixture.run('crm-invoices', '--backend').status, 1, 'backend scaffold is missing');

  const backendScript = 'scripts/scaffold/new-backend-module.mjs';
  mkdirSync(dirname(join(fixture.cwd, backendScript)), { recursive: true });
  copyFileSync(join(repoRoot, backendScript), join(fixture.cwd, backendScript));
  for (const pkg of ['app', 'domains/identity/profile']) mkdirSync(join(fixture.cwd, 'backend/internal', pkg), { recursive: true });
  const result = fixture.run(
    'crm-invoices',
    'Invoices',
    '--category',
    'Operations',
    '--requires',
    'crm-core, contacts',
    '--backend',
    '--privacy',
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /--requires "crm-core": no src\/modules\/<domain>\/crm-core\/module\.ts/);
  const core = fixture.run('crm-payouts', '--requires', 'billing', '--dry-run');
  assert.equal(core.status, 0, core.stderr);
  const manifest = readFileSync(join(fixture.cwd, 'web/src/modules/operations/crm-invoices/module.ts'), 'utf8');
  assert.match(manifest, /category: "Operations",/);
  assert.match(manifest, /requires: \["crm-core","contacts"\],/);
  assert.match(manifest, /featureFlag: "ext_crm_invoices_enabled",/);
  assert.match(manifest, /backendApiModule: "crm-invoices",/);
  const registration = readFileSync(join(fixture.cwd, 'backend/internal/app/ext_crm_invoices.go'), 'utf8');
  assert.match(registration, /RegisterModule\(ModuleSpec\{\n\t\tName:     "crm-invoices",\n\t\tCategory: "Operations",/);
  assert.match(registration, /Flag:     featureflags\.Key\(ext_crm_invoices\.FeatureFlagKey\),/);
  assert.doesNotMatch(registration, /Requires:/, 'neither required module has a Go module in the fixture');
  assert.match(result.stderr, /--requires "contacts": it has no Go module/);
  const migrations = readdirSync(join(fixture.cwd, 'backend/db/migrations/platform'));
  assert.equal(migrations.length, 1);
  assert.match(migrations[0], /^\d{14}_ext_crm_invoices\.sql$/);
  assert.equal(existsSync(join(fixture.cwd, 'db/migrations')), false);
  const handler = readFileSync(
    join(fixture.cwd, 'backend/internal/domains/enterprise/ext_crm_invoices/handler.go'),
    'utf8',
  );
  assert.match(handler, /FeatureFlagKey = "ext_crm_invoices_enabled"/);
  readFileSync(join(fixture.cwd, 'backend/internal/domains/enterprise/ext_crm_invoices/privacy_plan.go'), 'utf8');
});

test('new-extension --entity scaffolds EntityTablePage and optional Go extkit CRUD routes', (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-extension.mjs');
  const backendScript = 'scripts/scaffold/new-backend-module.mjs';
  mkdirSync(dirname(join(fixture.cwd, backendScript)), { recursive: true });
  copyFileSync(join(repoRoot, backendScript), join(fixture.cwd, backendScript));
  for (const pkg of ['app', 'domains/identity/profile']) {
    mkdirSync(join(fixture.cwd, 'backend/internal', pkg), { recursive: true });
  }

  const stateRes = fixture.run('habit-log', 'Habit Log', '--entity');
  assert.equal(stateRes.status, 0, stateRes.stderr);
  const stateHome = readFileSync(join(fixture.cwd, 'web/src/modules/workspace/habit-log/HomePage.tsx'), 'utf8');
  assert.match(stateHome, /EntityTablePage/);
  assert.match(stateHome, /createStateEntityApi/);

  const restRes = fixture.run('reading-list', 'Reading List', '--entity', '--backend');
  assert.equal(restRes.status, 0, restRes.stderr);
  const restHome = readFileSync(join(fixture.cwd, 'web/src/modules/workspace/reading-list/HomePage.tsx'), 'utf8');
  assert.match(restHome, /createRestEntityApi\(host\.fetch, "ReadingList", "\/api\/ext\/reading-list\/items"\)/);
  const restHandler = readFileSync(
    join(fixture.cwd, 'backend/internal/domains/enterprise/ext_reading_list/handler.go'),
    'utf8',
  );
  assert.match(restHandler, /extkit\.RegisterResourceRoutes/);
  assert.match(restHandler, /extkit\.NewPGKVStore\(pool, "reading-list", "ReadingList"\)/);
});

test('new-problem preserves partially authored files and honors --no-register on a dry run', (t) => {
  const fixture = scaffoldFixture(t, 'web/scripts/scaffold/new-problem.mjs');
  const target = join(fixture.cwd, 'packages/anim-animations/src/demo-sliding');
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'practice.ts'), 'export const existing = true;');
  assert.equal(fixture.run('demo-sliding', '--no-register').status, 1);
  assert.deepEqual(readdirSync(target), ['practice.ts']);
  assert.equal(readFileSync(join(target, 'practice.ts'), 'utf8'), 'export const existing = true;');

  const preview = fixture.run('array-maximum', '--dry-run', '--no-register');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /best === null \? value : Math.max\(best, value\)/);
  assert.doesNotMatch(preview.stdout, /src\/content\/community\/entries/);
});

test('new-backend-module --dry-run emits Go handler, test, privacy, flag, and ext_ registration', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'scripts/scaffold/new-backend-module.mjs'),
      'demo_ext',
      '--privacy',
      '--flag',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /backend\/internal\/domains\/enterprise\/ext_demo_ext\/handler\.go/);
  assert.match(out, /internal\/platform\/featureflags"/);
  assert.doesNotMatch(out, /linear-bits\/internal\/(?:domainevents|featureflags|profile)"/);
  assert.match(out, /backend\/internal\/app\/ext_demo_ext\.go/);
  assert.match(out, /backend\/internal\/domains\/enterprise\/ext_demo_ext\/privacy_plan\.go/);
  assert.match(out, /const FeatureFlagKey = "ext_demo_ext_enabled"/);
  assert.match(out, /MustRegisterExtensionFlag/);
  assert.match(out, /RegisterModule\(ModuleSpec\{\n\t\tName:     "demo-ext",/);
  assert.match(out, /create table if not exists platform\.ext_demo_ext_entries/);
  assert.match(out, /if key == ext_demo_ext\.FeatureFlagKey \{\n\t+return deps\.Enabled\(ctx\)/);
  assert.match(out, /ext_demo_ext\.NewHandler\(deps\.Sessions, deps\.Events, gate\)/);
  assert.match(out, /domainevents\.Subscribe\(events, domainevents\.ProblemVerified/);
  assert.match(out, /GET \/api\/ext\/demo-ext\/me/);
  assert.match(out, /func PrivacyPlan\(\) privacy\.Plan \{/);
  assert.match(out, /Owner: privacy\.ExtensionOwner\("demo-ext"\)/);
});

test('new-backend-module --requires declares core and extension requirements at registration', () => {
  const script = join(repoRoot, 'scripts/scaffold/new-backend-module.mjs');
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: repoRoot, encoding: 'utf8' });
  const result = run('--requires', 'billing, crm-core', 'crm_invoices', '--flag', '--dry-run');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /backend\/internal\/app\/ext_crm_invoices\.go/);
  assert.match(result.stdout, /\t\tRequires: \[\]string\{"billing", "crm-core"\},\n/);
  assert.doesNotMatch(result.stdout, /create table/, 'only --privacy writes a migration');
  assert.doesNotMatch(result.stderr, /"billing"/, 'billing is a core module');
  assert.match(result.stderr, /--requires "crm-core": no core module or registered extension module/);
  assert.equal(run('crm_invoices', '--requires', 'crm-invoices', '--dry-run').status, 1);
  assert.equal(run('crm_invoices', '--requires', 'jobs,jobs', '--dry-run').status, 1);
  assert.equal(run('crm_invoices', '--requires', '--dry-run').status, 1);
  const reserved = run('billing', '--dry-run');
  assert.equal(reserved.status, 1);
  assert.match(reserved.stderr, /"billing" is a core module name/);
  const pack = spawnSync(
    process.execPath,
    [join(repoRoot, 'web/scripts/scaffold/new-extension.mjs'), 'jobs', '--dry-run'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.equal(pack.status, 1);
  assert.match(pack.stderr, /"jobs" is a core module ID/);
});

test('backend scaffold rejects malformed options before creating module files', async (t) => {
  for (const args of [
    ['demo_module', '--dry-ru'],
    ['demo_module', '--domain'],
    ['demo_module', '--category'],
    ['demo_module', 'another_module'],
  ]) {
    await t.test(args.join(' '), (t) => {
      const fixture = scaffoldFixture(t, 'scripts/scaffold/new-backend-module.mjs');
      const result = fixture.run(...args);
      assert.equal(result.status, 1, 'invalid arguments must not create a module');
      assert.equal(existsSync(join(fixture.cwd, 'backend')), false);
    });
  }
});

test('migration scaffold rejects malformed options before creating migration files', async (t) => {
  for (const args of [
    ['demo_migration', '--dry-ru'],
    ['demo_migration', 'another_migration'],
  ]) {
    await t.test(args.join(' '), (t) => {
      const fixture = scaffoldFixture(t, 'scripts/scaffold/new-migration.mjs');
      const result = fixture.run(...args);
      assert.equal(result.status, 1, 'invalid arguments must not create a migration');
      assert.equal(existsSync(join(fixture.cwd, 'backend')), false);
    });
  }
});

test('new-migration --dry-run emits timestamped SQL migration under backend/db/migrations/<module>', () => {
  const out = execFileSync(
    process.execPath,
    [join(repoRoot, 'scripts/scaffold/new-migration.mjs'), 'learn', 'community_bookmarks', '--dry-run'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /backend\/db\/migrations\/learn\/\d{14}_community_bookmarks\.sql/);
  assert.doesNotMatch(out, /(?<!backend\/)db\/migrations\//);
});

test('new-migration writes only to backend/db/migrations/<module> and preserves existing migrations', (t) => {
  const fixture = scaffoldFixture(t, 'scripts/scaffold/new-migration.mjs');
  const migrationsDir = join(fixture.cwd, 'backend/db/migrations/platform');
  mkdirSync(migrationsDir, { recursive: true });
  writeFileSync(join(migrationsDir, '001_existing.sql'), 'existing');
  const result = fixture.run('platform', 'community_bookmarks');
  assert.equal(result.status, 0, result.stderr);
  const migration = readdirSync(migrationsDir).find((file) => file.endsWith('_community_bookmarks.sql'));
  assert.ok(migration);
  assert.match(readFileSync(join(migrationsDir, migration), 'utf8'), /-- Migration: platform\//);
  assert.equal(readFileSync(join(migrationsDir, '001_existing.sql'), 'utf8'), 'existing');
  assert.equal(existsSync(join(fixture.cwd, 'db/migrations')), false);
});

test('new-article --dry-run emits markdown, scenes, arc, and visual drop-ins', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'web/scripts/scaffold/new-article.mjs'),
      'spatial-mind',
      'cache-lines',
      'Why Cache Lines Matter',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /content\/articles\/spatial-mind\/99-cache-lines\.md/);
  assert.match(out, /content\/articles\/spatial-mind\/scenes\/cache-lines\.json/);
  assert.match(out, /content\/articles\/spatial-mind\/arcs\/cache-lines\.json/);
  assert.match(out, /content\/articles\/spatial-mind\/visuals\/cache-lines\.json/);
  assert.match(out, /"causal_inference"/);
  assert.match(out, /"temporal_mode"/);
  assert.match(out, /"style_mode": "handcrafted_1_12_miniature_diorama_stop_motion"/);
  assert.match(out, /"section": "First constraint in the room"/);
  assert.match(out, /"probe":/);
});

test('new-backend-module --entity --flag --dry-run passes nil pool to NewHandler in generated tests', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'scripts/scaffold/new-backend-module.mjs'),
      'demo_entities',
      '--entity',
      '--flag',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /NewHandler\(fakeAuth\{\}, nil, nil, nil\)/);
  assert.match(out, /NewHandler\(fakeAuth\{viewer: &identitykit\.Profile\{ID: "learner-1"\}\}, bus, nil, func/);
});

test('new-addon --dry-run emits @linearbits/sdk/addon package with linearbits.kind = addon', () => {
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, 'web/scripts/scaffold/new-addon.mjs'),
      'retail-receipts',
      'Retail Receipts',
      '--target',
      'price-tags',
      '--kind',
      'templates',
      '--dry-run',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.match(out, /addons\/retail-receipts\/package\.json/);
  assert.match(out, /"kind": "addon"/);
  assert.match(out, /"targetModule": "price-tags"/);
  assert.match(out, /"url": "git\+https:\/\/github\.com\/LinearBits\/linear-bits\.git"/);
  assert.match(out, /"directory": "addons\/retail-receipts"/);
  assert.match(out, /"extends": "\.\.\/tsconfig\.base\.json"/);
  assert.match(out, /defineAddon/);
  assert.match(out, /from '@linearbits\/sdk\/addon'/);
});

test('new-addon ships the AGPL matching its metadata, independently of the app license', (t) => {
  const { cwd, run } = scaffoldFixture(t, 'web/scripts/scaffold/new-addon.mjs');
  const agpl = readFileSync(join(repoRoot, 'LICENSE-AGPL'), 'utf8');
  assert.match(agpl, /GNU AFFERO GENERAL PUBLIC LICENSE/);
  writeFileSync(join(cwd, 'LICENSE'), 'Business Source License 1.1');
  writeFileSync(join(cwd, 'LICENSE-AGPL'), agpl);
  for (const out of [[], ['--out', 'standalone']]) {
    const result = run('receipts', '--target', 'price-tags', ...out);
    assert.equal(result.status, 0, result.stderr);
    const dir = join(cwd, out[1] ?? 'addons/receipts');
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'))).license, 'AGPL-3.0-or-later');
    assert.equal(readFileSync(join(dir, 'LICENSE'), 'utf8'), agpl);
  }
});
