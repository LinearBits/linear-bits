import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const dependencies = Object.keys(manifest.dependencies);
const bundled = manifest.bundleDependencies === true ? dependencies : manifest.bundleDependencies;
assert.deepEqual(
  [...(bundled ?? [])].sort(),
  [...dependencies].sort(),
  'Every audited runtime dependency must be bundled.',
);

for (const [parent, dependency, expected] of [
  ['draft-js', 'immutable', '3.8.4'],
  ['@draft-js-plugins/linkify', 'linkify-it', '5.0.2'],
]) {
  const fromParent = createRequire(require.resolve(parent));
  assert.equal(
    fromParent(`${dependency}/package.json`).version,
    expected,
    `${parent} must resolve the audited ${dependency} release before packing.`,
  );
}

const draftPath = require.resolve('draft-js');
for (const name of dependencies) {
  const fromDependency = createRequire(require.resolve(name));
  assert.equal(
    fromDependency.resolve('draft-js'),
    draftPath,
    `${name} resolves a separate Draft.js.`,
  );
  if (require(`${name}/package.json`).dependencies?.immutable) {
    assert.equal(
      fromDependency('immutable/package.json').version,
      '3.8.4',
      `${name} must resolve the audited immutable release.`,
    );
  }
}

console.log('Verified bundled Draft.js and linkify runtime dependencies.');
