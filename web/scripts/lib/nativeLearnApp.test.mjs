import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativeLearnAppRoot, nativeLearnAppTargets } from './nativeLearnApp.mjs';

/** A scratch parent folder holding linear-bits/ and, when asked, linear-mobile/apps/linear-learn/. */
function workspace(t, { sibling }) {
  const parent = mkdtempSync(join(tmpdir(), 'native-learn-app-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const padRoot = join(parent, 'linear-bits');
  const repo = join(parent, 'linear-mobile');
  const learn = join(repo, 'apps', 'linear-learn');
  mkdirSync(padRoot);
  if (sibling) {
    mkdirSync(learn, { recursive: true });
    writeFileSync(join(repo, 'package.json'), '{}');
    writeFileSync(join(learn, 'package.json'), '{}');
  }
  return { parent, padRoot, repo, learn };
}

test('resolves apps/linear-learn inside linear-mobile beside linear-bits and roots its targets there', (t) => {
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

test('follows overrides to either apps/linear-learn or linear-mobile root and rejects missing paths', (t) => {
  const { parent, repo, learn } = workspace(t, { sibling: true });
  const elsewhere = join(parent, 'worktree', 'linear-bits');
  assert.equal(
    nativeLearnAppRoot(elsewhere, { LINEARBITS_MOBILE_LEARN_ROOT: `  ${learn}  ` }),
    learn,
  );
  assert.equal(nativeLearnAppRoot(elsewhere, { LINEARBITS_MOBILE_LEARN_ROOT: repo }), learn);
  assert.deepEqual(
    nativeLearnAppTargets(elsewhere, [['src/data/a.ts', 'x']], {
      LINEARBITS_MOBILE_LEARN_ROOT: learn,
    }),
    [[join(learn, 'src/data/a.ts'), 'x']],
  );

  const missing = { LINEARBITS_MOBILE_LEARN_ROOT: join(parent, 'missing') };
  assert.throws(() => nativeLearnAppRoot(elsewhere, missing), /LINEARBITS_MOBILE_LEARN_ROOT/);
  assert.throws(
    () => nativeLearnAppTargets(elsewhere, [], missing),
    /LINEARBITS_MOBILE_LEARN_ROOT/,
  );
});
