#!/usr/bin/env node
/** Fail if any prep simulator lacks a wired practice.quiz source. */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectPrepSimulatorIds,
  missingPrepIds,
  prepPracticeQuizSource,
  readPrepManifestIds,
} from '../lib/prepCoverage.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
// Prep manifest and simulators live in packages/anim-animations.
const animRoot = join(root, '../packages/anim-animations/src/imported');
const manifestPath = join(animRoot, 'prepManifest.ts');
const simDir = join(animRoot, 'prepSimulators/problems');

let ids;
let withQuiz;
try {
  ids = readPrepManifestIds(manifestPath);
  withQuiz = collectPrepSimulatorIds(simDir, prepPracticeQuizSource);
} catch (error) {
  console.error(`check-prep-quiz-coverage: ${error.message}`);
  process.exit(1);
}

const missing = missingPrepIds(ids, withQuiz);
if (missing.length) {
  console.error(`check-prep-quiz-coverage: ${missing.length} missing practice quiz:\n`);
  for (const id of missing.slice(0, 20)) console.error(`  ${id}`);
  if (missing.length > 20) console.error(`  ... and ${missing.length - 20} more`);
  process.exit(1);
}
console.log(`check-prep-quiz-coverage: ok (${ids.length} prep problems with quiz content)`);
