import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { erpShellChunkLeaks } from './erpShellChunks.mjs';

function assets(chunks) {
  const dir = mkdtempSync(path.join(tmpdir(), 'erp-shell-chunks-'));
  for (const [name, code] of Object.entries(chunks)) writeFileSync(path.join(dir, name), code);
  return dir;
}

test('the ERP shell may reach its own chunks but not the ERP definitions', () => {
  const dir = assets({
    'ErpShellEntry-a1.js': 'const Rail=lazy(()=>import(`./ErpSidebar-b2.js`));',
    'ErpSidebar-b2.js': 'import{a}from"./erp-shell-core-c3.js";import{m}from"./moduleMenu-d4.js";',
    'erp-shell-core-c3.js': 'export const a=1;',
    'moduleMenu-d4.js': 'export const m=[];const r=()=>import("./ErpRoutes-e5.js");',
    'ErpRoutes-e5.js': 'import{s}from"./erp-suite-commerce-f6.js";',
    'erp-suite-commerce-f6.js': 'export const s=1;',
  });
  try {
    assert.deepEqual(erpShellChunkLeaks(dir), []);
    writeFileSync(path.join(dir, 'erp-shell-core-c3.js'), 'import{c}from"./erp-core-g7.js";');
    writeFileSync(path.join(dir, 'erp-core-g7.js'), 'export const c=1;');
    assert.deepEqual(erpShellChunkLeaks(dir), [
      ['ErpShellEntry-a1.js', 'ErpSidebar-b2.js', 'erp-shell-core-c3.js', 'erp-core-g7.js'],
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a build without the ERP shell has nothing to check', () => {
  const dir = assets({ 'index-a1.js': 'import"./erp-core-b2.js";', 'erp-core-b2.js': '' });
  try {
    assert.deepEqual(erpShellChunkLeaks(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
