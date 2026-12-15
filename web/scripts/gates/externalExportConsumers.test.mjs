import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { collectExternalImportInventory, countUnusedExports } from './externalExportConsumers.mjs';

test('counts real external imports while preserving unused symbol and type failures', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'linearbits-export-consumers-'));
  try {
    const root = join(temporary, 'web');
    const external = join(temporary, 'erp');
    mkdirSync(join(root, 'src'), { recursive: true });
    mkdirSync(external);
    writeFileSync(
      join(root, 'tsconfig.json'),
      JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
    );
    writeFileSync(
      join(root, 'src/api.ts'),
      'export const used = 1; export const unused = 2; export type Used = string; export type Unused = number;',
    );
    writeFileSync(
      join(external, 'consumer.ts'),
      `
      import { used as local, unused, type Used as LocalType } from '@/api';
      import 'static-package';
      void import('dynamic-package/editor');
      export { value } from '@scope/reexport';
      export const result: LocalType = String(local);
    `,
    );
    writeFileSync(
      join(external, 'fonts.css'),
      '@font-face { src: url("@fontsource/test/font.woff2"); }',
    );
    const { consumers, dependencies } = collectExternalImportInventory({
      root,
      sourceRoots: [external],
      configPath: join(root, 'tsconfig.json'),
    });
    assert.deepEqual([...consumers.get(join(root, 'src/api.ts'))].sort(), ['Used', 'used']);
    for (const dependency of [
      'static-package',
      'dynamic-package',
      '@scope/reexport',
      '@fontsource/test',
    ]) {
      assert.ok(dependencies.has(dependency), dependency);
    }
    assert.deepEqual(
      countUnusedExports(
        [
          {
            file: 'src/api.ts',
            exports: [{ name: 'used' }, { name: 'unused' }],
            types: [{ name: 'Used' }, { name: 'Unused' }],
          },
        ],
        consumers,
        root,
      ),
      { exports: 1, types: 1 },
    );
    assert.deepEqual(
      countUnusedExports(
        [
          {
            file: 'src/another.ts',
            exports: [{ name: 'used' }],
          },
        ],
        consumers,
        root,
      ),
      { exports: 1, types: 0 },
    );
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test('missing optional external sources never exempt an unused export', () => {
  assert.deepEqual(
    countUnusedExports([{ file: 'src/api.ts', exports: [{ name: 'used' }] }], new Map(), '/web'),
    { exports: 1, types: 0 },
  );
});
