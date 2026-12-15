#!/usr/bin/env node
/**
 * Generate initial conceptual practice quizzes for prep simulators without one.
 * Uses prepManifest metadata (pattern, visual, memorize, complexity) — no code snippets.
 * Reviewed quizzes are preserved unless --force is explicitly requested.
 *
 * Usage:
 *   node scripts/generators/generate-prep-practice-quiz.mjs [--dry-run] [--topic trees] [--force]
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepPracticeQuizSource, readPrepManifestIds } from '../lib/prepCoverage.mjs';
import { buildProblemQuiz, serializeQuiz, validateQuiz } from '../lib/problemQuizBuilder.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const animImported = join(root, '../packages/anim-animations/src/imported');
const manifestPath = join(animImported, 'prepManifest.ts');
const simDir = join(animImported, 'prepSimulators/problems');

function parseArgs(argv) {
  const options = { dryRun: false, topic: null, force: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--topic') {
      options.topic = argv[++i]?.trim() || null;
      if (!options.topic) throw new Error('--topic requires a topic id');
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

const { dryRun, topic: topicFilter, force } = parseArgs(process.argv.slice(2));

function parsePrepData() {
  const raw = readFileSync(manifestPath, 'utf8');
  const m = raw.match(/export const PREP_DATA[^=]*=\s*(\[[\s\S]*\]);/);
  if (!m) throw new Error('Could not parse prepManifest.ts');
  const allowedIds = new Set(readPrepManifestIds(manifestPath));
  return JSON.parse(m[1]).filter((entry) => allowedIds.has(entry.id));
}

function ensureQuizImport(src) {
  if (/type QuizQuestion/.test(src)) {
    return src
      .replace(
        /\nimport type \{ QuizQuestion \} from '\.\.\/\.\.\/\.\.\/\.\.\/core\/types';\n/,
        '\n',
      )
      .replace(/import \{ ([^}]+) \} from '\.\.\/\.\.\/\.\.\/\.\.\/core\/types';/, (m, types) => {
        if (types.includes('QuizQuestion')) {
          return `import { ${types.replace(/\s+,/g, ',').replace(/,\s+/g, ', ').trim()} } from '../../../../core/types';`;
        }
        return `import { ${types.trim()}, type QuizQuestion } from '../../../../core/types';`;
      });
  }
  return src.replace(
    /import \{ ([^}]+) \} from '\.\.\/\.\.\/\.\.\/\.\.\/core\/types';/,
    (m, types) => `import { ${types.trim()}, type QuizQuestion } from '../../../../core/types';`,
  );
}

function stripExistingPractice(src) {
  return src
    .replace(/\nconst practiceQuiz: QuizQuestion\[\] = \[[\s\S]*?\];\n/g, '\n')
    .replace(/\n {2}practice: \{ quiz: practiceQuiz \},\n/g, '\n');
}

function injectPractice(src, quiz) {
  let out = stripExistingPractice(src);
  out = ensureQuizImport(out);

  const quizBlock = `\nconst practiceQuiz: QuizQuestion[] = ${serializeQuiz(quiz)};\n`;

  const simMatch = out.match(/export const simulator: ProblemSimulator = \{/);
  if (!simMatch) throw new Error('Could not find simulator export');

  const insertAt = simMatch.index;
  out = out.slice(0, insertAt) + quizBlock + out.slice(insertAt);

  out = out.replace(
    /export const simulator: ProblemSimulator = \{\n/,
    'export const simulator: ProblemSimulator = {\n  practice: { quiz: practiceQuiz },\n',
  );

  return out;
}

const PREP_DATA = parsePrepData();
const byId = Object.fromEntries(PREP_DATA.map((e) => [e.id, e]));

let updated = 0;
let skipped = 0;
let preserved = 0;
let helperSkipped = 0;
const allIssues = [];

for (const name of readdirSync(simDir)
  .filter((n) => n.endsWith('.tsx'))
  .sort()) {
  const path = join(simDir, name);
  const src = readFileSync(path, 'utf8');
  const idMatch = src.match(/manifestId\s*=\s*['"]([^'"]+)['"]/);
  if (!idMatch) {
    console.warn(`skip ${name}: no manifestId`);
    skipped++;
    continue;
  }
  const entry = byId[idMatch[1]];
  if (!entry) {
    console.warn(`skip ${name}: unknown manifest id ${idMatch[1]}`);
    skipped++;
    continue;
  }
  if (topicFilter && entry.topic !== topicFilter) continue;
  const hasQuizDeclaration = /const practiceQuiz\s*:/.test(src);
  const quizSource = prepPracticeQuizSource(src);
  if (quizSource === 'course-pack' || (quizSource === 'inline' && !force)) {
    preserved++;
    continue;
  }
  if (hasQuizDeclaration && !/const practiceQuiz:\s*QuizQuestion\[\]\s*=\s*\[/.test(src)) {
    helperSkipped++;
    continue;
  }

  const topicPeers = PREP_DATA.filter((s) => s.topic === entry.topic && s.id !== entry.id);
  const quiz = buildProblemQuiz({
    id: entry.id,
    title: entry.title,
    pattern: entry.pattern,
    visual: entry.visual,
    memorize: entry.memorize,
    time: entry.time,
    space: entry.space,
    patternPool: topicPeers.map((s) => s.pattern).filter(Boolean),
    peers: topicPeers,
  });

  const issues = validateQuiz(entry.id, quiz);
  if (issues.length) {
    allIssues.push(...issues);
    console.warn(`issues in ${name}:`);
    for (const i of issues.slice(0, 4)) console.warn(`  ${i}`);
  }

  const next = injectPractice(src, quiz);
  if (!dryRun) writeFileSync(path, next);
  updated++;
}

console.log(
  `generate-prep-practice-quiz: ${updated} file(s)${dryRun ? ' (dry-run)' : ''}${preserved ? `, ${preserved} preserved` : ''}${helperSkipped ? `, ${helperSkipped} helper-authored skipped` : ''}${skipped ? `, ${skipped} skipped` : ''}`,
);
if (allIssues.length) {
  console.warn(`total issues: ${allIssues.length} (first 8):`);
  for (const i of allIssues.slice(0, 8)) console.warn(`  ${i}`);
  process.exit(1);
}
