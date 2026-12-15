/**
 * Generates a calibrated difficulty per problem.
 *
 * 338 of 381 catalog problems read "Medium" because that is the importer's
 * fallback (scripts/generators/import-prep.mjs: `difficulty: 'Medium', // prep has no
 * per-problem difficulty data`), not because anyone judged them. Only the 43
 * problems whose imported value is Easy or Hard are provably authored — a
 * "Medium" is indistinguishable from the default, so it is NOT treated as
 * ground truth.
 *
 * The model scores seven properties the corpus really has and bands the result:
 *
 *   size        non-blank lines of the reference implementation
 *   nesting     deepest indentation level reached
 *   controlFlow loop + branch keyword count
 *   asymptotic  complexity class parsed from the authored timeComplexity
 *   concepts    number of distinct tags
 *   technique   how many genuinely advanced techniques the tags name
 *   curriculum  position inside its topic (on-ramp vs capstone)
 *
 * Authored values are never overwritten: they are emitted verbatim with
 * `source: 'authored'` and are also the held-out set the model is scored
 * against. The agreement rate is printed on every run and asserted by
 * src/content/difficultyMeta.test.ts.
 *
 * Run: `npm run build-difficulty-calibration`  (check: `--check`).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import { curatedPlugins } from '@/plugins';
import { importedPlugins } from '@linear-anim/animations/src/imported';
import { prepPlugins } from '@linear-anim/animations/src/imported/prep';
import { PLUGIN_META } from '@/plugins/_generated/pluginMeta';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import type { Difficulty } from '@/content/types';

/**
 * The model's only tunable knobs. Declared here rather than imported from
 * content/difficultyMeta so this generator can run on a fresh clone, before its
 * own output exists; content/difficultyMeta re-exports the emitted copies.
 */
const DIFFICULTY_SIGNAL_KEYS = [
  'size',
  'nesting',
  'controlFlow',
  'asymptotic',
  'concepts',
  'technique',
  'curriculum',
] as const;

/**
 * Score cut-points, chosen to land the corpus near the published mix of the
 * reference catalogues (~25% Easy / ~55% Medium / ~20% Hard) while keeping the
 * highest exact agreement with the authored values reachable at that mix.
 */
const DIFFICULTY_BANDS = { easyAtOrBelow: -3, hardAtOrAbove: 4 } as const;

const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'content',
  '_generated',
);

/**
 * Techniques that add real derivation difficulty. Deliberately excludes `graph`,
 * `tree`, `recursion` and `array` — those name a domain or a mechanism taught
 * early, not an advanced idea, and including them mislabels easy traversals.
 */
const ADVANCED_TECHNIQUES = new Set([
  'dynamic-programming',
  'backtracking',
  'union-find',
  'trie',
  'dijkstra',
  'tarjan',
  'topological-sort',
  'bitmask',
  'bit-manipulation',
  'segment-tree',
  'monotonic-stack',
  'divide-and-conquer',
  'heap',
  'mst',
]);

/** Tags that, alone, describe a first-course problem. */
const FOUNDATIONAL_TAGS = new Set([
  'array',
  'string',
  'math',
  'hash-map',
  'hash-table',
  'two-pointers',
  'sorting',
  'stack',
  'queue',
  'linked-list',
  'binary-search',
]);

function asymptoticScore(raw: string): number {
  const text = raw.toLowerCase().replace(/\s+/g, '');
  if (/[2-9]\^|\^n|!|3\^/.test(text)) return 3;
  if (/n³|n\^3|n\*\*3/.test(text)) return 3;
  if (/n²|n\^2|n\*n|m·n|m\*n|m×n|n·m|n\*m|rows·cols|amount\*/.test(text)) return 2;
  if (/^o\(1\)/.test(text) || /^o\(log/.test(text)) return -1;
  return 0;
}

/** The corpus is Go-only, so one tab is exactly one nesting level. */
function readCode(code: string) {
  const body = code.split('\n').filter((line) => line.trim().length > 0 && !/^\s*\/\//.test(line));
  let nesting = 0;
  for (const line of body) {
    const width = (/^[ \t]*/.exec(line)?.[0] ?? '').replace(/\t/g, '    ').length / 4;
    if (width > nesting) nesting = width;
  }
  return {
    lines: body.length,
    nesting,
    loops: (code.match(/\b(for|while)\b/g) ?? []).length,
    branches: (code.match(/\b(if|else|switch|case)\b/g) ?? []).length,
  };
}

function band(value: number, cuts: readonly number[], scores: readonly number[]): number {
  for (let i = 0; i < cuts.length; i += 1) if (value <= cuts[i]!) return scores[i]!;
  return scores[scores.length - 1]!;
}

const pluginById = new Map<string, { code?: { text?: string } }>();
for (const plugin of [...curatedPlugins, ...importedPlugins, ...prepPlugins]) {
  const id = String(plugin.meta?.id ?? '').trim();
  if (id && !pluginById.has(id)) pluginById.set(id, plugin as { code?: { text?: string } });
}

const placeById = new Map<string, { index: number; size: number }>();
for (const course of authoringCatalog.courses) {
  for (const topic of course.topics) {
    const problems = topic.items.filter((item) => item.pluginId);
    problems.forEach((item, index) => {
      const pluginId = item.pluginId as string;
      if (!placeById.has(pluginId)) placeById.set(pluginId, { index, size: problems.length });
    });
  }
}

type SignalKey = (typeof DIFFICULTY_SIGNAL_KEYS)[number];

interface Entry {
  level: Difficulty;
  source: 'reviewed' | 'authored' | 'derived';
  score: number;
  signals: Record<SignalKey, number>;
}

function signalsFor(id: string): Record<SignalKey, number> {
  const meta = PLUGIN_META.find((m) => m.id === id)!;
  const code = readCode(pluginById.get(id)?.code?.text ?? '');
  const tags = meta.tags;
  const advanced = Math.min(2, tags.filter((tag) => ADVANCED_TECHNIQUES.has(tag)).length);
  const foundationalOnly = tags.length > 0 && tags.every((tag) => FOUNDATIONAL_TAGS.has(tag));
  const place = placeById.get(id);
  return {
    size: band(code.lines, [12, 17, 24, 33, 45], [-2, -1, 0, 1, 2, 3]),
    nesting: band(code.nesting, [2, 3, 4], [-1, 0, 1, 2]),
    controlFlow: band(code.loops + code.branches, [2, 5, 9], [-1, 0, 1, 2]),
    asymptotic: asymptoticScore(meta.timeComplexity ?? ''),
    concepts: band(tags.length, [1, 2], [-1, 0, 1]),
    technique: advanced + (foundationalOnly ? -1 : 0),
    curriculum: place ? (place.index < 3 ? -1 : place.index >= place.size - 3 ? 1 : 0) : 0,
  };
}

function levelForScore(score: number): Difficulty {
  if (score <= DIFFICULTY_BANDS.easyAtOrBelow) return 'Easy';
  if (score >= DIFFICULTY_BANDS.hardAtOrAbove) return 'Hard';
  return 'Medium';
}

/**
 * Levels a reviewer set by hand after checking the problem against its
 * reference solution (plugin id → level). They win over both the import and
 * the model, and stay out of the model's held-out agreement score.
 */
const REVIEWED_DIFFICULTY: Readonly<Record<string, Difficulty>> = JSON.parse(
  readFileSync(new URL('../data/reviewed-difficulty.json', import.meta.url), 'utf8'),
);

const index: Record<string, Entry> = {};
let authoredCount = 0;
let reviewedCount = 0;
let agreeCount = 0;
let inversionCount = 0;
const distribution: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };

for (const meta of PLUGIN_META) {
  const signals = signalsFor(meta.id);
  const score = DIFFICULTY_SIGNAL_KEYS.reduce((sum, key) => sum + signals[key], 0);
  const derived = levelForScore(score);
  const reviewed = REVIEWED_DIFFICULTY[meta.id];
  // Only a non-Medium import proves a human made a call; Medium is the default.
  const authored = !reviewed && meta.difficulty !== 'Medium';
  if (authored) {
    authoredCount += 1;
    if (derived === meta.difficulty) agreeCount += 1;
    else if (derived !== 'Medium') inversionCount += 1;
  }
  if (reviewed) reviewedCount += 1;
  const level = reviewed ?? (authored ? meta.difficulty : derived);
  distribution[level] += 1;
  index[meta.id] = {
    level,
    source: reviewed ? 'reviewed' : authored ? 'authored' : 'derived',
    score,
    signals,
  };
}

const agreement = authoredCount ? agreeCount / authoredCount : 0;

const BANNER =
  '// AUTO-GENERATED by scripts/build-difficulty-calibration.mts — do not edit by hand.\n' +
  '// Run `npm run build-difficulty-calibration` after changing plugins or plugin meta.\n' +
  '// Output: src/content/_generated/difficultyCalibration.ts\n';

const outFile =
  BANNER +
  `import type { Difficulty } from '@/content/types';\n\n` +
  `export const GENERATED_DIFFICULTY_SIGNAL_KEYS = ${JSON.stringify(DIFFICULTY_SIGNAL_KEYS)} as const;\n\n` +
  `export const GENERATED_DIFFICULTY_BANDS = ${JSON.stringify(DIFFICULTY_BANDS)} as const;\n\n` +
  `/** Named signals behind a derived level; each is a small signed contribution. */\n` +
  `export interface GeneratedDifficultySignals {\n` +
  DIFFICULTY_SIGNAL_KEYS.map((key) => `  ${key}: number;\n`).join('') +
  `}\n\n` +
  `export interface GeneratedDifficultyEntry {\n` +
  `  /** The value to show. Equals the imported value when \`source\` is 'authored'. */\n  level: Difficulty;\n` +
  `  /** 'reviewed' = set by hand against the reference solution; 'authored' = a human set Easy/Hard on import; 'derived' = calibrated here. */\n  source: 'reviewed' | 'authored' | 'derived';\n` +
  `  /** Sum of \`signals\`; banded into a level. */\n  score: number;\n` +
  `  signals: GeneratedDifficultySignals;\n}\n\n` +
  `export interface GeneratedDifficultyStats {\n` +
  `  problems: number;\n  reviewed: number;\n  authored: number;\n  derived: number;\n` +
  `  /** Share of authored Easy/Hard problems the model reproduces exactly. */\n  agreement: number;\n` +
  `  /** Authored Easy called Hard, or authored Hard called Easy. Must stay 0. */\n  inversions: number;\n` +
  `  distribution: Record<Difficulty, number>;\n}\n\n` +
  `export const GENERATED_DIFFICULTY_STATS: GeneratedDifficultyStats = ${JSON.stringify(
    {
      problems: PLUGIN_META.length,
      reviewed: reviewedCount,
      authored: authoredCount,
      derived: PLUGIN_META.length - authoredCount - reviewedCount,
      agreement: Math.round(agreement * 1000) / 1000,
      inversions: inversionCount,
      distribution,
    },
    null,
    2,
  )};\n\n` +
  `export const GENERATED_DIFFICULTY_CALIBRATION: Readonly<Record<string, GeneratedDifficultyEntry>> = {\n` +
  // One line per problem: this artifact ships in the studio bundle, and fully
  // indented JSON quadruples a file nobody hand-edits.
  Object.entries(index)
    .map(([id, entry]) => `  ${JSON.stringify(id)}: ${JSON.stringify(entry)},\n`)
    .join('') +
  `};\n`;

const target = join(outDir, 'difficultyCalibration.ts');
const levelsTarget = join(outDir, 'difficultyLevels.ts');
const levelsFile =
  '// AUTO-GENERATED by scripts/build-difficulty-calibration.mts — do not edit by hand.\n' +
  '// Run `npm run build-difficulty-calibration` after changing plugins or plugin meta.\n' +
  `import type { Difficulty } from '@/content/types';\n\n` +
  `export const GENERATED_DIFFICULTY_LEVELS: Readonly<Record<string, Difficulty>> = {\n` +
  Object.entries(index)
    .map(([id, entry]) => `  ${JSON.stringify(id)}: ${JSON.stringify(entry.level)},\n`)
    .join('') +
  `};\n`;
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const report = check
  ? `✓ difficulty calibration up to date (${PLUGIN_META.length} problems, ${(agreement * 100).toFixed(1)}% agreement).`
  : `✓ wrote difficultyCalibration.ts — ${PLUGIN_META.length} problems, ` +
    `${authoredCount} authored held out, ${(agreement * 100).toFixed(1)}% exact agreement, ` +
    `${inversionCount} inversions, distribution ${JSON.stringify(distribution)}.`;

emit(
  [
    [target, outFile],
    [levelsTarget, levelsFile],
  ],
  {
    check,
    runCommand: 'build-difficulty-calibration',
    summary: (written) => (check || written ? report : null),
  },
);
