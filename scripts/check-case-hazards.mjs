#!/usr/bin/env node
/**
 * Guards against filesystem case-sensitivity hazards that Linux CI cannot see.
 *
 * Detects two classes of issues purely textually (works on any OS):
 *   1. Self-resolving relative imports: `./Admonition` inside `admonition.tsx`
 *      resolves to a directory on Linux, but back to the importing file on
 *      macOS/Windows case-insensitive filesystems.
 *   2. Tracked path case collisions: two git-tracked paths equal when
 *      lowercased collide on macOS/Windows checkouts.
 *
 * Usage: node scripts/check-case-hazards.mjs [--root <dir>]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '_generated',
  '__generated__',
  '.generated',
  'dist',
  'coverage',
]);

const SPECIFIER_PATTERNS = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]/g,
  /\bimport\s+['"]([^'"]+)['"]/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]/g,
];

function stripExtension(basename) {
  const ext = SOURCE_EXTENSIONS.find((candidate) => basename.endsWith(candidate));
  return ext ? basename.slice(0, -ext.length) : basename;
}

function isIgnored(filePath) {
  return filePath.split('/').some((segment) => IGNORED_SEGMENTS.has(segment));
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

export function extractRelativeSpecifiers(source) {
  const cleaned = stripComments(source);
  const specifiers = new Set();
  for (const pattern of SPECIFIER_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(cleaned)) !== null) {
      const specifier = match[1];
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        specifiers.add(specifier);
      }
    }
  }
  return [...specifiers];
}

export function findCaseCollisions(files) {
  const seen = new Map();
  const collisions = new Map();

  const record = (candidate) => {
    const key = candidate.toLowerCase();
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, candidate);
      return;
    }
    if (existing !== candidate) {
      if (!collisions.has(key)) collisions.set(key, new Set([existing]));
      collisions.get(key).add(candidate);
    }
  };

  for (const file of files) {
    const parts = file.split('/');
    for (let i = 1; i <= parts.length; i += 1) {
      record(parts.slice(0, i).join('/'));
    }
  }

  return [...collisions.values()].map((set) => [...set].sort());
}

export function findSelfResolvingImports(files, rootDir) {
  const violations = [];
  for (const relFile of files) {
    if (!SOURCE_EXTENSIONS.some((ext) => relFile.endsWith(ext))) continue;
    const absFile = path.join(rootDir, relFile);
    if (!fs.existsSync(absFile)) continue;
    const source = fs.readFileSync(absFile, 'utf8');
    const dir = path.dirname(relFile);
    const ownName = stripExtension(path.basename(relFile)).toLowerCase();

    for (const specifier of extractRelativeSpecifiers(source)) {
      if (SOURCE_EXTENSIONS.some((ext) => specifier.endsWith(ext))) continue;
      const target = path.posix.normalize(path.posix.join(dir, specifier));
      const sameDir = path.posix.dirname(target).toLowerCase() === dir.toLowerCase();
      const sameName = path.posix.basename(target).toLowerCase() === ownName;
      if (sameDir && sameName) {
        violations.push({ file: relFile, specifier });
      }
    }
  }
  return violations;
}

function listTrackedFiles(rootDir) {
  const stdout = execFileSync('git', ['-C', rootDir, 'ls-files', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout.split('\0').filter(Boolean);
}

function parseRootArg(argv) {
  const roots = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) {
      roots.push(path.resolve(argv[i + 1]));
      i += 1;
    }
  }
  return roots.length > 0 ? roots : [process.cwd()];
}

export function checkCaseHazards(rootDir) {
  const files = listTrackedFiles(rootDir).filter((file) => !isIgnored(file));
  return {
    collisions: findCaseCollisions(files),
    selfImports: findSelfResolvingImports(files, rootDir),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let hasError = false;
  for (const rootDir of parseRootArg(process.argv.slice(2))) {
    const { collisions, selfImports } = checkCaseHazards(rootDir);
    if (collisions.length > 0) {
      hasError = true;
      console.error(`Case collisions detected in ${rootDir}:`);
      for (const group of collisions) console.error(`  - ${group.join(' <-> ')}`);
    }
    if (selfImports.length > 0) {
      hasError = true;
      console.error(`Self-resolving case-insensitive imports detected in ${rootDir}:`);
      for (const { file, specifier } of selfImports) console.error(`  - ${file}: "${specifier}"`);
    }
  }
  if (hasError) process.exit(1);
}
