import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installPinnedSource } from './pinned-source.mjs';

const source = { name: 'sdk', revision: 'new', required: ['index.js'] };

function cache(t) {
  const root = mkdtempSync(join(tmpdir(), 'pinned-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'cache');
  mkdirSync(target);
  writeFileSync(join(target, 'index.js'), 'local edits');
  const install = (options = {}) =>
    installPinnedSource(
      source,
      target,
      {},
      {
        replace: true,
        unpack(stage) {
          writeFileSync(join(stage, 'index.js'), source.revision);
        },
        verify(dir, pin) {
          if (readFileSync(join(dir, 'index.js'), 'utf8') !== pin.revision)
            throw new Error('wrong object');
        },
        ...options,
      },
    );
  function check(expected) {
    assert.deepEqual(readdirSync(root), ['cache']);
    assert.equal(readFileSync(join(target, 'index.js'), 'utf8'), expected);
  }
  return { install, check, root };
}

test('failed verification and missing required files leave the old cache and no staging directory', (t) => {
  const { install, check } = cache(t);
  assert.throws(
    () => install({ unpack: (dir) => writeFileSync(join(dir, 'index.js'), 'wrong') }),
    /wrong object/,
  );
  check('local edits');
  assert.throws(() => install({ unpack() {}, verify() {} }), /missing required packages/);
  check('local edits');
});

test('a failed final rename restores the previous cache', (t) => {
  const { install, check, root } = cache(t);
  const vanished = join(root, 'vanished');
  assert.throws(
    () =>
      install({
        hasRequired(dir) {
          renameSync(dir, vanished);
          return true;
        },
      }),
    { code: 'ENOENT' },
  );
  rmSync(vanished, { recursive: true });
  check('local edits');
});

test('a competing checkout must match the pin unless replacement was explicitly requested', (t) => {
  const { install, check } = cache(t);
  assert.throws(() => install({ replace: false }), /wrong object/);
  check('local edits');
  install();
  check('new');
  install({ replace: false });
  check('new');
});

test('a conflicting installer cannot destroy the previous cache or the competing files', (t) => {
  const { install, root } = cache(t);
  const rename = fs.renameSync;
  const replacement = t.mock.method(fs, 'renameSync', (from, to) => {
    rename(from, to);
    if (to.endsWith('.previous')) {
      mkdirSync(from);
      writeFileSync(join(from, 'index.js'), 'competing cache');
    }
  });
  syncBuiltinESMExports();
  try {
    assert.throws(
      () => install(),
      (error) => {
        assert.match(error.message, /Previous cache preserved/);
        const previous = error.message.split('preserved at ')[1];
        assert.equal(readFileSync(join(previous, 'index.js'), 'utf8'), 'local edits');
        assert.equal(readFileSync(join(root, 'cache/index.js'), 'utf8'), 'competing cache');
        return true;
      },
    );
  } finally {
    replacement.mock.restore();
    syncBuiltinESMExports();
  }
});
