import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATES } from '../../../scripts/gates/manifest.mjs';
import {
  SIBLING_SUITES,
  isSiblingMountAttached,
  missingSuiteDirs,
  resolveSiblingSuite,
  resolveSiblingSuites,
  suiteMountFor,
} from './siblingSuites.mjs';

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = join(webRoot, '..');
const read = (file) => readFileSync(file, 'utf8');
const readIfPresent = (file) => (existsSync(file) ? read(file) : '');

/** Fails once, naming every item still to add, so one run lists the whole to-do. */
function nothingMissing(missing) {
  assert.equal(missing.length, 0, `Still to add:\n  ${missing.join('\n  ')}`);
}

/** A scratch `<parent>/linear-bits/web` with the named sibling folders created. */
function workspace(t, siblingDirs = []) {
  const parent = mkdtempSync(join(tmpdir(), 'sibling-suites-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const web = join(parent, 'linear-bits', 'web');
  mkdirSync(web, { recursive: true });
  for (const dir of siblingDirs) mkdirSync(join(parent, dir), { recursive: true });
  return { parent, web };
}

test('suite ids, repos, aliases, and build switches are unique', () => {
  const unique = (values) => new Set(values).size === values.length;
  assert.ok(unique(SIBLING_SUITES.map((suite) => suite.id)));
  assert.ok(unique(SIBLING_SUITES.map((suite) => suite.repo)));
  assert.ok(unique(SIBLING_SUITES.map((suite) => suite.requireEnv)));
  assert.ok(unique(SIBLING_SUITES.flatMap((suite) => suite.mounts.map((mount) => mount.alias))));
});

// A record states one folder several times (a mount dir, a required dir, a
// test dir, inside a graph dir). A typo in one of them otherwise goes unseen.
test('each suite record is consistent with itself', () => {
  const plain = (dir) =>
    dir !== '' && dir.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
  const under = (dir, roots) => roots.some((root) => dir === root || dir.startsWith(`${root}/`));
  for (const suite of SIBLING_SUITES) {
    const at = (what) => `${suite.id}: ${what}`;
    assert.match(
      suite.repo,
      /^[a-z0-9][a-z0-9-]*$/,
      at('repo is a folder name beside linear-bits'),
    );
    assert.ok(suite.mounts.length > 0, at('has at least one mount'));
    const mountDirs = suite.mounts.map((mount) => mount.dir);
    const owned = [...mountDirs, suite.modulesDir];
    for (const dir of [
      suite.stubDir,
      ...owned,
      ...suite.requiredDirs,
      ...suite.graphDirs,
      ...suite.testDirs,
      ...suite.hostSeams,
    ]) {
      assert.ok(plain(dir), at(`"${dir}" is a plain relative path (no leading /, no ..)`));
    }
    for (const dir of owned) {
      assert.ok(under(dir, suite.graphDirs), at(`"${dir}" is inside one of graphDirs`));
    }
    for (const dir of suite.testDirs) {
      assert.ok(under(dir, owned), at(`testDirs "${dir}" is a mount dir or modulesDir`));
    }
    // A required build must fail on any folder an alias or the module loader
    // would otherwise silently replace with a stub or the host's own modules.
    assert.deepEqual(
      [...suite.requiredDirs].sort(),
      [...new Set(owned)].sort(),
      at('requiredDirs is every mount dir plus modulesDir'),
    );
  }
});

test('reader preloads require the Memory Language UI mount, independent of its platform mount', (t) => {
  const spec = SIBLING_SUITES.find((suite) => suite.id === 'memory-language');
  const ui = spec.mounts.find((mount) => mount.alias === '@memory');
  const detached = resolveSiblingSuites(workspace(t).web);
  assert.equal(isSiblingMountAttached(detached, '@memory'), false);
  const attached = resolveSiblingSuites(workspace(t, [`${spec.repo}/${ui.dir}`]).web);
  assert.equal(isSiblingMountAttached(attached, '@memory'), true);
  assert.equal(isSiblingMountAttached(attached, '@memory-platform'), false);
  assert.throws(() => isSiblingMountAttached(attached, '@typo'), /Unknown sibling mount/);
});

test('a mount points at the sibling checkout when present and at the stub when detached', (t) => {
  const spec = SIBLING_SUITES[0];
  const present = spec.mounts[0].dir;
  const attached = workspace(t, [`${spec.repo}/${present}`]);
  const suite = resolveSiblingSuite(attached.web, spec.id);
  assert.equal(suite.mounts[0].root, join(attached.parent, spec.repo, present));
  for (const mount of suite.mounts.slice(1)) assert.equal(mount.root, suite.stubRoot);
  assert.deepEqual(
    missingSuiteDirs(suite),
    spec.requiredDirs
      .filter((dir) => dir !== present && !present.startsWith(`${dir}/`))
      .map((dir) => join(attached.parent, spec.repo, dir)),
  );

  const detached = workspace(t);
  for (const entry of resolveSiblingSuites(detached.web)) {
    for (const mount of entry.mounts) assert.equal(mount.root, entry.stubRoot);
    assert.deepEqual(missingSuiteDirs(entry), entry.requiredDirs);
  }
  assert.throws(() => resolveSiblingSuite(detached.web, 'nope'), /Unknown sibling suite/);
});

test('an import specifier resolves to the alias that owns it', () => {
  const suites = resolveSiblingSuites(webRoot);
  assert.equal(suiteMountFor(suites, '@erp/kit/x').mount.alias, '@erp');
  assert.equal(suiteMountFor(suites, '@erp/kit/x').rest, 'kit/x');
  assert.equal(suiteMountFor(suites, '@erp-platform/Console').mount.alias, '@erp-platform');
  assert.equal(suiteMountFor(suites, '@jobs').rest, '');
  assert.equal(
    suiteMountFor(suites, '@jobs-platform/JobsPlatformConsole').mount.alias,
    '@jobs-platform',
  );
  assert.equal(
    suiteMountFor(suites, '@jobs-platform/JobsPlatformConsole').rest,
    'JobsPlatformConsole',
  );
  assert.equal(suiteMountFor(suites, '@jobsboard/x'), null);
  assert.equal(suiteMountFor(suites, '@/lib/x'), null);
});

// vite.config.ts is typed by the hand-written declaration file, not the code.
test('siblingSuites.d.mts declares the fields the registry and resolver produce', () => {
  const declarations = read(join(webRoot, 'scripts/lib/siblingSuites.d.mts'));
  const fields = (name) => {
    const body = new RegExp(`interface ${name} \\{([^}]*)\\}`).exec(declarations)?.[1] ?? '';
    return [...body.matchAll(/^\s*(?:readonly )?(\w+):/gm)].map((match) => match[1]).sort();
  };
  const keys = (value) => Object.keys(value).sort();
  for (const spec of SIBLING_SUITES) {
    assert.deepEqual(keys(spec), fields('SiblingSuiteSpec'), `${spec.id} record fields`);
    for (const mount of spec.mounts) assert.deepEqual(keys(mount), fields('SiblingSuiteMountSpec'));
  }
  const [resolved] = resolveSiblingSuites(webRoot);
  assert.deepEqual(keys(resolved), fields('ResolvedSiblingSuite'));
  assert.deepEqual(keys(resolved.mounts[0]), fields('ResolvedSuiteMount'));
});

test('every stub folder and host seam exists in this checkout', () => {
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    if (!existsSync(join(webRoot, suite.stubDir))) {
      missing.push(`${suite.id}: stub folder web/${suite.stubDir}/`);
    }
    for (const seam of suite.hostSeams) {
      if (!existsSync(join(webRoot, seam))) missing.push(`${suite.id}: host seam web/${seam}`);
    }
  }
  nothingMissing(missing);
});

test('tsconfig.json paths mirror the suite mounts', () => {
  const { paths } = JSON.parse(read(join(webRoot, 'tsconfig.json'))).compilerOptions;
  const mounted = new Set();
  for (const suite of SIBLING_SUITES) {
    const suitePrefix = suite.inRepoDir ? `../${suite.inRepoDir}` : `../../${suite.repo}`;
    for (const mount of suite.mounts) {
      const expected = [`${suitePrefix}/${mount.dir}/*`];
      if (mount.stub) expected.push(`${suite.stubDir}/*`);
      mounted.add(`${mount.alias}/*`);
      assert.deepEqual(paths[`${mount.alias}/*`], expected, `tsconfig paths for ${mount.alias}/*`);
      // A package mount imported by its bare name resolves to its index.ts.
      if (!mount.stub && paths[mount.alias]) {
        mounted.add(mount.alias);
        assert.deepEqual(
          paths[mount.alias],
          [`${suitePrefix}/${mount.dir}/index.ts`],
          `tsconfig paths for ${mount.alias}`,
        );
      }
    }
  }
  // A path into a suite repo or stub folder that no mount owns is an alias
  // vite.config.ts and the orphan gate will not resolve.
  for (const [alias, targets] of Object.entries(paths)) {
    const intoSuite = SIBLING_SUITES.some((suite) => {
      const suitePrefix = suite.inRepoDir ? `../${suite.inRepoDir}` : `../../${suite.repo}`;
      return targets.some(
        (target) => target.startsWith(`${suitePrefix}/`) || target.startsWith(`${suite.stubDir}/`),
      );
    });
    assert.ok(!intoSuite || mounted.has(alias), `tsconfig path ${alias} has no registry mount`);
  }
});

// The sheet uses `source(none)`, so a suite folder it does not list ships
// without CSS for the utilities only that suite uses.
test('the deferred utility sheet scans every suite UI folder', () => {
  const sheet = read(join(webRoot, 'src/styles/app-utilities.css'));
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    const sourcePrefix = suite.inRepoDir
      ? `../../../${suite.inRepoDir}`
      : `../../../../${suite.repo}`;
    const dirs = new Set([
      ...suite.mounts.filter((mount) => mount.stub).map((mount) => mount.dir),
      suite.modulesDir,
    ]);
    for (const dir of dirs) {
      const line = `@source '${sourcePrefix}/${dir}';`;
      if (!sheet.includes(line)) missing.push(`web/src/styles/app-utilities.css: ${line}`);
    }
  }
  nothingMissing(missing);
});

test('tooling that walks suite source reads the registry', () => {
  nothingMissing(
    [
      'vite.config.ts',
      'eslint.config.js',
      'knip.js',
      'scripts/gates/check-orphans.mjs',
      'scripts/gates/check-unused-exports.mjs',
      'scripts/gates/check-dead-css.mjs',
    ]
      .filter((file) => !read(join(webRoot, file)).includes("/lib/siblingSuites.mjs'"))
      .map((file) => `web/${file}: an import of scripts/lib/siblingSuites.mjs`),
  );
});

// The switch only works in the stage that builds the SPA, beside the staged
// source it guards; outside it the build falls back to the stubs silently.
test('the release image and gates stage and require every suite source', () => {
  const dockerfile = read(join(repoRoot, 'Dockerfile'));
  const webStage =
    dockerfile
      .split(/^(?=FROM )/m)
      .find((stage) => /^COPY web web$/m.test(stage))
      ?.split('\n') ?? [];
  const stager = read(join(repoRoot, 'scripts/stage-release-dependencies.mjs'));
  /** The `paths` the stager copies for `repo` in one layout, read from its source. */
  const stagedPaths = (layout, repo) => {
    const start = stager.indexOf(`\n  ${layout}: [`);
    const block = start === -1 ? '' : stager.slice(start, stager.indexOf('\n  ],', start));
    const entry = new RegExp(`name: '${repo}',\\s*paths: \\[([^\\]]*)\\]`).exec(block);
    return entry ? [...entry[1].matchAll(/'([^']+)'/g)].map((match) => match[1]) : [];
  };
  const buildGate = GATES.find((gate) => gate.id === 'learn-build');
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    if (buildGate?.env?.[suite.requireEnv] !== '1') {
      missing.push(`scripts/gates/manifest.mjs, learn-build env: ${suite.requireEnv}: '1'`);
    }
    if (suite.inRepoDir) {
      for (const line of [
        `ENV ${suite.requireEnv}=1`,
        `COPY ${suite.inRepoDir} ${suite.inRepoDir}`,
      ]) {
        if (!webStage.includes(line))
          missing.push(`Dockerfile, stage with "COPY web web": ${line}`);
      }
      continue;
    }
    for (const line of [
      `ENV ${suite.requireEnv}=1`,
      `COPY .release-deps/${suite.repo} /${suite.repo}`,
    ]) {
      if (!webStage.includes(line)) missing.push(`Dockerfile, stage with "COPY web web": ${line}`);
    }
    for (const layout of ['learn', 'all']) {
      const staged = stagedPaths(layout, suite.repo);
      for (const dir of suite.requiredDirs) {
        if (!staged.some((root) => dir === root || dir.startsWith(`${root}/`))) {
          missing.push(
            `scripts/stage-release-dependencies.mjs, ${layout} layout: ${suite.repo} paths covering ${dir}`,
          );
        }
      }
    }
  }
  nothingMissing(missing);
});

test('the workspace manifest and CI check out every suite repository', () => {
  const manifest = JSON.parse(read(join(repoRoot, 'scripts/workspace/manifest.json')));
  const byId = new Map(manifest.repositories.map((repository) => [repository.id, repository]));
  const pins = JSON.parse(read(join(repoRoot, '.github/workspace-revisions.json')));
  const action = read(join(repoRoot, '.github/actions/checkout-workspace/action.yml'));
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    if (suite.inRepoDir) continue;
    if (byId.get(suite.repo)?.path !== `../${suite.repo}`) {
      missing.push(
        `scripts/workspace/manifest.json: { id: "${suite.repo}", path: "../${suite.repo}" }`,
      );
    }
    if (!/^[a-f0-9]{40}$/.test(pins[suite.repo] ?? '')) {
      missing.push(`.github/workspace-revisions.json: a pinned commit for ${suite.repo}`);
    }
    for (const line of [`repository: LinearBits/${suite.repo}\n`, `path: ${suite.repo}\n`]) {
      if (!action.includes(line)) {
        missing.push(`.github/actions/checkout-workspace/action.yml: ${line.trim()}`);
      }
    }
  }
  nothingMissing(missing);
});

// `testDirs` is read only by a per-suite vitest config that names its suite.
test('every suite has a release test config, script and gate', () => {
  const { scripts } = JSON.parse(read(join(webRoot, 'package.json')));
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    const config = `vitest.${suite.id}.config.ts`;
    if (
      !readIfPresent(join(webRoot, config)).includes(`resolveSiblingSuite(here, '${suite.id}')`)
    ) {
      missing.push(`web/${config} calling resolveSiblingSuite(here, '${suite.id}')`);
    }
    if (!scripts[`test:${suite.id}`]?.includes(`--config ${config}`)) {
      missing.push(`web/package.json script "test:${suite.id}" running --config ${config}`);
    }
    const command = `npm --prefix web run test:${suite.id}`;
    if (!GATES.some((gate) => gate.command === command)) {
      missing.push(`scripts/gates/manifest.mjs: a release gate running ${command}`);
    }
  }
  nothingMissing(missing);
});

test('every suite has a lazy shell route and a core module switch', () => {
  // The route table is generated from the pages' `*.route.ts`; a suite's entry
  // may also sit behind a shell page wrapper the table imports eagerly.
  const routes = [
    'src/shell/routing/routeTable.generated.tsx',
    'src/shell/memoryLanguageChunks.ts',
    ...readdirSync(join(webRoot, 'src/shell/routing/pages')).map(
      (name) => `src/shell/routing/pages/${name}`,
    ),
  ]
    .map((file) => read(join(webRoot, file)))
    .join('\n');
  const coreModules = read(join(webRoot, 'src/lib/extensions/coreModules.ts'));
  const missing = [];
  for (const suite of SIBLING_SUITES) {
    if (!suite.mounts.some((mount) => routes.includes(`import('${mount.alias}/`))) {
      missing.push(
        `a page's *.route.ts load (or its shell/routing/pages wrapper): a lazy import('${suite.mounts[0].alias}/…')`,
      );
    }
    if (!coreModules.includes(`id: '${suite.id}',`)) {
      missing.push(`web/src/lib/extensions/coreModules.ts: a core module with id: '${suite.id}'`);
    }
  }
  nothingMissing(missing);
});
