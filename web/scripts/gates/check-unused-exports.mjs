#!/usr/bin/env node
/**
 * Unused-export ratchet.
 *
 * `check:knip` runs `--dependencies --files`, so it catches a whole file that
 * nothing imports but says nothing about a symbol nothing imports. That left
 * ~2000 unused exports and types invisible to every gate — dead code that
 * typechecks, lints and tests clean, and that a reader has no way to tell from
 * live code.
 *
 * This gate does not demand zero. It pins the count and lets it fall: adding a
 * new unused export fails, deleting one lowers the bar. When the number drops,
 * lower BASELINE in the same commit — the check prints the exact line to paste.
 *
 * Note on the number: knip counts a symbol reached only through a namespace
 * import (`registry.ensurePanelNodeRegistered()`) as unused, so the raw total
 * overstates true dead code. That is fine for a ratchet — it is the same
 * measurement every run, so the DIRECTION is honest even where the absolute
 * value is not. Do not treat the baseline as "this many symbols are dead".
 */
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectExternalExportConsumers, countUnusedExports } from './externalExportConsumers.mjs';
import { resolveSiblingSuites } from '../lib/siblingSuites.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Ratchet. Only ever edit this DOWNWARD. */
// 1200/714 -> 1132/701 on 2026-09-16, after the performance pass deleted dead
// surfaces (workspace menu, explorer sheet, catalog tree, module artwork) and the
// barrels that re-exported them.
// 1132/701 -> 1126/669 on 2026-09-19: the Scene Book problem files stopped
// exporting their record arrays and id types, which only their own lookup maps
// read. (The count had crept to 1161/704 in between.)
// 1126 -> 1128 on 2026-09-23: shared API required-key helpers re-exported for admin/billing.
// 1127 -> 1124 on 2026-10-09: hooks the 2026-10-08 performance pass replaced with
// selector hooks were deleted, and helpers only their own module reads un-exported.
// 1123/665 -> 41/23 on 2026-10-14: the module-by-module cleanup deleted dead
// exports across Learn, and knip now scans server/ so judge-only types count as used.
// types 23 -> 14 on 2026-10-14: unused lib/run type re-exports removed in review.
// 40 -> 39 on 2026-10-17: unused lib/run barrel re-exports and three
// module-local exports trimmed before a release (the count had drifted to 52/18).
// 18/11 -> 9/4 on 2026-10-20: cleaned dead exports across study, onboarding,
// canvas layout/store, persistence sync, run harness, draft editor, and block editor.
const BASELINE = { exports: 0, types: 0 };

let raw;
try {
  raw = execFileSync(
    'npx',
    ['knip', '--include', 'exports,types', '--no-progress', '--reporter', 'json'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
  );
} catch (error) {
  // knip exits non-zero when it finds issues, which is the normal case here —
  // its stdout is still the report we want.
  raw = error.stdout ?? '';
  if (!raw.trim()) {
    console.error('✗ knip produced no report:');
    console.error(error.stderr || error.message);
    process.exit(1);
  }
}

let report;
try {
  report = JSON.parse(raw);
} catch {
  console.error('✗ could not parse knip JSON output');
  process.exit(1);
}

const issues = Array.isArray(report?.issues) ? report.issues : [];
const consumers = collectExternalExportConsumers({
  root: ROOT,
  sourceRoots: resolveSiblingSuites(ROOT).flatMap((suite) => suite.graphDirs),
  configPath: resolve(ROOT, 'tsconfig.json'),
});
const counts = countUnusedExports(issues, consumers, ROOT);

const over = [];
for (const kind of ['exports', 'types']) {
  if (counts[kind] > BASELINE[kind]) over.push(`${kind} ${counts[kind]} > ${BASELINE[kind]}`);
}

if (over.length > 0) {
  console.error(`✗ unused ${over.join(', ')}`);
  console.error('  New unused exports were added. Either use them, delete them, or');
  console.error('  drop the `export` keyword if the symbol is module-local.');
  console.error('  Run `npx knip --include exports,types` in web to list them.');
  process.exit(1);
}

const improved = counts.exports < BASELINE.exports || counts.types < BASELINE.types;
console.log(
  `✓ unused exports ${counts.exports}/${BASELINE.exports}, types ${counts.types}/${BASELINE.types}`,
);
if (improved) {
  console.log('  ↓ improved — lower the ratchet in scripts/gates/check-unused-exports.mjs:');
  console.log(`  const BASELINE = { exports: ${counts.exports}, types: ${counts.types} };`);
}
