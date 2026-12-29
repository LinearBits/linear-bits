#!/usr/bin/env node
/**
 * Guards against silent type-checking and error-handling escapes across
 * `web/src` and `packages/<pkg>/src` production TypeScript files:
 *
 * 1. `@ts-nocheck` is forbidden (zero allowed). Every published package and web
 *    file must typecheck cleanly under strict mode.
 * 2. `eslint-disable*` directives are frozen per file in
 *    `scripts/lib/typeEscapesRatchet.json` and may only shrink.
 * 3. Empty `catch {}` blocks (no statements in the catch block) are frozen per
 *    file and may only shrink; swallowed errors hide production bugs.
 *
 * Uses the TypeScript scanner and AST so string literals (such as runner
 * harness templates) never trigger false positives. Run with `--update` to
 * record drops in the shrink-only baseline (never raises counts or adds files).
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, '../../..');
const BASELINE_FILE = resolve(here, '../lib/typeEscapesRatchet.json');

export function isScannedFile(rel) {
  return (
    /\.(?:ts|tsx)$/.test(rel) &&
    !/\.d\.ts$/.test(rel) &&
    !/(?:^|\/)__tests__\//.test(rel) &&
    !/\.(?:test|spec|testSupport|stories)\.tsx?$/.test(rel) &&
    !/(?:^|[./_])generated(?:[./_]|$)/.test(rel) &&
    !/(?:^|\/)test-?support\//.test(rel)
  );
}

export function analyzeTypeEscapes(source, fileName = 'file.tsx') {
  let tsNocheck = 0;
  let eslintDisable = 0;
  let emptyCatch = 0;

  if (/@ts-nocheck|eslint-disable/.test(source)) {
    const variant = fileName.endsWith('.tsx')
      ? ts.LanguageVariant.TSX
      : ts.LanguageVariant.Standard;
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, variant, source);
    while (true) {
      const token = scanner.scan();
      if (token === ts.SyntaxKind.EndOfFileToken) break;
      if (
        token === ts.SyntaxKind.SingleLineCommentTrivia ||
        token === ts.SyntaxKind.MultiLineCommentTrivia
      ) {
        const text = scanner.getTokenText();
        if (/@ts-nocheck\b/.test(text)) tsNocheck += 1;
        if (/\beslint-disable(?:-next-line|-line)?\b/.test(text)) eslintDisable += 1;
      }
    }
  }

  if (/\bcatch\b/.test(source)) {
    const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isCatchClause(node) && node.block.statements.length === 0) {
        emptyCatch += 1;
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  return { tsNocheck, eslintDisable, emptyCatch };
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules' && name !== 'dist' && name !== '_generated') walk(path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

export function defaultScanRoots(repoRoot = REPO_ROOT) {
  const roots = [];
  const webSrc = join(repoRoot, 'web', 'src');
  if (existsSync(webSrc)) roots.push(webSrc);
  const packagesDir = join(repoRoot, 'packages');
  if (existsSync(packagesDir)) {
    for (const entry of readdirSync(packagesDir).sort()) {
      const pkgSrc = join(packagesDir, entry, 'src');
      if (existsSync(pkgSrc) && statSync(pkgSrc).isDirectory()) {
        roots.push(pkgSrc);
      }
    }
  }
  return roots;
}

export function scanTypeEscapes(roots = defaultScanRoots(), repoRoot = REPO_ROOT) {
  const tsNocheck = {};
  const eslintDisable = {};
  const emptyCatch = {};
  for (const root of roots) {
    for (const path of walk(root)) {
      const rel = relative(repoRoot, path).split('\\').join('/');
      if (!isScannedFile(rel)) continue;
      const counts = analyzeTypeEscapes(readFileSync(path, 'utf8'), rel);
      if (counts.tsNocheck > 0) tsNocheck[rel] = counts.tsNocheck;
      if (counts.eslintDisable > 0) eslintDisable[rel] = counts.eslintDisable;
      if (counts.emptyCatch > 0) emptyCatch[rel] = counts.emptyCatch;
    }
  }
  return { tsNocheck, eslintDisable, emptyCatch };
}

function compareRatchetSection(kind, found, baseline, hint) {
  const problems = [];
  for (const [file, count] of Object.entries(found)) {
    if (!(file in baseline)) {
      problems.push(`${file}: ${count} ${kind}; ${hint}`);
    } else if (count > baseline[file]) {
      problems.push(`${file}: ${count} ${kind}, baseline ${baseline[file]}; counts may only fall`);
    }
  }
  for (const [file, count] of Object.entries(baseline)) {
    const got = found[file] ?? 0;
    if (got < count) {
      problems.push(`${file}: ${got} ${kind}, baseline ${count}; record the drop with --update`);
    }
  }
  return problems;
}

export function compareTypeEscapes(found, baseline) {
  const problems = [];
  for (const [file, count] of Object.entries(found.tsNocheck)) {
    problems.push(
      `${file}: ${count} @ts-nocheck directive(s); remove @ts-nocheck and fix the underlying types`,
    );
  }
  problems.push(
    ...compareRatchetSection(
      'eslint-disable comment(s)',
      found.eslintDisable,
      baseline.eslintDisable ?? {},
      'fix the lint violation instead of suppressing it',
    ),
  );
  problems.push(
    ...compareRatchetSection(
      'empty catch block(s)',
      found.emptyCatch,
      baseline.emptyCatch ?? {},
      'handle, log, or explicitly comment why the error is ignored in a named helper',
    ),
  );
  return problems.sort();
}

function lowerSection(found, baseline) {
  const next = {};
  for (const [file, allowed] of Object.entries(baseline)) {
    const got = found[file] ?? 0;
    if (got > 0) next[file] = Math.min(got, allowed);
  }
  return next;
}

export function lowerTypeEscapesBaseline(found, baseline) {
  return {
    eslintDisable: lowerSection(found.eslintDisable, baseline.eslintDisable ?? {}),
    emptyCatch: lowerSection(found.emptyCatch, baseline.emptyCatch ?? {}),
  };
}

function sortRecord(record) {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

function writeBaseline(baseline) {
  const payload = {
    eslintDisable: sortRecord(baseline.eslintDisable ?? {}),
    emptyCatch: sortRecord(baseline.emptyCatch ?? {}),
  };
  writeFileSync(BASELINE_FILE, `${JSON.stringify(payload, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = scanTypeEscapes();
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    writeBaseline({ eslintDisable: found.eslintDisable, emptyCatch: found.emptyCatch });
    console.error(`✗ wrote ${relative(process.cwd(), BASELINE_FILE)}; review and commit it`);
    process.exit(1);
  }
  if (process.argv.includes('--update')) {
    baseline = lowerTypeEscapesBaseline(found, baseline);
    writeBaseline(baseline);
  }
  const problems = compareTypeEscapes(found, baseline);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exit(1);
  }
  const eslintTotal = Object.values(baseline.eslintDisable ?? {}).reduce((s, n) => s + n, 0);
  const catchTotal = Object.values(baseline.emptyCatch ?? {}).reduce((s, n) => s + n, 0);
  console.log(
    `✓ type-escapes ratchet clean (0 @ts-nocheck, ${eslintTotal} eslint-disable, ${catchTotal} empty catch, shrinking)`,
  );
}
