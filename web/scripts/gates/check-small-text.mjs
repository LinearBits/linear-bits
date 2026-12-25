#!/usr/bin/env node
/**
 * Fixed font sizes under 12px may only go down (DESIGN.md, "Readable floor").
 * `--update` records a lower count.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareSmallText,
  countSmallText,
  readSmallTextBaseline,
  SMALL_TEXT_HINT,
  writeSmallTextBaseline,
} from '@linearbits/arch-tools/small-text';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const baselinePath = join(root, 'scripts/lib/smallTextRatchet.json');
const baseline = readSmallTextBaseline(baselinePath);
const isSource = (file) => /\.tsx?$/.test(file) && !/\.(?:test|spec)\.tsx?$/.test(file);

// Assign every file to its most-specific configured scope so nested scopes
// (such as src/surfaces/platform/admin inside src) are never double-counted.
const resolvedScopes = Object.keys(baseline).map((dir) => ({ dir, abs: resolve(root, dir) }));
const counts = Object.fromEntries(
  resolvedScopes.map(({ dir, abs }) => {
    const nestedPrefixes = resolvedScopes
      .filter((other) => other.abs !== abs && other.abs.startsWith(abs + sep))
      .map((other) => other.abs + sep);
    const total = walkFiles(abs, isSource)
      .filter((file) => !nestedPrefixes.some((prefix) => file.startsWith(prefix)))
      .reduce((sum, file) => sum + countSmallText(readFileSync(file, 'utf8')), 0);
    return [dir, total];
  }),
);
const { grown, shrunk } = compareSmallText(counts, baseline);

if (grown.length > 0) {
  for (const dir of grown) {
    console.error(
      `check-small-text: ${dir} has ${counts[dir]} sizes under 12px, was ${baseline[dir]}`,
    );
  }
  console.error(`  ${SMALL_TEXT_HINT}`);
  process.exit(1);
}
if (shrunk.length > 0) {
  if (process.argv.includes('--update')) {
    writeSmallTextBaseline(baselinePath, counts);
  } else {
    console.error(`check-small-text: ${shrunk.join(', ')} went down. Record it:`);
    console.error('  node scripts/gates/check-small-text.mjs --update');
    process.exit(1);
  }
}
console.log(`check-small-text: ok (${Object.values(counts).join(' + ')}, shrinking)`);
