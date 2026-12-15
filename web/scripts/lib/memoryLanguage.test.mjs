import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const lib = new URL('./memoryLanguage.mjs', import.meta.url).href;

/** Runs skipWithoutMemoryLanguage against an empty checkout under `env`. */
function skipWith(t, env) {
  const missing = mkdtempSync(join(tmpdir(), 'memory-language-missing-'));
  t.after(() => rmSync(missing, { recursive: true, force: true }));
  const {
    GITHUB_ACTIONS: _ci,
    LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE: _flag,
    ...base
  } = process.env;
  return spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { skipWithoutMemoryLanguage } = await import(${JSON.stringify(lib)});
       console.log(skipWithoutMemoryLanguage('probe') ? 'skipped' : 'ran');`,
    ],
    { env: { ...base, MEMORY_LANGUAGE_DIR: missing, ...env }, encoding: 'utf8' },
  );
}

test('a missing Memory Language checkout skips with a warning locally', (t) => {
  const run = skipWith(t, {});
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), 'skipped');
});

test('a missing checkout fails when the source is required', (t) => {
  const run = skipWith(t, { LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE: '1' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /reads Memory Language sources/);
});

test('GitHub Actions never skips silently unless a detached job opts out', (t) => {
  const ci = skipWith(t, { GITHUB_ACTIONS: 'true' });
  assert.notEqual(ci.status, 0);
  assert.match(ci.stderr, /reads Memory Language sources/);
  const detached = skipWith(t, {
    GITHUB_ACTIONS: 'true',
    LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE: '0',
  });
  assert.equal(detached.status, 0, detached.stderr);
  assert.equal(detached.stdout.trim(), 'skipped');
});
