#!/usr/bin/env node
/**
 * Gate prep simulator recording quality.
 * After extraction, simulators live in packages/anim-animations.
 * Asserts each prep simulator module exports a simulator (or record) and is non-trivial.
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const animRoot = resolve(here, '../../../packages/anim-animations');
const problemsDir = join(animRoot, 'src/imported/prepSimulators/problems');

if (!existsSync(problemsDir)) {
  console.error(`check-prep-sim-quality: missing ${problemsDir}`);
  console.error('packages/anim-animations must exist in the linear-pad repo.');
  process.exit(1);
}

const files = readdirSync(problemsDir).filter((f) => f.endsWith('.tsx'));
let checked = 0;
let weak = 0;

for (const file of files) {
  const src = readFileSync(join(problemsDir, file), 'utf8');
  if (!/export\s+const\s+simulator\b/.test(src) && !/export\s+function\s+record\b/.test(src)) {
    continue;
  }
  checked += 1;
  // Prefer emit( counts; also accept createPrepRecorder / createRecorder usage
  // (those helpers emit internally via multiple calls that may be aliased).
  const emits = (src.match(/\bemit\s*\(/g) ?? []).length;
  const usesRecorder = /\bcreate(?:Prep)?Recorder\s*\(/.test(src);
  const usesDatabaseFactory = /\bmakeDatabaseInterviewSimulator\s*\(/.test(src);
  const lines = src.split('\n').length;
  if (emits < 3 && !usesRecorder && !usesDatabaseFactory && lines < 80) {
    weak += 1;
    console.warn(
      `⚠ ${file}: under-framed (emits=${emits}, recorder=${usesRecorder}, lines=${lines})`,
    );
  }
}

if (checked === 0) {
  console.error('check-prep-sim-quality: no prep simulator files found');
  process.exit(1);
}

if (weak > 0) {
  console.error(`✗ ${weak}/${checked} prep simulators look under-framed`);
  process.exit(1);
}

console.log(`✓ prep sim quality: ${checked} simulators look substantial`);
process.exit(0);
