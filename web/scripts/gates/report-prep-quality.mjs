#!/usr/bin/env node
/**
 * Rank prep simulators by emit-frame heuristics (same signals as check-prep-sim-quality.mjs).
 * Prints a sorted report — lowest emit counts first — for content triage.
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const animRoot = resolve(here, '../../../packages/anim-animations');
const problemsDir = join(animRoot, 'src/imported/prepSimulators/problems');

if (!existsSync(problemsDir)) {
  console.error(`report-prep-quality: missing ${problemsDir}`);
  console.error('packages/anim-animations must exist in the linear-pad repo.');
  process.exit(1);
}

const files = readdirSync(problemsDir).filter((f) => f.endsWith('.tsx'));
const rows = [];

for (const file of files) {
  const src = readFileSync(join(problemsDir, file), 'utf8');
  if (!/export\s+const\s+simulator\b/.test(src) && !/export\s+function\s+record\b/.test(src)) {
    continue;
  }
  const emits = (src.match(/\bemit\s*\(/g) ?? []).length;
  const usesRecorder = /\bcreate(?:Prep)?Recorder\s*\(/.test(src);
  const lines = src.split('\n').length;
  const weak = emits < 3 && !usesRecorder && lines < 80;
  rows.push({ file, emits, usesRecorder, lines, weak });
}

if (rows.length === 0) {
  console.error('report-prep-quality: no prep simulator files found');
  process.exit(1);
}

rows.sort((a, b) => a.emits - b.emits || a.lines - b.lines || a.file.localeCompare(b.file));

console.log(`prep sim quality report (${rows.length} simulators, lowest emit count first)\n`);
console.log(['emits', 'recorder', 'lines', 'flag', 'file'].map((h) => h.padEnd(10)).join(''));
for (const r of rows) {
  const flag = r.weak ? 'WEAK' : 'ok';
  console.log(
    [
      String(r.emits).padEnd(10),
      (r.usesRecorder ? 'yes' : 'no').padEnd(10),
      String(r.lines).padEnd(10),
      flag.padEnd(10),
      r.file,
    ].join(''),
  );
}

const weak = rows.filter((r) => r.weak).length;
console.log(`\n${weak} flagged under-framed · ${rows.length - weak} look substantial`);
process.exit(0);
