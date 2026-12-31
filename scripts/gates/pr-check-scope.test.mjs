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
const allLanes = [...web, 'backend-full', 'backend-oss', 'erp-database'];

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
  function check(expected, { docsOnly = false, compare = base, pinBases = {} } = {}) {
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
    assert.deepEqual(
      flags,
      Object.fromEntries([
        ['docs-only', String(docsOnly)],
        ['integration-pin-bases', JSON.stringify(pinBases)],
        ...allLanes.map((lane) => [lane, String(expected.includes(lane))]),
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

test('runs all lanes for classifier and workflow edits', (t) => {
  const { write, commit, check, base } = repo(t);
  let compare = base;
  for (const path of [
    'scripts/gates/pr-check-scope.py',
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
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'change');
    return git('rev-parse', 'HEAD');
  };
}

function integration(host, bases) {
  return execFileSync('python3', [script, '--backend-integration'], {
    cwd: host.cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, INTEGRATION_PIN_BASES: JSON.stringify(bases) },
  }).trim();
}

test('Jobs employer UI and docs pin update selects unit tests and omits the integration run', (t) => {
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

  const bases = { 'linear-job': old };
  host.check([...web, 'backend-full'], { compare, pinBases: bases });
  assert.equal(integration(host, bases), 'required=false');

  // A migration in the same host change suppresses the sibling-only shortcut.
  host.write('backend/db/migrations/tenant.sql');
  host.commit();
  host.check([...web, 'backend-full', 'backend-oss', 'erp-database'], { compare });
  assert.equal(integration(host, {}), 'required=true');

  // The checkout must match the new pin, and the exact old commit must exist.
  assert.equal(integration(host, { 'linear-job': 'b'.repeat(40) }), 'required=true');
  changeJob('docs/unpinned.md');
  assert.equal(integration(host, bases), 'required=true');
});

test('mixed ERP and Jobs pins run integration if either contains non-UI inputs', (t) => {
  const host = repo(t);
  const changeErp = sibling(host, 'linear-erp');
  const changeJob = sibling(host, 'linear-job');
  const oldErp = changeErp('backend/go.mod');
  const oldJob = changeJob('backend/go.mod');
  const bases = { 'linear-erp': oldErp, 'linear-job': oldJob };
  const erpPanel = changeErp('web/modules/Panel.tsx');
  const jobDocs = changeJob('docs/architecture.md');
  const pin = (erp, job) => {
    host.write(manifest, JSON.stringify({ ...original, 'linear-erp': erp, 'linear-job': job }));
    host.commit();
  };
  pin(erpPanel, jobDocs);
  assert.equal(integration(host, bases), 'required=false');
  pin(changeErp('docs/swagger/swagger.json'), jobDocs);
  assert.equal(integration(host, bases), 'required=true');
  pin(erpPanel, changeJob('web/apps/jobs/shell/resumes/templates/catalog.json'));
  assert.equal(integration(host, { 'linear-job': oldJob }), 'required=true');
  pin(erpPanel, changeJob('backend/model.go'));
  assert.equal(integration(host, { 'linear-job': oldJob }), 'required=true');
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
