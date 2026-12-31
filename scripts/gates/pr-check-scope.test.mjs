import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const script = fileURLToPath(new URL('./pr-check-scope.py', import.meta.url));
const manifest = '.github/workspace-revisions.json';
const original = JSON.parse(readFileSync(new URL('../../' + manifest, import.meta.url), 'utf8'));
const web = ['content-pipeline', 'learn-detached-ml', 'learn-ext', 'learn-web', 'shared-anim'];
const allLanes = [
  ...web,
  'backend-full',
  'backend-integration',
  'backend-oss',
  'erp-database',
  'release-database',
];

function repo(t) {
  const root = mkdtempSync(join(tmpdir(), 'pr-check-scope-'));
  const cwd = join(root, 'linear-bits');
  mkdirSync(cwd);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const write = (name, contents = '') => {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), contents);
  };
  const commit = () => {
    git('add', '--all');
    git(
      '-c',
      'commit.gpgsign=false',
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'fixture',
    );
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  write(manifest, JSON.stringify(original));
  const base = commit();
  function check(
    expected,
    { docsOnly = false, compare = base, pinBases = {}, skipIntegration = false } = {},
  ) {
    const output = execFileSync('python3', [script, compare], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const flags = Object.fromEntries(
      output
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    );
    const selected = new Set(expected);
    if (selected.has('backend-full') && !skipIntegration) selected.add('backend-integration');
    if (skipIntegration) selected.delete('backend-integration');
    const planning = execFileSync('python3', [script, compare, '--plan'], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    const head = Object.keys(pinBases).length ? JSON.parse(git('show', 'HEAD:' + manifest)) : {};
    assert.deepEqual(
      JSON.parse(planning.trim().slice('pins='.length)),
      Object.fromEntries(
        Object.entries(pinBases).map(([name, before]) => [name, { before, after: head[name] }]),
      ),
    );
    assert.deepEqual(
      flags,
      Object.fromEntries([
        ['docs-only', String(docsOnly)],
        ...allLanes.map((lane) => [lane, String(selected.has(lane))]),
      ]),
    );
  }
  return { cwd, write, commit, check, base };
}

for (const [pin, expected] of Object.entries({
  'linear-erp': [...web, 'backend-full', 'erp-database'],
  'linear-job': [...web, 'backend-full'],
  'linear-courses': web,
  'linear-encyclopedia': web,
  'linear-memory-language': ['content-pipeline', 'learn-ext', 'learn-web'],
  'linear-browser-extension': [],
  'linear-mobile': [],
  'linear-private': [],
})) {
  test(`runs the consumers of a ${pin} pin change`, (t) => {
    const { write, commit, check } = repo(t);
    write(manifest, JSON.stringify({ ...original, [pin]: 'a'.repeat(40) }));
    commit();
    const pinBases = ['linear-job', 'linear-erp'].includes(pin) ? { [pin]: original[pin] } : {};
    check(expected, { pinBases });
  });
}

test('unions sibling pins and host paths across a multi-commit push', (t) => {
  const { write, commit, check } = repo(t);
  write(
    manifest,
    JSON.stringify({
      ...original,
      'linear-memory-language': 'a'.repeat(40),
      'linear-private': 'b'.repeat(40),
    }),
  );
  commit();
  write('backend/db/migrations/a.sql');
  commit();
  check([
    'backend-oss',
    'backend-full',
    'erp-database',
    'content-pipeline',
    'learn-ext',
    'learn-web',
  ]);
});

test('counts the old and new names of a rename', (t) => {
  const { cwd, write, commit, check } = repo(t);
  const path = 'backend/a\nb.go';
  write(path, 'example');
  const compare = commit();
  mkdirSync(join(cwd, 'docs'));
  renameSync(join(cwd, path), join(cwd, 'docs/guide.md'));
  commit();
  check(['backend-full', 'backend-oss'], { compare });
});

test('runs the matrix for an unknown path alongside a recognized one', (t) => {
  const { write, commit, check } = repo(t);
  write('web/src/button.tsx');
  write('future.config');
  commit();
  check(allLanes);
});

test('standalone ML Python changes rely on the ML suite and preserve other host checks', (t) => {
  const { write, commit, check } = repo(t);
  write('ml/services/voice/src/linearml_voice/engines.py');
  write('ml/packages/core/tests/test_architecture.py');
  commit();
  check([]);
  write('backend/cmd/server/main.go');
  commit();
  check(['backend-oss', 'backend-full']);
  write('ml/services/new-service/tests/test_new.py');
  commit();
  check(allLanes);
});

test('release database scripts run their own regression suite and shared staging keeps its consumers', (t) => {
  const { write, commit, check } = repo(t);
  write('scripts/release/workspace-database-inputs.mjs');
  write('scripts/pre-deploy-database-gate.sh');
  commit();
  check(['release-database']);
  write('scripts/stage-release-dependencies.mjs');
  commit();
  check(['shared-anim', 'release-database']);
});

test('runs all lanes for classifier and workflow edits', (t) => {
  const { write, commit, check, base } = repo(t);
  let compare = base;
  for (const path of [
    'scripts/gates/pr-check-scope.py',
    'scripts/gates/workspace_diff.py',
    'scripts/gates/pr-check-scope.test.mjs',
    '.github/workflows/pr-checks.yml',
  ]) {
    write(path);
    const next = commit();
    check(allLanes, { compare });
    compare = next;
  }
});

test('handles documentation, empty diffs and pin formatting', (t) => {
  const { write, commit, check } = repo(t);
  check([], { docsOnly: true });
  write('docs/guide.md');
  commit();
  check([], { docsOnly: true });
  write(manifest, JSON.stringify(original, null, 2));
  commit();
  check([]);
});

test('runs all lanes when the comparison cannot be proven', (t) => {
  const { check } = repo(t);
  for (const compare of ['', '0'.repeat(40), 'b'.repeat(40), 'HEAD']) {
    check(allLanes, { compare });
  }
});

test('runs the full matrix on unreadable, ambiguous or changed pin schemas', (t) => {
  const { cwd, write, commit, check } = repo(t);
  const missing = { ...original };
  delete missing['linear-job'];
  for (const content of [
    'broken',
    '[]',
    JSON.stringify(missing),
    JSON.stringify({ ...original, 'unknown-sibling': 'a'.repeat(40) }),
    JSON.stringify({ ...original, 'linear-private': 'main' }),
    JSON.stringify({ ...original, 'linear-private': '0'.repeat(40) }),
    JSON.stringify(original).replace('{', '{"linear-job":"bad",'),
  ]) {
    write(manifest, content);
    commit();
    check(allLanes);
  }
  rmSync(join(cwd, manifest));
  const absent = commit();
  check(allLanes);
  write(manifest, JSON.stringify(original));
  commit();
  check(allLanes, { compare: absent });
});

function sibling(host, name) {
  const cwd = join(dirname(host.cwd), name);
  mkdirSync(cwd);
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  return (path) => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), 'change');
    git('add', '--', path);
    git(
      '-c',
      'commit.gpgsign=false',
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'change',
    );
    return git('rev-parse', 'HEAD');
  };
}

function checkoutEndpoints(host, name, before, after) {
  const workspace = dirname(host.cwd);
  const origin = pathToFileURL(join(workspace, name)).href;
  for (const [endpoint, revision] of Object.entries({ before, after })) {
    const cwd = join(workspace, 'pin-comparison', name, endpoint);
    rmSync(cwd, { recursive: true, force: true });
    mkdirSync(cwd, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd });
    execFileSync('git', ['fetch', '-q', '--depth=1', origin, revision], { cwd });
    execFileSync('git', ['update-ref', 'HEAD', 'FETCH_HEAD'], { cwd });
  }
}

test('Jobs UI changes across four commits skip integration with both endpoints at depth one', (t) => {
  const host = repo(t);
  const changeJob = sibling(host, 'linear-job');
  const old = changeJob('backend/existing.go');
  host.write(manifest, JSON.stringify({ ...original, 'linear-job': old }));
  const compare = host.commit();
  changeJob('docs/ARCHITECTURE.md');
  changeJob('web/apps/jobs/shell/employer/EmployerWorkspace.test.tsx');
  changeJob('web/apps/jobs/shell/employer/EmployerWorkspace.tsx');
  const head = changeJob('web/apps/jobs/shell/employer/useEmployerActivity.ts');
  host.write(manifest, JSON.stringify({ ...original, 'linear-job': head }));
  host.commit();

  const opts = { compare, pinBases: { 'linear-job': old } };
  host.check([...web, 'backend-full'], opts); // No sibling trees.
  checkoutEndpoints(host, 'linear-job', old, head);
  const newTree = join(dirname(host.cwd), 'pin-comparison', 'linear-job', 'after');
  assert.throws(() =>
    execFileSync('git', ['cat-file', '-e', old], { cwd: newTree, stdio: 'pipe' }),
  );
  host.check([...web, 'backend-full'], { ...opts, skipIntegration: true });
  checkoutEndpoints(host, 'linear-job', head, head);
  host.check([...web, 'backend-full'], opts); // Wrong before checkout.
  checkoutEndpoints(host, 'linear-job', old, old);
  host.check([...web, 'backend-full'], opts); // Wrong after checkout.
  checkoutEndpoints(host, 'linear-job', old, head);

  host.write('backend/db/migrations/tenant.sql');
  host.commit();
  host.check([...web, 'backend-full', 'backend-oss', 'erp-database'], { compare });
});

test('ERP database shards and host integration use independent evidence for mixed pins', (t) => {
  const host = repo(t);
  const changeErp = sibling(host, 'linear-erp');
  const changeJob = sibling(host, 'linear-job');
  const oldErp = changeErp('backend/go.mod');
  const oldJob = changeJob('backend/go.mod');
  const erpPin = 'linear-erp';
  const jobPin = 'linear-job';
  const writePins = (erp, jobs) => {
    host.write(manifest, JSON.stringify({ ...original, [erpPin]: erp, [jobPin]: jobs }));
    return host.commit();
  };
  const compare = writePins(oldErp, oldJob);
  const erpPanel = changeErp('web/modules/Panel.tsx');
  const jobData = changeJob('web/apps/jobs/shell/resumes/templates/catalog.json');
  const opts = { compare, pinBases: { [erpPin]: oldErp, [jobPin]: oldJob } };
  writePins(erpPanel, jobData);
  checkoutEndpoints(host, erpPin, oldErp, erpPanel);
  checkoutEndpoints(host, jobPin, oldJob, jobData);
  host.check([...web, 'backend-full'], opts);

  host.write('backend/internal/app/handler.go');
  host.commit();
  host.check([...web, 'backend-oss', 'backend-full'], { compare, pinBases: { [erpPin]: oldErp } });
  const erpContract = changeErp('docs/swagger/swagger.json');
  writePins(erpContract, jobData);
  checkoutEndpoints(host, erpPin, oldErp, erpContract);
  host.check([...web, 'backend-oss', 'backend-full', 'erp-database'], {
    compare,
    pinBases: { [erpPin]: oldErp },
  });
});

test('an ERP UI-only pin skips both database lanes and keeps backend-unit', (t) => {
  const host = repo(t);
  const changeErp = sibling(host, 'linear-erp');
  const old = changeErp('backend/existing.go');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': old }));
  const compare = host.commit();
  const head = changeErp('web/modules/Panel.tsx');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': head }));
  host.commit();
  checkoutEndpoints(host, 'linear-erp', old, head);
  host.check([...web, 'backend-full'], {
    compare,
    pinBases: { 'linear-erp': old },
    skipIntegration: true,
  });
});

test('ERP Learn rail changes alongside host web edits skip database suites and keep shell contracts covered', (t) => {
  const host = repo(t);
  const changeErp = sibling(host, 'linear-erp');
  const old = changeErp('backend/existing.go');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': old }));
  const compare = host.commit();
  host.write('web/src/learn/Page.tsx');
  changeErp('web/apps/erp/shell/learnRail.ts');
  const head = changeErp('web/apps/erp/shell/learnRail.test.ts');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': head }));
  host.commit();
  checkoutEndpoints(host, 'linear-erp', old, head);
  const opts = { compare, pinBases: { 'linear-erp': old } };
  host.check([...web, 'backend-full'], { ...opts, skipIntegration: true });

  const contract = changeErp('web/apps/erp/shell/menu/kernel.generated.ts');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': contract }));
  host.commit();
  checkoutEndpoints(host, 'linear-erp', old, contract);
  host.check([...web, 'backend-full', 'erp-database'], opts);
});

test('workflow fetches the exact base of a shallow multi-commit push', (t) => {
  const host = repo(t);
  for (const name of ['docs/one.md', 'docs/two.md', 'docs/three.md']) {
    host.write(name);
    host.commit();
  }
  const cwd = join(dirname(host.cwd), 'shallow');
  execFileSync('git', ['clone', '-q', '--depth=2', pathToFileURL(host.cwd).href, cwd]);
  function classify() {
    return execFileSync('python3', [script, host.base], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  assert.match(classify(), /backend-full=true/);
  const yml = readFileSync(
    new URL('../../.github/workflows/pr-checks.yml', import.meta.url),
    'utf8',
  );
  const shell = yml.match(
    /- name: Fetch the exact comparison commit[^]*?run: \|\n([^]*?)\n      - name:/,
  )[1];
  execFileSync('bash', ['-euo', 'pipefail', '-c', shell], {
    cwd,
    env: { ...process.env, BASE: host.base },
    stdio: 'pipe',
  });
  assert.match(classify(), /docs-only=true/);
});
