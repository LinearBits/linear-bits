import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativeLearnAppRoot, nativeLearnAppTargets } from './nativeLearnApp.mjs';

/** A scratch parent folder holding linear-bits/ and, when asked, linear-mobile/. */
function workspace(t, { sibling }) {
  const parent = mkdtempSync(join(tmpdir(), 'native-learn-app-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const padRoot = join(parent, 'linear-bits');
  const learn = join(parent, 'linear-mobile-oss');
  mkdirSync(padRoot);
  if (sibling) {
    mkdirSync(learn, { recursive: true });
    writeFileSync(join(learn, 'package.json'), '{}');
  }
  return { parent, padRoot, learn };
}

test('resolves the checkout beside linear-bits and roots its targets there', (t) => {
  const { padRoot, learn } = workspace(t, { sibling: true });
  assert.equal(nativeLearnAppRoot(padRoot, {}), learn);
  assert.deepEqual(nativeLearnAppTargets(padRoot, [['src/data/a.ts', 'x']], {}), [
    [join(learn, 'src/data/a.ts'), 'x'],
  ]);
});

test('skips the native targets when no checkout sits beside linear-bits', (t) => {
  const { padRoot } = workspace(t, { sibling: false });
  assert.equal(nativeLearnAppRoot(padRoot, {}), null);
  assert.deepEqual(nativeLearnAppTargets(padRoot, [['src/data/a.ts', 'x']], {}), []);
});

test('follows the override and rejects one that points nowhere', (t) => {
  const { parent, learn } = workspace(t, { sibling: true });
  const elsewhere = join(parent, 'worktree', 'linear-bits');
  const env = { LINEARBITS_MOBILE_LEARN_ROOT: `  ${learn}  ` };
  assert.equal(nativeLearnAppRoot(elsewhere, env), learn);
  assert.deepEqual(nativeLearnAppTargets(elsewhere, [['src/data/a.ts', 'x']], env), [
    [join(learn, 'src/data/a.ts'), 'x'],
  ]);

  const missing = { LINEARBITS_MOBILE_LEARN_ROOT: join(parent, 'missing') };
  assert.throws(() => nativeLearnAppRoot(elsewhere, missing), /LINEARBITS_MOBILE_LEARN_ROOT/);
  assert.throws(
    () => nativeLearnAppTargets(elsewhere, [], missing),
    /LINEARBITS_MOBILE_LEARN_ROOT/,
  );
});
