import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findSecretLeaks } from './assertNoSecretLeaks.lib.mjs';

test('secret scan finds exact sentinels and honors explicit protected-file exclusions', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'learn-secret-scan-'));
  try {
    const protectedDir = path.join(root, 'protected');
    await mkdir(protectedDir);
    const expected = path.join(protectedDir, 'env');
    const leaked = path.join(root, 'audit.log');
    await writeFile(expected, 'audit-secret-value');
    await writeFile(leaked, 'safe output');
    const clean = await findSecretLeaks({
      secrets: ['audit-secret-value'],
      targets: [root],
      excluded: [expected],
    });
    assert.deepEqual(clean.leaks, []);
    await writeFile(leaked, 'prefix audit-secret-value suffix');
    const report = await findSecretLeaks({
      secrets: ['audit-secret-value'],
      targets: [root],
      excluded: [expected],
    });
    assert.deepEqual(report.leaks, [leaked]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('secret scan fails closed without sentinels or targets', async () => {
  await assert.rejects(() => findSecretLeaks({ secrets: [], targets: [] }), /sentinel/);
  await assert.rejects(
    () => findSecretLeaks({ secrets: ['audit-secret-value'], targets: [] }),
    /target/,
  );
});
