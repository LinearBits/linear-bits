#!/usr/bin/env node

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

function hasFlag(name) {
  return process.argv.includes(name);
}

const learnRoot = resolve(option('--learn-root') || process.env.LINEAR_LEARN_ROOT || '');
const outputPath = resolve(
  option('--out') || join(import.meta.dirname, '../internal/domains/learning/learning/memory_room_book.json'),
);
const seedSourcePath = join(import.meta.dirname, '../internal/platform/database/seed.go');
if (!option('--learn-root') && !process.env.LINEAR_LEARN_ROOT) {
  throw new Error('pass --learn-root or set LINEAR_LEARN_ROOT');
}

const generated = join(learnRoot, 'src/content/_generated');
const indexSource = readFileSync(join(generated, 'memoryRoomSpecIndex.ts'), 'utf8');
const lexiconSource = readFileSync(join(generated, 'memoryRoomLexicon.ts'), 'utf8');

function capture(source, pattern, label) {
  const match = source.match(pattern);
  if (!match) throw new Error(`could not extract ${label}`);
  return match[1];
}

function parse(source, pattern, label) {
  const literal = capture(source, pattern, label).replace(/,(\s*[}\]])$/, '$1');
  return JSON.parse(literal);
}

const sourceDigest = capture(
  indexSource,
  /MEMORY_ROOM_SPEC_SOURCE_DIGEST = '([^']+)'/,
  'source digest',
);
const grammar = capture(
  indexSource,
  /MEMORY_ROOM_SPEC_GRAMMAR = '([^']+)'/,
  'grammar',
);
const summaries = parse(
  indexSource,
  /MEMORY_ROOM_SPEC_INDEX[^=]*= (\{[\s\S]*?\n\});/,
  'summary index',
);
const aliases = parse(
  indexSource,
  /MEMORY_ROOM_SPEC_ALIASES[^=]*= (\{[\s\S]*?\n\});/,
  'aliases',
);
const lexicon = parse(
  lexiconSource,
  /MEMORY_ROOM_LEXICON = (\{[\s\S]*?\n\}) as \{/,
  'lexicon',
);

const specs = {};
const shardDir = join(generated, 'memoryRoomSpecs');
for (const filename of readdirSync(shardDir).filter((name) => name.endsWith('.ts') && name !== 'index.ts').sort()) {
  const source = readFileSync(join(shardDir, filename), 'utf8');
  const rows = parse(source, /export const SPECS[^=]*= (\[[\s\S]*?\n\]);/, filename);
  for (const spec of rows) {
    if (!spec?.id || specs[spec.id]) throw new Error(`${filename}: blank or duplicate spec id ${spec?.id}`);
    specs[spec.id] = spec;
  }
}

const ids = Object.keys(summaries).sort();
const specIds = Object.keys(specs).sort();
if (ids.length !== 381 || specIds.length !== 381 || ids.join('\n') !== specIds.join('\n')) {
  throw new Error(`expected the same 381 summary/spec ids; summaries=${ids.length}, specs=${specIds.length}`);
}

const rooms = {};
for (const id of ids) rooms[id] = { spec: specs[id], summary: summaries[id] };
const book = { sourceDigest, grammar, aliases, rooms, lexicon };
const rendered = `${JSON.stringify(book)}\n`;
const seedSource = readFileSync(seedSourcePath, 'utf8');
const seedDigestPattern = /(MemoryRoomSeedSourceDigest\s*=\s*")[0-9a-f]{16}(")/;
if (!seedDigestPattern.test(seedSource)) {
  throw new Error(`could not update MemoryRoomSeedSourceDigest in ${seedSourcePath}`);
}
const renderedSeedSource = seedSource.replace(seedDigestPattern, `$1${sourceDigest}$2`);
if (hasFlag('--check')) {
  if (readFileSync(outputPath, 'utf8') !== rendered) {
    throw new Error(`Memory Room export is stale: ${outputPath}`);
  }
  if (seedSource !== renderedSeedSource) {
    throw new Error(`MemoryRoomSeedSourceDigest is stale: ${seedSourcePath}`);
  }
  console.log(`checked ${ids.length} Memory Rooms (${sourceDigest}) at ${outputPath}`);
  process.exit(0);
}
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, rendered);
writeFileSync(seedSourcePath, renderedSeedSource);
console.log(`exported ${ids.length} Memory Rooms (${sourceDigest}) to ${outputPath}`);
