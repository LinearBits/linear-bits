#!/usr/bin/env node
/**
 * Fixed font sizes under 12px may only go down (DESIGN.md, "Readable floor").
 * `--update` records a lower count.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const baselinePath = join(root, 'scripts/lib/smallTextRatchet.json');
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
const SMALL_TEXT = /text-\[(?:[7-9]|1[01])(?:\.\d+)?px\]/g;
const isSource = (file) => /\.tsx?$/.test(file) && !/\.(?:test|spec)\.tsx?$/.test(file);

const counts = Object.fromEntries(
  Object.keys(baseline).map((dir) => {
    let count = 0;
    for (const file of walkFiles(join(root, dir), isSource)) {
      count += readFileSync(file, 'utf8').match(SMALL_TEXT)?.length ?? 0;
    }
    return [dir, count];
  }),
);
const grown = Object.keys(baseline).filter((dir) => counts[dir] > baseline[dir]);
const shrunk = Object.keys(baseline).filter((dir) => counts[dir] < baseline[dir]);

if (grown.length > 0) {
  for (const dir of grown) {
    console.error(
      `check-small-text: ${dir} has ${counts[dir]} sizes under 12px, was ${baseline[dir]}`,
    );
  }
  console.error('  Use text-xs or larger. 11px and below is unreadable for many people.');
  process.exit(1);
}
if (shrunk.length > 0) {
  if (process.argv.includes('--update')) {
    writeFileSync(baselinePath, `${JSON.stringify({ ...baseline, ...counts }, null, 2)}\n`);
  } else {
    console.error(`check-small-text: ${shrunk.join(', ')} went down. Record it:`);
    console.error('  node scripts/gates/check-small-text.mjs --update');
    process.exit(1);
  }
}
console.log(`check-small-text: ok (${Object.values(counts).join(' + ')}, shrinking)`);
