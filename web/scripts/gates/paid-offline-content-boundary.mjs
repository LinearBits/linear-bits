#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const learnRoot = resolve(scriptDir, '../..');

export const PRIVATE_CONTENT_SENTINELS = [
  'Go keeps branching deliberately small: conditions have no parentheses',
  'if doubled := number * 2; doubled <= 0 {',
  String.raw`negative\nzero\npositive remainder\nmultiple of three\n`,
  'Which traversal gives the shortest path in an unweighted graph?',
  'BFS — expands nodes in distance rings',
  'BFS reaches every node by the fewest edges first',
  'Sorted array: find two numbers that sum to target in linear time and constant space.',
  'Converging two pointers',
];

const BROWSER_EXTENSIONS = new Set([
  '.css',
  '.html',
  '.js',
  '.json',
  '.mjs',
  '.txt',
  '.webmanifest',
]);
const AUTHORING_DIRS = [
  'src/content/lessons/',
  'src/content/checkpoints/',
  'src/content/patternQuests/',
];
const FORBIDDEN_RUNTIME_BARRELS = [
  "@/content/lessons'",
  '@/content/lessons"',
  "@/content/checkpoints'",
  '@/content/checkpoints"',
  "@/content/patternQuests'",
  '@/content/patternQuests"',
  "from './lessons'",
  'from "./lessons"',
];

export function privateSentinelsIn(text) {
  return PRIVATE_CONTENT_SENTINELS.filter((sentinel) => text.includes(sentinel));
}

function filesUnder(root, accept) {
  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile() && accept(path)) files.push(path);
    }
  };
  visit(root);
  return files;
}

export function auditSourceBoundary(root = learnRoot) {
  const errors = [];
  const publicArtifacts = [
    'src/content/_generated/offlineSnapshot.ts',
    'src/content/_generated/offlineCatalogSnapshot.ts',
    'src/content/_generated/offlineLessonIds.ts',
  ];
  for (const path of publicArtifacts) {
    const absolute = join(root, path);
    const hits = privateSentinelsIn(readFileSync(absolute, 'utf8'));
    if (hits.length) errors.push(`${path}: private sentinels: ${hits.join(' | ')}`);
  }

  const snapshot = readFileSync(join(root, publicArtifacts[0]), 'utf8');
  if (!/"lessons": \{\},\s*"checkpoints": \{\}/u.test(snapshot)) {
    errors.push(`${publicArtifacts[0]}: browser snapshot must contain no lesson/checkpoint bodies`);
  }
  const contractSource = readFileSync(join(root, 'src/lib/freePracticeContract.ts'), 'utf8');
  const contractBlock = contractSource.match(
    /FREE_PRACTICE_ITEM_IDS\s*=\s*\[([\s\S]*?)\]\s*as const/u,
  )?.[1];
  const expectedIds = [...(contractBlock?.matchAll(/'([^']+)'/gu) ?? [])]
    .map((match) => match[1])
    .sort();
  const parseArtifact = (text, name, type) => {
    const payload = text.match(
      new RegExp(`export const ${name} = (\\{[\\s\\S]*\\}) as ${type};`, 'u'),
    )?.[1];
    return payload ? JSON.parse(payload) : null;
  };
  const parsedSnapshot = parseArtifact(snapshot, 'offlineSnapshot', 'OfflineSnapshot');
  const catalogText = readFileSync(join(root, publicArtifacts[1]), 'utf8');
  const parsedCatalog = parseArtifact(
    catalogText,
    'offlineCatalogSnapshot',
    'OfflineCatalogSnapshot',
  );
  for (const [name, artifact] of [
    ['offlineSnapshot', parsedSnapshot],
    ['offlineCatalogSnapshot', parsedCatalog],
  ]) {
    const ids =
      artifact?.courses
        ?.flatMap((course) => course.topics ?? [])
        .flatMap((topic) => topic.items ?? [])
        .map((item) => item.id)
        .sort() ?? [];
    if (JSON.stringify(ids) !== JSON.stringify(expectedIds)) {
      errors.push(`${name}: catalog items must equal the canonical Free practice ids`);
    }
  }
  if (parsedSnapshot?.patterns?.length) {
    errors.push('offlineSnapshot: authored pattern prose must not ship offline');
  }

  const sourceRoot = join(root, 'src');
  const runtimeFiles = filesUnder(sourceRoot, (path) => {
    if (!/\.tsx?$/u.test(path) || /\.test\.tsx?$/u.test(path)) return false;
    const local = relative(root, path).replaceAll('\\', '/');
    return !AUTHORING_DIRS.some((directory) => local.startsWith(directory));
  });
  for (const absolute of runtimeFiles) {
    const text = readFileSync(absolute, 'utf8');
    const hit = FORBIDDEN_RUNTIME_BARRELS.find((fragment) => text.includes(fragment));
    if (hit) errors.push(`${relative(root, absolute)}: runtime imports authored barrel ${hit}`);
  }
  return errors;
}

export function auditDistBoundary(root = learnRoot) {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) return ['dist: production build output is missing'];
  const errors = [];
  for (const absolute of filesUnder(dist, (path) => BROWSER_EXTENSIONS.has(extname(path)))) {
    const hits = privateSentinelsIn(readFileSync(absolute, 'utf8'));
    if (hits.length) {
      errors.push(`${relative(root, absolute)}: private sentinels: ${hits.join(' | ')}`);
    }
  }
  return errors;
}

function run() {
  const flags = new Set(process.argv.slice(2));
  const sourceOnly = flags.has('--source');
  const distOnly = flags.has('--dist');
  if (sourceOnly && distOnly) {
    console.error('Choose --source or --dist, not both.');
    process.exit(2);
  }
  const errors = distOnly
    ? auditDistBoundary()
    : sourceOnly
      ? auditSourceBoundary()
      : [...auditSourceBoundary(), ...auditDistBoundary()];
  if (errors.length) {
    console.error(
      `Paid offline content boundary failed:\n${errors.map((error) => `- ${error}`).join('\n')}`,
    );
    process.exit(1);
  }
  console.log(
    distOnly
      ? '✓ production assets contain no paid lesson/checkpoint sentinels'
      : sourceOnly
        ? '✓ public offline artifacts and runtime imports are paid-content safe'
        : '✓ paid offline content boundary passed',
  );
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? '')) run();
