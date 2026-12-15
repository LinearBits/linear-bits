import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import { resolveBrowserExtensionRoot, syncCaptureExtension } from './sync-capture-extension.mjs';

test('syncCaptureExtension degrades gracefully when linear-browser-extension is absent unless required', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'sync-capture-ext-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoDir = join(root, 'linear-bits');
  const webDir = join(repoDir, 'web');
  mkdirSync(webDir, { recursive: true });

  const env = { LINEARBITS_BROWSER_EXTENSION_ROOT: join(root, 'missing-browser-extension') };
  const skipped = await syncCaptureExtension({ env, webDir, repoDir });
  assert.equal(skipped.skipped, true);
  assert.equal(existsSync(skipped.outputPath), false);

  await assert.rejects(
    () =>
      syncCaptureExtension({
        env: { ...env, LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE: '1' },
        webDir,
        repoDir,
      }),
    /LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE=1/,
  );
});

async function prebuiltFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'sync-capture-ext-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoDir = join(root, 'linear-bits');
  const webDir = join(repoDir, 'web');
  const extRepo = join(root, 'linear-browser-extension-oss');
  mkdirSync(webDir, { recursive: true });
  mkdirSync(join(extRepo, 'extensions/creators/dist'), { recursive: true });
  writeFileSync(
    join(extRepo, 'extensions/creators/package.json'),
    JSON.stringify({
      name: '@linearbits/extension-creators',
      scripts: { build: 'node build.cjs' },
      devDependencies: { vite: '*' },
    }),
  );
  mkdirSync(join(extRepo, 'scripts'));
  writeFileSync(
    join(extRepo, 'scripts/extension-notices.mjs'),
    `
    export async function verifyCreatorsPackage(readEntry) {
      if ((await readEntry('NOTICE'))?.toString() !== 'current') {
        throw new Error('Outdated NOTICE in Creators ZIP. Rebuild the extension.');
      }
    }`,
  );
  const zip = new JSZip();
  zip.file('NOTICE', 'current');
  const source = join(extRepo, 'extensions/creators/dist/linearbits-capture-extension.zip');
  const original = await zip.generateAsync({ type: 'nodebuffer' });
  writeFileSync(source, original);
  return { repoDir, webDir, extRepo, zip, source, original };
}

test('syncCaptureExtension copies prebuilt zip from sibling linear-browser-extension checkout', async (t) => {
  const { repoDir, webDir, extRepo, zip, source, original } = await prebuiltFixture(t);
  assert.equal(resolveBrowserExtensionRoot({}, { root: repoDir }), extRepo);
  const result = await syncCaptureExtension({ env: {}, webDir, repoDir });
  assert.equal(result.skipped, false);
  assert.deepEqual(readFileSync(result.outputPath), original);
  zip.file('NOTICE', 'obsolete');
  writeFileSync(source, await zip.generateAsync({ type: 'nodebuffer' }));
  await assert.rejects(syncCaptureExtension({ env: {}, webDir, repoDir }), /Outdated NOTICE/);
  assert.deepEqual(readFileSync(result.outputPath), original);
});

test('syncCaptureExtension rebuilds only outdated notices with installed dependencies and rechecks once', async (t) => {
  const { repoDir, webDir, extRepo, zip, source, original } = await prebuiltFixture(t);
  const creators = join(extRepo, 'extensions/creators');
  writeFileSync(join(extRepo, 'package.json'), '{"private":true,"workspaces":["extensions/*"]}');
  mkdirSync(join(extRepo, 'node_modules'));
  writeFileSync(
    join(creators, 'build.cjs'),
    `
    const fs = require('node:fs');
    fs.appendFileSync('builds', '1');
    fs.copyFileSync('replacement.zip', 'dist/linearbits-capture-extension.zip');
  `,
  );
  const builds = join(creators, 'builds');
  const replacement = join(creators, 'replacement.zip');
  const options = { repoDir, webDir, env: { PATH: process.env.PATH } };
  const output = join(webDir, 'public/downloads/linearbits-capture-extension.zip');
  zip.file('NOTICE', 'obsolete');
  const stale = await zip.generateAsync({ type: 'nodebuffer' });
  writeFileSync(source, stale);
  await assert.rejects(syncCaptureExtension(options), /Outdated NOTICE/);
  assert.equal(existsSync(builds), false);

  mkdirSync(join(extRepo, 'node_modules/vite'));
  writeFileSync(join(extRepo, 'node_modules/vite/package.json'), '{"name":"vite"}');
  writeFileSync(source, 'corrupt');
  await assert.rejects(syncCaptureExtension(options), /zip/i);
  assert.equal(existsSync(builds), false);

  writeFileSync(source, stale);
  writeFileSync(replacement, stale);
  await assert.rejects(syncCaptureExtension(options), /Outdated NOTICE/);
  assert.equal(readFileSync(builds, 'utf8'), '1');
  assert.equal(existsSync(output), false);

  writeFileSync(replacement, original);
  await syncCaptureExtension(options);
  assert.equal(readFileSync(builds, 'utf8'), '11');
  assert.deepEqual(readFileSync(output), original);
});

test('syncCaptureExtension skips when sibling exists without built zip or node_modules unless required', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'sync-capture-ext-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoDir = join(root, 'linear-bits');
  const webDir = join(repoDir, 'web');
  const extRepo = join(root, 'linear-browser-extension-oss');
  mkdirSync(webDir, { recursive: true });
  mkdirSync(join(extRepo, 'extensions/creators'), { recursive: true });
  writeFileSync(
    join(extRepo, 'extensions/creators/package.json'),
    '{"name":"@linearbits/extension-creators"}\n',
  );

  const skipped = await syncCaptureExtension({ env: {}, webDir, repoDir });
  assert.equal(skipped.skipped, true);

  await assert.rejects(
    () =>
      syncCaptureExtension({
        env: { LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE: '1' },
        webDir,
        repoDir,
      }),
    /node_modules is missing/,
  );
});
