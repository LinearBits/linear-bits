import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  access,
  rm,
  copyFile,
  symlink,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { extractErrorMaps } from './extract-error-maps.mjs';

test('keeps private maps out of public assets and records the exact release', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'error-maps-'));
  try {
    const dist = path.join(root, 'dist');
    await mkdir(path.join(dist, 'assets'), { recursive: true });
    await writeFile(path.join(dist, 'assets/app.js.map'), '{}');
    await writeFile(path.join(dist, 'assets/app.js'), 'throw Error("boom")');
    const privateRoot = path.join(root, 'private');
    assert.equal(await extractErrorMaps(dist, privateRoot, 'release-123'), 1);
    await assert.rejects(access(path.join(dist, 'assets/app.js.map')));
    assert.equal(await readFile(path.join(privateRoot, 'release-123/app.js.map'), 'utf8'), '{}');
    assert.deepEqual(
      JSON.parse(await readFile(path.join(privateRoot, 'release-123/manifest.json'), 'utf8')),
      { release: 'release-123', assets: ['app.js.map'] },
    );
    await assert.rejects(extractErrorMaps(dist, privateRoot, '../bad-release'));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('extracts maps when the CLI is launched through a symlink', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'error-maps-cli-'));
  try {
    const scripts = path.join(root, 'scripts');
    const dist = path.join(root, 'dist');
    await mkdir(scripts);
    await mkdir(dist);
    const source = path.join(scripts, 'extract-error-maps.mjs');
    await copyFile(new URL('./extract-error-maps.mjs', import.meta.url), source);
    const modules = path.resolve(fileURLToPath(import.meta.resolve('vite/package.json')), '../..');
    await symlink(modules, path.join(root, 'node_modules'), 'junction');
    const alias = path.join(root, 'script-link');
    await symlink(scripts, alias, 'junction');
    await writeFile(path.join(dist, 'app.js.map'), '{}');

    await promisify(execFile)(process.execPath, [path.join(alias, 'extract-error-maps.mjs')], {
      env: { ...process.env, VITE_BUILD_ID: 'fixture' },
    });

    await assert.rejects(access(path.join(dist, 'app.js.map')));
    assert.equal(
      await readFile(path.join(root, '.private-error-maps/fixture/app.js.map'), 'utf8'),
      '{}',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
