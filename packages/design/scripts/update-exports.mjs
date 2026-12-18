#!/usr/bin/env node
/**
 * Generates explicit subpath `exports` entries in `packages/design/package.json`
 * from `src/` (mirrors Supabase `packages/ui-patterns/scripts/update-exports.ts`).
 * Keeps existing wildcard fallbacks intact while exposing tree-shakeable entrypoints.
 *
 * Usage: node scripts/update-exports.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(pkgDir, 'src');
const pkgJsonPath = path.join(pkgDir, 'package.json');
const checkMode = process.argv.includes('--check');

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(test|spec|d)\.(ts|tsx)$/.test(entry.name)
    ) {
      acc.push(full);
    }
  }
  return acc;
}

const files = walk(srcDir).sort();
const cssFiles = [];
for (const entry of fs.readdirSync(path.join(srcDir, 'components'), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.css')) cssFiles.push(entry.name);
}
cssFiles.sort();

const exportsMap = {
  '.': {
    types: './dist/index.d.ts',
    import: './dist/index.js',
  },
  './components': {
    types: './dist/components/index.d.ts',
    import: './dist/components/index.js',
  },
};

for (const abs of files) {
  const rel = path.relative(srcDir, abs).replace(/\\/g, '/');
  if (rel === 'index.ts' || rel === 'components/index.ts') continue;
  const noExt = rel.replace(/\.(ts|tsx)$/, '');
  const key = noExt.endsWith('/index') ? `./${noExt.slice(0, -'/index'.length)}` : `./${noExt}`;
  exportsMap[key] = {
    types: `./dist/${noExt}.d.ts`,
    import: `./dist/${noExt}.js`,
  };
}

for (const css of cssFiles) {
  exportsMap[`./components/${css}`] = `./dist/components/${css}`;
}

exportsMap['./ui/*'] = {
  types: './dist/ui/*.d.ts',
  import: './dist/ui/*.js',
};
exportsMap['./components/*.css'] = './dist/components/*.css';
exportsMap['./*'] = {
  types: './dist/*.d.ts',
  import: './dist/*.js',
};

const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
const next = JSON.stringify({ ...pkg, exports: exportsMap }, null, 2) + '\n';
const current = fs.readFileSync(pkgJsonPath, 'utf8');

if (checkMode) {
  if (current !== next) {
    console.error(
      'packages/design/package.json exports are out of date. Run: npm run gen:exports -w @linearbits/design',
    );
    process.exit(1);
  }
  process.exit(0);
}

fs.writeFileSync(pkgJsonPath, next, 'utf8');
console.log(`Updated packages/design/package.json with ${Object.keys(exportsMap).length} exports.`);
