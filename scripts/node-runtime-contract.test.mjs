import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const requiredVersion = '24.19.0';
const read = (path) => readFileSync(join(root, path), 'utf8');

test('shipping Node runtimes use the exact supported version', () => {
  assert.equal(read('.nvmrc').trim(), requiredVersion);
  assert.equal(JSON.parse(read('package.json')).engines.node, requiredVersion);
  assert.equal(
    JSON.parse(read('linear-services/hocuspocus/package.json')).engines.node,
    requiredVersion,
  );

  const dockerfiles = ['Dockerfile'];
  for (const dockerfile of dockerfiles) {
    const nodeImages = [...read(dockerfile).matchAll(/^FROM node:([^\s]+)/gm)].map(
      (match) => match[1],
    );
    assert.ok(nodeImages.length > 0, `${dockerfile} has no Node base image`);
    for (const image of nodeImages) {
      assert.ok(image.startsWith(`${requiredVersion}-`), `${dockerfile} uses node:${image}`);
    }
  }
});

test('runner certification fails closed on the exact Node toolchain', () => {
  const source = read('web/scripts/check-production-runner-compatibility.mts');
  assert.match(source, /process\.versions\.node !== nodeVersion/);
  assert.match(source, /Node \$\{nodeVersion\} is required for runner certification/);
});

test('the service worker build locks the native Rollup package for every supported platform', () => {
  const { packages } = JSON.parse(read('package-lock.json'));
  const native = Object.entries(packages['node_modules/rollup'].optionalDependencies)
    .filter(([name]) => name.startsWith('@rollup/rollup-'));
  assert.ok(native.length > 0);
  for (const [name, version] of native) {
    const binding = packages[`node_modules/${name}`];
    assert.equal(binding?.version, version, `missing locked package for ${name}`);
    assert.ok(binding.integrity, `missing integrity hash for ${name}`);
  }
});
