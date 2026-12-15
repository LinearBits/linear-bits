import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeDependencyLicenses, softwareLicenses } from './viteSoftwareLicenses.mts';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('the release context carries the first-party grants needed by the browser', () => {
  const context = JSON.parse(readFileSync(join(root, 'scripts/lib/app-context.json'), 'utf8'));
  const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8')
    .split(' AS learn-build')[1]
    .split('\nFROM ')[0];
  const copied = dockerfile
    .split('\n')
    .filter((line) => line.startsWith('COPY ') && line.endsWith(' ./'))
    .flatMap((line) => line.split(/\s+/));
  const output = softwareLicenses(root, []);
  for (const label of output.matchAll(/^linear-bits-oss\/([^/\s]+)$/gm)) {
    assert.ok(context.files.includes(label[1]), label[1]);
    assert.ok(copied.includes(label[1]), label[1]);
    assert.ok(output.includes(readFileSync(join(root, label[1]), 'utf8')), label[1]);
  }
  for (const path of [
    'LICENSE',
    'LICENSE-AGPL',
    'LICENSE-CANVAS.md',
    'packages/sdk/LICENSE',
    'extensions/study-journal/NOTICE',
    'web/public/THIRD-PARTY-NOTICES.txt',
  ]) {
    assert.ok(output.includes('linear-bits-oss/' + path), path);
  }
  assert.equal(output.split('GNU AFFERO GENERAL PUBLIC LICENSE\n').length, 2);
  assert.ok(!output.includes(root));
});

test('a mounted suite must carry real, nonempty terms', (t) => {
  const repoRoot = mkdtempSync(join(tmpdir(), 'license-suite-'));
  t.after(() => rmSync(repoRoot, { recursive: true, force: true }));
  const suite = {
    id: 'memory-language',
    repo: 'linear-memory-language-oss',
    repoRoot,
    mounts: [{ root: 'mounted', sourceDir: 'mounted' }],
  };
  const file = join(repoRoot, 'LICENSE');
  writeFileSync(file, '  ');
  assert.throws(() => softwareLicenses(root, [suite]), /Empty license file/);
  rmSync(file);
  symlinkSync(join(root, 'LICENSE'), file);
  assert.throws(() => softwareLicenses(root, [suite]), /regular license file/);
});

test('supplements apply only to the exact dependency, version and license', () => {
  const generated =
    '# Licenses\n\n## to-style - 1.3.3 (MIT)\n\n## regular - 2.0.0 (MIT)\n\nOriginal terms\n';
  const text = completeDependencyLicenses(root, generated);
  assert.match(text, /Radu Brehar/);
  assert.ok(text.endsWith('Original terms\n'));
  assert.equal(completeDependencyLicenses(root, text), text);
  for (const invalid of [
    generated.replace('1.3.3', '1.4.0'),
    generated.replace('MIT', 'ISC'),
    generated.replace('to-style', 'other'),
    '',
  ]) {
    assert.throws(() => completeDependencyLicenses(root, invalid), /Missing/);
  }
});

test('Fontkit includes the notices for code embedded in its published ES module', () => {
  const text = completeDependencyLicenses(
    root,
    '# Licenses\n\n## @pdf-lib/fontkit - 1.1.1 (MIT)\n',
  );
  for (const notice of [
    'Devon Govett',
    'Andrew Dillon',
    'Copyright Joyent, Inc. and other Node contributors.',
    'Copyright (c) 2012 Niklas von Hertzen',
    'lodash@4.17.15',
    'HarfBuzz',
    'Copyright 2013 Google Inc. All Rights Reserved.',
    'END OF TERMS AND CONDITIONS',
  ]) {
    assert.ok(text.includes(notice), notice);
  }
  assert.equal(completeDependencyLicenses(root, text), text);
});
