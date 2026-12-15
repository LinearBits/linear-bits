#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const TEXT_EXTENSIONS = new Set([
  '.css',
  '.html',
  '.js',
  '.json',
  '.jsx',
  '.mjs',
  '.mts',
  '.svg',
  '.ts',
  '.tsx',
  '.txt',
  '.webmanifest',
  '.xml',
]);
const GENERATED_OUTPUTS = new Set([
  'web/public/llms-full.txt',
  'web/public/llms.txt',
  'web/public/robots.txt',
  'web/public/sitemap.xml',
]);
const INTERNAL_RUNTIME_EXCLUSIONS = new Set([
  'web/scripts/gates/check-customer-branding.mjs',
  'packages/shared/src/storage/migrateBrandNamespace.ts',
]);
const SOURCE_ROOTS = [
  'web/index.html',
  'web/public',
  'web/scripts',
  'web/src',
  'packages/shared/src',
];

function toRepositoryPath(root, path) {
  return relative(root, path).split(sep).join('/');
}

export function isCustomerRuntimePath(path) {
  if (GENERATED_OUTPUTS.has(path) || INTERNAL_RUNTIME_EXCLUSIONS.has(path)) return false;
  if (path.includes('/generated/') || path.includes('/__generated__/')) return false;
  if (path.includes('/__snapshots__/')) return false;
  if (/\.(?:generated|spec|test|stories?|snap)\.[^.]+$/.test(path)) return false;
  return TEXT_EXTENSIONS.has(extname(path));
}

export function findDeprecatedBrandLabels(path, source) {
  if (!isCustomerRuntimePath(path)) return [];
  const safeSource = source.replace(
    /(?<![\p{L}\p{N}_])Linear Bits LLC(?![\p{L}\p{N}_])/gu,
    'LinearBitsLegalEntity',
  );
  const findings = [];
  for (const match of safeSource.matchAll(/Linear Bits|Linear Pad/g)) {
    const before = safeSource.slice(0, match.index);
    const line = before.split('\n').length;
    const column = match.index - before.lastIndexOf('\n');
    findings.push({ path, line, column, label: match[0] });
  }
  return findings;
}

function collectFiles(path) {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    return entry.isDirectory() ? collectFiles(child) : [child];
  });
}

export function checkCustomerBranding(root = repositoryRoot) {
  return SOURCE_ROOTS.flatMap((sourceRoot) => collectFiles(join(root, sourceRoot)))
    .map((path) => ({ path, repositoryPath: toRepositoryPath(root, path) }))
    .filter(({ repositoryPath }) => isCustomerRuntimePath(repositoryPath))
    .flatMap(({ path, repositoryPath }) =>
      findDeprecatedBrandLabels(repositoryPath, readFileSync(path, 'utf8')),
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const findings = checkCustomerBranding();
  if (findings.length > 0) {
    console.error(`Customer branding check failed (${findings.length}):`);
    for (const finding of findings) {
      console.error(
        `- ${finding.path}:${finding.line}:${finding.column} deprecated ${JSON.stringify(finding.label)}`,
      );
    }
    process.exitCode = 1;
  } else {
    console.log('Customer branding check passed: runtime labels use LinearBits.');
  }
}
