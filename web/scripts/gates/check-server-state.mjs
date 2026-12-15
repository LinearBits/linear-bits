#!/usr/bin/env node
/**
 * Server state belongs to one query layer, keyed by the account identity, not
 * to each screen (docs/ARCHITECTURE.md). This ratchet counts, per production
 * file under src/, what that layer replaces:
 *
 * - module-state: a top-level `let`, an empty `new Map()`/`WeakMap()`/`Set()`,
 *   or a top-level cache-named binding that holds an object, array or call result. Module state outlives a sign-out
 *   and leaks between accounts.
 * - effect-guard: a `useEffect`/`useLayoutEffect` that guards its own request
 *   with an `AbortController` or a `let cancelled`-style flag. That is a fetch
 *   in an effect, which the query layer does once.
 *
 * Counts may only fall. `--update` records lower counts and drops files that
 * reached zero; it never raises a count or adds a file.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(here, '../../src');
const BASELINE_FILE = resolve(here, '../lib/serverStateRatchet.json');
const KINDS = ['module-state', 'effect-guard'];
const GUARD_FLAG =
  /^(?:is)?(?:cancell?ed|active|alive|ignore|mounted|disposed|stale|live|current)$/i;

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

function isEmptyCollection(node) {
  return (
    node &&
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    ['Map', 'WeakMap', 'Set'].includes(node.expression.text) &&
    (!node.arguments || node.arguments.length === 0)
  );
}

// A cache-named binding is state when it holds a value, not a TTL, a limit or
// a function that clears the real cache.
function holdsState(node) {
  return (
    !!node &&
    (ts.isObjectLiteralExpression(node) ||
      ts.isArrayLiteralExpression(node) ||
      ts.isNewExpression(node) ||
      ts.isCallExpression(node))
  );
}

function isEffectCall(node) {
  if (!ts.isCallExpression(node)) return false;
  const callee = node.expression;
  const name = ts.isIdentifier(callee)
    ? callee.text
    : ts.isPropertyAccessExpression(callee)
      ? callee.name.text
      : '';
  return name === 'useEffect' || name === 'useLayoutEffect';
}

function guardsItself(body) {
  let guarded = false;
  const visit = (node) => {
    if (guarded) return;
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'AbortController'
    ) {
      guarded = true;
      return;
    }
    if (
      ts.isVariableDeclarationList(node) &&
      (node.flags & ts.NodeFlags.Let) !== 0 &&
      node.declarations.some(
        (declaration) =>
          ts.isIdentifier(declaration.name) &&
          GUARD_FLAG.test(declaration.name.text) &&
          declaration.initializer &&
          (declaration.initializer.kind === ts.SyntaxKind.TrueKeyword ||
            declaration.initializer.kind === ts.SyntaxKind.FalseKeyword),
      )
    ) {
      guarded = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return guarded;
}

export function countServerState(source, fileName = 'file.tsx') {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const counts = { 'module-state': 0, 'effect-guard': 0 };
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const isLet = (statement.declarationList.flags & ts.NodeFlags.Let) !== 0;
    for (const declaration of statement.declarationList.declarations) {
      const name = ts.isIdentifier(declaration.name) ? declaration.name.text : '';
      if (
        isLet ||
        isEmptyCollection(declaration.initializer) ||
        (/cache/i.test(name) && holdsState(declaration.initializer))
      ) {
        counts['module-state'] += 1;
      }
    }
  }
  const visit = (node) => {
    if (isEffectCall(node)) {
      const effect = node.arguments[0];
      if (
        effect &&
        (ts.isArrowFunction(effect) || ts.isFunctionExpression(effect)) &&
        guardsItself(effect.body)
      ) {
        counts['effect-guard'] += 1;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return counts;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules') walk(path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

export function scanServerState(srcDir = SRC_DIR) {
  const found = {};
  for (const kind of KINDS) found[kind] = {};
  for (const path of walk(srcDir)) {
    const rel = relative(srcDir, path).split('\\').join('/');
    if (!isScannedFile(rel)) continue;
    const counts = countServerState(readFileSync(path, 'utf8'), rel);
    for (const kind of KINDS) {
      if (counts[kind] > 0) found[kind][rel] = counts[kind];
    }
  }
  return found;
}

export function compareServerState(found, baseline) {
  const problems = [];
  for (const kind of KINDS) {
    const allowed = baseline[kind] ?? {};
    for (const [file, count] of Object.entries(found[kind] ?? {})) {
      if (!(file in allowed)) {
        problems.push(
          `${kind} ${file}: ${count} new; use the query layer (see scripts/gates/check-server-state.mjs)`,
        );
      } else if (count > allowed[file]) {
        problems.push(`${kind} ${file}: ${count}, baseline ${allowed[file]}; counts may only fall`);
      }
    }
    for (const [file, count] of Object.entries(allowed)) {
      const got = found[kind]?.[file] ?? 0;
      if (got < count) {
        problems.push(`${kind} ${file}: ${got}, baseline ${count}; record the drop with --update`);
      }
    }
  }
  return problems.sort();
}

export function lowerBaseline(found, baseline) {
  const next = {};
  for (const kind of KINDS) {
    next[kind] = {};
    for (const [file, allowed] of Object.entries(baseline[kind] ?? {})) {
      const got = found[kind]?.[file] ?? 0;
      if (got > 0) next[kind][file] = Math.min(got, allowed);
    }
  }
  return next;
}

function writeBaseline(baseline) {
  const sorted = {};
  for (const kind of KINDS) {
    sorted[kind] = Object.fromEntries(
      Object.entries(baseline[kind] ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  writeFileSync(BASELINE_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = scanServerState();
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    writeBaseline(found);
    console.error(`✗ wrote ${relative(process.cwd(), BASELINE_FILE)}; review and commit it`);
    process.exit(1);
  }
  if (process.argv.includes('--update')) {
    baseline = lowerBaseline(found, baseline);
    writeBaseline(baseline);
  }
  const problems = compareServerState(found, baseline);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exit(1);
  }
  const total = (kind) => Object.values(baseline[kind]).reduce((sum, n) => sum + n, 0);
  console.log(
    `✓ server-state ratchet clean (${total('module-state')} module-state, ${total('effect-guard')} effect-guard, shrinking)`,
  );
}
