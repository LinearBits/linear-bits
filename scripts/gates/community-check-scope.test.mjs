import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const script = fileURLToPath(new URL('./community-check-scope.py', import.meta.url));
const manifest = '.github/workspace-revisions.json';
const pins = JSON.parse(readFileSync(new URL('../../' + manifest, import.meta.url), 'utf8'));
const workflow = readFileSync(
  new URL('../../.github/workflows/community.yml', import.meta.url),
  'utf8',
);

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'community-scope-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: root, encoding: 'utf8' },
    ).trim();
  function write(file, value = 'changed') {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), value);
  }
  function commit() {
    git('add', '--all');
    git('commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  }
  git('init', '-q');
  write(manifest, JSON.stringify(pins));
  const base = commit();
  function check(app, ml, ref = base) {
    const output = execFileSync('python3', [script, ref], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(output, `app=${app}\nml=${ml}\n`);
  }
  return { root, write, commit, check };
}

test('selects standalone app and ML work independently across the whole push', (t) => {
  const { write, commit, check } = fixture(t);
  write('docs/BUILD.md');
  commit();
  check(false, false);
  write('web/src/App.tsx');
  commit();
  check(true, false);
  write('ml/packages/core/tests/test_policy.py');
  commit();
  check(true, true);
});

test('retains source-export proof and distinguishes ML sources from shared contract files', (t) => {
  const { root, write, commit, check } = fixture(t);
  write('ml/services/voice/src/engine.py');
  const source = commit();
  check(false, true);
  mkdirSync(join(root, 'docs'));
  renameSync(join(root, 'ml/services/voice/src/engine.py'), join(root, 'docs/old.md'));
  commit();
  check(false, true, source);
  write('ml/services/voice/openapi.json');
  commit();
  check(true, true);
});

test('checks all consumed workspace pins and keeps malformed or unknown inputs on both suites', (t) => {
  const { write, commit, check } = fixture(t);
  write(
    manifest,
    JSON.stringify({ ...pins, 'linear-private': 'f'.repeat(40), 'linear-mobile': 'f'.repeat(40) }),
  );
  commit();
  check(false, false);
  for (const name of Object.keys(pins).filter(
    (key) => !['linear-mobile', 'linear-private'].includes(key),
  )) {
    write(manifest, JSON.stringify({ ...pins, [name]: 'e'.repeat(40) }));
    commit();
    check(true, false);
  }
  write(manifest, JSON.stringify({ ...pins, extra: 'f'.repeat(40) }));
  commit();
  check(true, true);
  write(manifest, '{"linear-erp":"invalid"}');
  commit();
  check(true, true);
});

test('falls back on unavailable history, manual dispatch and unknown host inputs', (t) => {
  const { write, commit, check } = fixture(t);
  check(true, true, '');
  check(true, true, '0'.repeat(40));
  check(true, true, 'b'.repeat(40));
  write('docs/unchanged-policy.md');
  write('new-tool-config.yml');
  commit();
  check(true, true);
});

test('both suites cover changes to shared scope code and unrecognized ML packages', (t) => {
  const { write, commit, check } = fixture(t);
  write('ml/services/new-service/src/engine.py');
  const unknown = commit();
  check(true, true);
  write('scripts/gates/workspace_diff.py');
  commit();
  check(true, true, unknown);
  assert.ok(workflow.includes('/scripts/gates/workspace_diff.py'));
});

test('the export and docs proofs are unconditional and the expensive consumers use their own decision', () => {
  for (const name of [
    'Check documentation and compact the checkout',
    'Prepare and verify the source export',
  ]) {
    const step = workflow.split(`- name: ${name}\n`)[1].split('\n      - ')[0];
    assert.doesNotMatch(step, /\n        if:/);
  }
  for (const name of [
    'Start and verify the exported contributor stack',
    'Check independent packages from the source export',
    'Build Learn and verify the exported API',
  ]) {
    assert.ok(workflow.includes(`- name: ${name}\n        if: needs.scope.outputs.app != 'false'`));
  }
  assert.ok(workflow.includes("needs.scope.outputs.ml != 'false'"));
});

test('retrieves the exact base of a shallow multi-commit push before selecting suites', (t) => {
  const { root, write, commit } = fixture(t);
  write('docs/base.md');
  const base = commit();
  for (const file of ['docs/one.md', 'docs/two.md', 'docs/three.md']) {
    write(file);
    commit();
  }
  const sibling = mkdtempSync(join(tmpdir(), 'community-scope-shallow-'));
  t.after(() => rmSync(sibling, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', '--depth=2', pathToFileURL(root).href, sibling]);
  const section = workflow.split('id: scope\n')[1].split('run: |\n')[1].split('\n      - ')[0];
  const shell = section.split('          python3 scripts/gates/community-check-scope.py')[0];
  execFileSync('bash', ['-euo', 'pipefail', '-c', shell], {
    cwd: sibling,
    env: { ...process.env, BASE: base },
    stdio: 'pipe',
  });
  const result = execFileSync('python3', [script, base], { cwd: sibling, encoding: 'utf8' });
  assert.equal(result, 'app=false\nml=false\n');
});

test('runs ML on Fast PR events while restricting the source export to nightly and manual runs', () => {
  for (const trigger of [
    'schedule:',
    "cron: '0 4 * * *'",
    'push:',
    'branches: [main, development]',
    'pull_request:',
    'merge_group:',
    'workflow_dispatch:',
  ])
    assert.ok(workflow.includes(trigger));
  const app = workflow.split('  standalone:\n')[1].split('    runs-on:')[0];
  assert.ok(app.includes("github.event_name == 'schedule'"));
  assert.ok(app.includes("github.event_name == 'workflow_dispatch'"));
  assert.doesNotMatch(app, /github\.event_name == 'push'/);
  const ml = workflow.split('  ml:\n')[1].split('    runs-on:')[0];
  assert.ok(ml.includes("needs.scope.outputs.ml != 'false'"));
});
