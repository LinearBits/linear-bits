#!/usr/bin/env node
/** Phase 2 gate — simulators must not use banned hardcoded font sizes or scaffold captions. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
// Simulators live in packages/anim-animations.
const animSrc = join(root, '../packages/anim-animations/src');
const animImported = join(animSrc, 'imported');
const PROBLEM_DIRS = [
  join(animImported, 'simulators/problems'),
  join(animImported, 'prepSimulators/problems'),
];
const BANNED = /text-\[(?:10|11|12|13|14|15)(?:\.\d)?px\]/g;
const CAPTION_SENTINELS = [
  'Describe what',
  'Fill from',
  'Summarise the result',
  'step through the algorithm',
];
const SKIP_CURATED = new Set(['imported', '_stubs', 'content', 'node_modules']);

/** Curated plugin folders under animations/src (n-queens, bubble-sort, …). */
function curatedPluginDirs() {
  if (!existsSync(animSrc)) return [];
  return readdirSync(animSrc)
    .filter((name) => {
      if (SKIP_CURATED.has(name) || name.startsWith('.')) return false;
      const p = join(animSrc, name);
      return statSync(p).isDirectory();
    })
    .map((name) => join(animSrc, name));
}

const scanDirs = [...PROBLEM_DIRS, ...curatedPluginDirs()];
const hits = [];
const captionHits = [];

for (const dir of scanDirs) {
  if (!existsSync(dir)) continue;
  for (const file of walkFiles(
    dir,
    (_path, name) => name.endsWith('.ts') || name.endsWith('.tsx'),
  )) {
    const content = readFileSync(file, 'utf8');
    const rel = relative(root, file).replace(/\\/g, '/');

    BANNED.lastIndex = 0;
    const matches = content.match(BANNED);
    if (matches) {
      hits.push({
        file: rel,
        match: [...new Set(matches)].join(', '),
      });
    }

    for (const sentinel of CAPTION_SENTINELS) {
      if (content.includes(sentinel)) {
        captionHits.push({ file: rel, match: sentinel });
      }
    }
  }
}

let failed = false;
if (hits.length) {
  failed = true;
  console.error('check-simulators: banned font sizes in simulators:\n');
  for (const h of hits) console.error(`  ${h.file}: ${h.match}`);
}
if (captionHits.length) {
  failed = true;
  console.error('check-simulators: scaffold caption sentinels still present:\n');
  for (const h of captionHits) console.error(`  ${h.file}: "${h.match}"`);
}
if (failed) process.exit(1);
console.log('check-simulators: ok');
