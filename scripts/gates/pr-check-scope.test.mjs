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

const boolKeys = [
  'docs-only',
  'docs-oss',
  'release-database',
  'migrations-changed',
  'packages-changed',
  'scripts-changed',
  'web-changed',
  'web-content-changed',
  'web-full-format',
  'backend-changed',
  'backend-full-hermetic',
  'backend-sqlc',
  'backend-arch',
  'backend-openapi',
  'backend-erp-contracts',
  'erp-ratchet',
  'jobs-ratchet',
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
  function run(compare = base) {
    const output = execFileSync('python3', [script, compare], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return Object.fromEntries(
      output
        .trim()
        .split('\n')
        .map((line) => {
          const idx = line.indexOf('=');
          return [line.slice(0, idx), line.slice(idx + 1)];
        }),
    );
  }
  function check(expectedTrue = [], { packageList = '', compare = base, pinBases } = {}) {
    const flags = run(compare);
    const wanted = new Set(expectedTrue);
    const expected = Object.fromEntries(boolKeys.map((key) => [key, String(wanted.has(key))]));
    expected['package-list'] = packageList;
    assert.deepEqual(flags, expected);
    if (pinBases !== undefined) {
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
    }
  }
  function checkFull(compare = base) {
    check(
      boolKeys.filter((k) => k !== 'docs-only'),
      { packageList: 'ALL', compare },
    );
  }
  return { cwd, write, commit, check, checkFull, base };
}

test('single web UI file runs only fast-web, not docs, packages, or backend', (t) => {
  const { write, commit, check } = repo(t);
  write('web/src/components/Button.tsx', 'export const Button = () => null;\n');
  commit();
  check(['web-changed']);
});

test('single backend Go file runs only fast-backend without npm ci or migration smoke', (t) => {
  const { write, commit, check } = repo(t);
  write('backend/internal/domains/learning/foo/bar.go', 'package foo\n');
  commit();
  check(['backend-changed']);
});

test('migration change triggers docs-oss, migration-smoke, backend-sqlc, and full hermetic', (t) => {
  const { write, commit, check } = repo(t);
  write('backend/db/migrations/platform/20261231000000_test.sql', 'SELECT 1;\n');
  commit();
  check(['docs-oss', 'migrations-changed', 'backend-changed', 'backend-full-hermetic', 'backend-sqlc']);
});

test('single workspace package change scopes package-list to that package only', (t) => {
  const { write, commit, check } = repo(t);
  write('packages/sdk/src/index.ts', 'export {};\n');
  commit();
  check(['packages-changed', 'web-content-changed'], { packageList: 'packages/sdk' });
});

test('docs-only change sets docs-only and docs-oss with zero heavy jobs', (t) => {
  const { write, commit, check } = repo(t);
  check(['docs-only']);
  write('docs/TESTING.md', '# Testing\n');
  commit();
  check(['docs-only', 'docs-oss']);
});

test('standalone ML Python changes rely on community.yml ML job', (t) => {
  const { write, commit, check, checkFull } = repo(t);
  write('ml/services/voice/src/linearml_voice/engines.py');
  write('ml/packages/core/tests/test_architecture.py');
  commit();
  check([]);
  write('ml/services/new-service/tests/test_new.py');
  commit();
  checkFull();
});

test('release database scripts trigger release-database only', (t) => {
  const { write, commit, check } = repo(t);
  write('scripts/release/workspace-database-inputs.mjs');
  write('scripts/pre-deploy-database-gate.sh');
  commit();
  check(['release-database']);
  write('scripts/stage-release-dependencies.mjs');
  commit();
  check(['release-database', 'scripts-changed']);
});

test('counts both endpoints of a rename', (t) => {
  const { cwd, write, commit, check } = repo(t);
  const path = 'backend/a\nb.go';
  write(path, 'example');
  const compare = commit();
  mkdirSync(join(cwd, 'docs'));
  renameSync(join(cwd, path), join(cwd, 'docs/guide.md'));
  commit();
  check(['docs-oss', 'backend-changed'], { compare });
});

test('global and workflow edits fall back to full fast matrix', (t) => {
  const { write, commit, checkFull, base } = repo(t);
  let compare = base;
  for (const path of [
    'scripts/gates/pr-check-scope.py',
    'scripts/gates/workspace_diff.py',
    '.github/workflows/pr-checks.yml',
    'package-lock.json',
  ]) {
    write(path);
    const next = commit();
    checkFull(compare);
    compare = next;
  }
});

test('unrelated workflow edits trigger docs-oss only', (t) => {
  const { write, commit, check } = repo(t);
  write('.github/workflows/avoid-typos.yml', 'name: Spelling\n');
  commit();
  check(['docs-oss']);
});

test('unreadable history or invalid pin schema falls back to full fast matrix', (t) => {
  const { write, commit, checkFull } = repo(t);
  for (const compare of ['', '0'.repeat(40), 'b'.repeat(40), 'HEAD']) {
    checkFull(compare);
  }
  write(manifest, 'broken');
  commit();
  checkFull();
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

test('UI-only ERP and Jobs pins skip migration-smoke and full hermetic', (t) => {
  const host = repo(t);
  const changeErp = sibling(host, 'linear-erp');
  const old = changeErp('backend/existing.go');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': old }));
  const compare = host.commit();
  const head = changeErp('web/modules/Panel.tsx');
  host.write(manifest, JSON.stringify({ ...original, 'linear-erp': head }));
  host.commit();
  checkoutEndpoints(host, 'linear-erp', old, head);
  host.check(['web-changed', 'backend-changed', 'backend-arch', 'erp-ratchet'], {
    compare,
    pinBases: { 'linear-erp': old },
  });
});

test('workflow fetches the exact base of a shallow multi-commit push', (t) => {
  const host = repo(t);
  for (const name of ['docs/one.md', 'docs/two.md', 'docs/three.md']) {
    host.write(name);
    host.commit();
  }
  const cwd = join(dirname(host.cwd), 'shallow');
  execFileSync('git', ['clone', '-q', '--depth=2', pathToFileURL(host.cwd).href, cwd]);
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
  const out = execFileSync('python3', [script, host.base], { cwd, encoding: 'utf8' });
  assert.match(out, /docs-only=true/);
  assert.match(out, /docs-oss=true/);
});
