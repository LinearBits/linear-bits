#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = join(SCRIPT_DIR, '../..');

export const FORBIDDEN_BROWSER_IMPORTS = [
  '@linearbits/shared/assets/problem-room-selections',
  '@linearbits/shared/assets/problem-room-runtime-selections',
  '@/content/_generated/problemMemoryRoomIndex',
  '@/content/_generated/memoryRoomSpecIndex',
  '@/content/_generated/memoryRoomSpecs/',
  '@/content/_generated/memoryRoomLexicon',
  '@/content/memoryRoomSpecs',
];

export const FORBIDDEN_DIST_SENTINELS = [
  'problemsWithTwoPublishedRooms',
  'selectedCatalogEntry',
  'sourceInventoryGeneratedAt',
  'low and high at the ends; sum too big, move high in; too small, move low in; equal, return',
  'A whitewashed pantry with one run of four open bins along a counter',
];

export const MIN_TURN_LENGTH = 12;

/**
 * `local*` modules production imports: id lists, and the scene-book helper,
 * which reads only the published scene-book variants the main bundle already
 * carries.
 */
export const PUBLIC_DEPTH_ROOM_MODULES = new Set([
  'localDepthRoomAliases',
  'localCourseDepthInventory',
  'localSceneBookMemoryRooms',
]);

/**
 * The depth-room authoring modules (`memory-room/local*.ts`), which carry every
 * room's code, facts and probes. Production loads only
 * `depthRoomSummaries.generated.ts`; a chunk named after one of these in `dist`
 * means a production import escaped its `import.meta.env.DEV` guard.
 */
export function depthRoomAuthoringModules(learnRoot = LEARN_ROOT) {
  return readdirSync(join(learnRoot, 'src/surfaces/learning/learn/memory-room'))
    .filter((name) => /^local.*\.ts$/.test(name) && !/\.(?:test|spec)\.ts$/.test(name))
    .map((name) => name.slice(0, -'.ts'.length))
    .filter((name) => !PUBLIC_DEPTH_ROOM_MODULES.has(name));
}

/** Turns Learn already ships verbatim in public lesson anchors and problem summaries. */
export const PUBLIC_REUSED_TURNS = new Set([
  'Best unless it makes three',
  'Adds and removes cancel out',
  'Each letter keeps one partner',
  'Seen before? Reuse its copy',
  'Same letter counts, same hook',
  'Same letter gaps, wrapped round',
  'Whole total minus the parts.',
  'keep only the last two',
  'pop, emit, push children reversed',
]);

function readApprovedCues(learnRoot) {
  const source = readFileSync(join(learnRoot, 'src/content/approvedPublicProblemRooms.ts'), 'utf8');
  const cues = new Map();
  const entry = /^ {2}['"]?([\w-]+)['"]?: \{[\s\S]*?\bcue:\s*(['"])((?:\\.|(?!\2).)*)\2/gm;
  for (const match of source.matchAll(entry)) cues.set(match[1], match[3]);
  return cues;
}

/** Paid `turn` cues from the generated room specs, minus Learn's approved public rooms and cues. */
export function paidRoomTurns(learnRoot = LEARN_ROOT) {
  const approved = readApprovedCues(learnRoot);
  const approvedCues = new Set([...approved.values()].map((cue) => cue.toLowerCase()));
  const specDir = join(learnRoot, 'src/content/_generated/memoryRoomSpecs');
  const turns = new Set();
  const room = /^ {4}"id": "([^"]+)"[\s\S]*?^ {4}"turn": ("(?:\\.|[^"\\])*")/gm;
  for (const name of readdirSync(specDir)) {
    if (extname(name) !== '.ts') continue;
    for (const [, id, literal] of readFileSync(join(specDir, name), 'utf8').matchAll(room)) {
      const turn = JSON.parse(literal).trim();
      if (approved.has(id) || approvedCues.has(turn.toLowerCase())) continue;
      if (turn.length >= MIN_TURN_LENGTH && !PUBLIC_REUSED_TURNS.has(turn)) turns.add(turn);
    }
  }
  return [...turns];
}

/** Paid `turn` lines of the depth rooms authored in `memory-room/local*.ts`, minus approved public cues. */
export function paidDepthRoomTurns(learnRoot = LEARN_ROOT) {
  const approvedCues = new Set(
    [...readApprovedCues(learnRoot).values()].map((cue) => cue.toLowerCase()),
  );
  const roomDir = join(learnRoot, 'src/surfaces/learning/learn/memory-room');
  const turns = new Set();
  const turn = /^\s*turn:\s*(['"])((?:\\.|(?!\1).)*)\1/gm;
  for (const name of readdirSync(roomDir)) {
    if (!/^local.*\.ts$/.test(name) || /\.(?:test|spec)\.ts$/.test(name)) continue;
    for (const [, , literal] of readFileSync(join(roomDir, name), 'utf8').matchAll(turn)) {
      const text = literal.replace(/\\(.)/g, '$1').trim();
      if (approvedCues.has(text.toLowerCase()) || PUBLIC_REUSED_TURNS.has(text)) continue;
      if (text.length >= MIN_TURN_LENGTH) turns.add(text);
    }
  }
  return [...turns];
}

function filesUnder(root, include) {
  const files = [];
  const visit = (path) => {
    for (const name of readdirSync(path)) {
      const child = join(path, name);
      const stat = statSync(child);
      if (stat.isDirectory()) visit(child);
      else if (include(child)) files.push(child);
    }
  };
  visit(root);
  return files;
}

export function scanMemoryRoomSource(sourceRoot = join(LEARN_ROOT, 'src')) {
  const failures = [];
  const files = filesUnder(
    sourceRoot,
    (path) =>
      ['.ts', '.tsx'].includes(extname(path)) &&
      !/\.(?:test|spec)\.[^.]+$/.test(path) &&
      !path.includes(`${join('src', 'content', '_generated')}/`) &&
      !path.endsWith(join('src', 'content', 'memoryRoomSpecs.ts')),
  );
  for (const path of files) {
    const source = readFileSync(path, 'utf8');
    for (const sentinel of FORBIDDEN_BROWSER_IMPORTS) {
      if (source.includes(sentinel)) {
        failures.push(`${relative(sourceRoot, path)} imports ${sentinel}`);
      }
    }
  }
  return failures;
}

export function scanMemoryRoomDist(
  distRoot = join(LEARN_ROOT, 'dist'),
  turns = [...new Set([...paidRoomTurns(), ...paidDepthRoomTurns()])],
) {
  if (!existsSync(distRoot)) return ['dist is missing'];
  const failures = [];
  const turnPattern = turns.length
    ? new RegExp(turns.map((turn) => turn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
    : null;
  const files = filesUnder(distRoot, (path) => ['.js', '.json', '.html'].includes(extname(path)));
  const authoringModules = depthRoomAuthoringModules();
  for (const path of files) {
    const chunk = basename(path);
    if (authoringModules.some((name) => chunk.startsWith(`${name}-`))) {
      failures.push(`${relative(distRoot, path)} is a depth-room authoring chunk`);
    }
    const source = readFileSync(path, 'utf8');
    for (const sentinel of FORBIDDEN_DIST_SENTINELS) {
      if (source.includes(sentinel)) {
        failures.push(
          `${relative(distRoot, path)} contains paid sentinel ${JSON.stringify(sentinel)}`,
        );
      }
    }
    if (!turnPattern) continue;
    const leaked = new Set(source.match(turnPattern) ?? []);
    if (leaked.size) {
      const sample = [...leaked].slice(0, 3).map((turn) => JSON.stringify(turn));
      failures.push(
        `${relative(distRoot, path)} contains ${leaked.size} paid room turn(s): ${sample.join(', ')}${leaked.size > 3 ? ', …' : ''}`,
      );
    }
  }
  return failures;
}

function main() {
  const failures = [...scanMemoryRoomSource(), ...scanMemoryRoomDist()];
  if (failures.length) {
    console.error('check:paid-memory-room-bundle: failures:');
    for (const failure of failures) console.error(`  ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log('check:paid-memory-room-bundle: ok');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
