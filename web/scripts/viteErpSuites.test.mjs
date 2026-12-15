import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ERP_SUITES } from '../../packages/sdk/src/module.ts';
import { parseErpSuitesProfile, readErpModuleSuites } from './viteErpSuites.mts';

test('the Vite suite profile reads the SDK suite list and its backend aliases', () => {
  for (const raw of [undefined, '', 'all', '*']) {
    const { active, restricted } = parseErpSuitesProfile(raw);
    assert.deepEqual([...active].sort(), [...ERP_SUITES].sort());
    assert.equal(restricted, false);
  }
  const { active, restricted } = parseErpSuitesProfile('crmops, people');
  assert.deepEqual([...active].sort(), ['crm-ops', 'kernel', 'people']);
  assert.equal(restricted, true);
  assert.throws(() => parseErpSuitesProfile('kernel,nope'), /Unknown ERP suite "nope"/);
});

test('module manifests default to kernel and reject unknown suites', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'erp-suites-'));
  const manifest = (folder, body) => {
    mkdirSync(path.join(dir, folder), { recursive: true });
    writeFileSync(path.join(dir, folder, 'module.ts'), body);
  };
  try {
    manifest('finance/tax', "export default defineModule({ suite: 'finance' });\n");
    manifest('overview/home', 'export default defineModule({});\n');
    manifest('overview/_starter', "export default defineModule({ suite: 'nope' });\n");
    assert.deepEqual(
      [...readErpModuleSuites(dir)],
      [
        ['finance/tax', 'finance'],
        ['overview/home', 'kernel'],
      ],
    );
    manifest('sales/pos', "export default defineModule({ suite: 'nope' });\n");
    assert.throws(() => readErpModuleSuites(dir), /declares unknown suite "nope"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
