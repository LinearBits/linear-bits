#!/usr/bin/env node
/**
 * Fill missing conceptual quizzes and apply reviewed curated overrides.
 * Prep simulators are handled by generate-prep-practice-quiz.mjs.
 * Existing imported quizzes and curated quizzes without overrides are preserved by default.
 *
 * Usage:
 *   node scripts/generators/generate-all-problem-quizzes.mjs [--dry-run] [--only curated|imported] [--id problem-id] [--force]
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildProblemQuiz,
  serializeQuiz,
  titleFromId,
  validateQuiz,
} from '../lib/problemQuizBuilder.mjs';
import { CURATED_QUIZ_OVERRIDES } from './curatedQuizOverrides.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const animSrc = join(root, '../packages/anim-animations/src');
const importedManifestPath = join(animSrc, 'imported/manifest.ts');
const importedItemsDir = join(animSrc, 'imported/practice/items');

function parseArgs(argv) {
  const options = { dryRun: false, only: null, filterId: null, force: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--only') {
      options.only = argv[++i]?.trim() || null;
      if (!options.only || !['curated', 'imported'].includes(options.only)) {
        throw new Error('--only requires curated|imported');
      }
    } else if (arg === '--id') {
      options.filterId = argv[++i]?.trim() || null;
      if (!options.filterId) throw new Error('--id requires a problem id');
    } else throw new Error(`unknown option: ${arg}`);
  }
  return options;
}

const { dryRun, only, filterId, force } = parseArgs(process.argv.slice(2));

function parseImportedManifest() {
  if (!existsSync(importedManifestPath)) return [];
  const raw = readFileSync(importedManifestPath, 'utf8');
  const m =
    raw.match(/export const IMPORTED_DATA[^=]*=\s*(\[[\s\S]*\]);/) ||
    raw.match(/export const MANIFEST[^=]*=\s*(\[[\s\S]*\]);/) ||
    raw.match(/=\s*(\[\s*\{[\s\S]*"id":\s*"imp-[\s\S]*\])\s*;/);
  if (!m) {
    return parseImportedLoose(raw);
  }
  try {
    return JSON.parse(m[1]);
  } catch {
    return parseImportedLoose(raw);
  }
}

/** Loose parse when the manifest isn't strict JSON (TS trailing commas, etc.). */
function parseImportedLoose(raw) {
  const entries = [];
  const objRe =
    /\{\s*"id":\s*"([^"]+)"[\s\S]*?"title":\s*"([^"]*)"[\s\S]*?"code":\s*"((?:\\.|[^"\\])*)"/g;
  let m;
  while ((m = objRe.exec(raw))) {
    const id = m[1];
    const title = m[2];
    const blockStart = m.index;
    const blockEnd = Math.min(raw.length, blockStart + 4000);
    const block = raw.slice(blockStart, blockEnd);
    const field = (name) => {
      const fm = block.match(new RegExp(`"${name}":\\s*"((?:\\\\.|[^"\\\\])*)"`));
      return fm ? JSON.parse(`"${fm[1]}"`) : undefined;
    };
    entries.push({
      id,
      title,
      pattern: field('pattern'),
      visual: field('visual'),
      memorize: field('memorize'),
      time: field('time'),
      space: field('space'),
    });
  }
  return entries;
}

/** Find the matching `]` for an array that starts at `openIndex`, ignoring brackets in strings. */
function findMatchingBracket(src, openIndex) {
  let depth = 0;
  let quote = null;
  for (let i = openIndex; i < src.length; i++) {
    const ch = src[i];
    const prev = i > 0 ? src[i - 1] : '';
    if (quote) {
      if (ch === quote && prev !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function hasQuizQuestions(src, start, open) {
  if (start < 0 || open < 0) return false;
  const end = findMatchingBracket(src, open);
  if (end < 0) throw new Error('unclosed quiz array');
  return src.slice(open + 1, end - 1).trim().length > 0;
}

function replaceQuizInBundleFile(src, quizLiteral) {
  const quizStart = src.search(/\bquiz:\s*\[/);
  if (quizStart < 0) throw new Error('no quiz: array found');

  const open = src.indexOf('[', quizStart);
  const end = findMatchingBracket(src, open);
  if (end < 0) throw new Error('unclosed quiz array');

  let after = end;
  while (after < src.length && /\s/.test(src[after])) after++;
  const hadComma = src[after] === ',';
  const replacement = `quiz: ${quizLiteral}${hadComma ? ',' : ''}`;
  const commaEnd = hadComma ? after + 1 : end;
  return src.slice(0, quizStart) + replacement + src.slice(commaEnd);
}

function replaceQuizInPracticeTs(src, quizLiteral) {
  const assignMatch = src.match(/export const quiz(?::\s*QuizQuestion\[\])?\s*=\s*\[/);
  if (!assignMatch || assignMatch.index == null) throw new Error('no export const quiz found');
  const quizStart = assignMatch.index;
  const eq = src.indexOf('=', quizStart);
  const bracket = src.indexOf('[', eq);
  const end = findMatchingBracket(src, bracket);
  if (end < 0) throw new Error('unclosed quiz export');
  let after = end;
  while (after < src.length && /\s/.test(src[after])) after++;
  const hadSemi = src[after] === ';';
  return (
    src.slice(0, quizStart) +
    `export const quiz: QuizQuestion[] = ${quizLiteral}${hadSemi ? ';' : ''}` +
    src.slice(hadSemi ? after + 1 : end)
  );
}

function findCuratedPracticeFiles() {
  const dirs = readdirSync(animSrc, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && d.name !== 'imported')
    .map((d) => d.name)
    // readdir order is filesystem-dependent, so generated output differed between
    // machines and produced noisy, meaningless diffs.
    .sort();
  const files = [];
  for (const dir of dirs) {
    const practicePath = join(animSrc, dir, 'practice.ts');
    if (existsSync(practicePath)) files.push({ id: dir, path: practicePath, dir });
  }
  return files;
}

/** Pull title/summary/tags/complexity from curated plugin index. */
function loadCuratedMeta(dir, id) {
  const candidates = ['index.tsx', 'index.ts', 'plugin.tsx', 'plugin.ts'];
  let title = titleFromId(id);
  let summary = '';
  let tags = [];
  let time = '';
  let space = '';
  for (const name of candidates) {
    const p = join(animSrc, dir, name);
    if (!existsSync(p)) continue;
    const src = readFileSync(p, 'utf8');
    const titleM = src.match(/title:\s*(['"`])([\s\S]*?)\1/);
    if (titleM) title = titleM[2].replace(/\s+/g, ' ').trim() || title;
    const summaryM = src.match(/summary:\s*(['"`])([\s\S]*?)\1/);
    if (summaryM) summary = summaryM[2].replace(/\s+/g, ' ').trim();
    const tagsM = src.match(/tags:\s*\[([^\]]*)\]/);
    if (tagsM) {
      tags = [...tagsM[1].matchAll(/(['"`])([^'"`]+)\1/g)].map((m) => m[2]);
    }
    const timeM = src.match(/timeComplexity:\s*(['"`])([^'"`]+)\1/);
    if (timeM) time = timeM[2];
    const spaceM = src.match(/spaceComplexity:\s*(['"`])([^'"`]+)\1/);
    if (spaceM) space = spaceM[2];
    break;
  }
  // Optional memorize/visual from practice.ts neighbors
  const practicePath = join(animSrc, dir, 'practice.ts');
  let memorize = '';
  let visual = '';
  let pattern = '';
  if (existsSync(practicePath)) {
    const src = readFileSync(practicePath, 'utf8');
    const memM = src.match(/memorize:\s*(['"`])([\s\S]*?)\1/);
    if (memM) memorize = memM[2].replace(/\s+/g, ' ').trim();
    const visM = src.match(/visual:\s*(['"`])([\s\S]*?)\1/);
    if (visM) visual = visM[2].replace(/\s+/g, ' ').trim();
    const patM = src.match(/pattern:\s*(['"`])([\s\S]*?)\1/);
    if (patM) pattern = patM[2].replace(/\s+/g, ' ').trim();
  }
  // Leave pattern empty when only tags exist — buildProblemQuiz's tagToPattern
  // prefers specific algorithm tags (two-pointers) over generic ones (array).
  return { title, summary, tags, time, space, memorize, visual, pattern };
}

let updated = 0;
let preserved = 0;
let helperSkipped = 0;
const allIssues = [];

if (!only || only === 'imported') {
  const imported = parseImportedManifest();
  const byId = Object.fromEntries(imported.map((e) => [e.id, e]));
  const itemFiles = readdirSync(importedItemsDir).filter(
    (name) => name.endsWith('.ts') && (!filterId || name === filterId + '.ts'),
  );

  for (const name of itemFiles.sort()) {
    const id = name.replace(/\.ts$/, '');
    const entry = byId[id];
    const path = join(importedItemsDir, name);
    const src = readFileSync(path, 'utf8');
    if (!/\bquiz:\s*\[/.test(src)) {
      if (/\bquiz:\s*[A-Za-z_$][\w$]*\s*\(/.test(src)) {
        if (force) helperSkipped++;
        else preserved++;
      } else {
        console.warn(`skip imported ${name}: no quiz source`);
      }
      continue;
    }
    const quizAt = src.search(/\bquiz:\s*\[/);
    if (!force && hasQuizQuestions(src, quizAt, src.indexOf('[', quizAt))) {
      preserved++;
      continue;
    }
    const peers = imported.filter((e) => e.id !== id);
    const quiz = buildProblemQuiz({
      id,
      title: entry?.title || titleFromId(id),
      pattern: entry?.pattern,
      visual: entry?.visual,
      memorize: entry?.memorize,
      time: entry?.time,
      space: entry?.space,
      patternPool: peers.map((p) => p.pattern).filter(Boolean),
      peers,
    });
    const issues = validateQuiz(id, quiz);
    if (issues.length) {
      allIssues.push(...issues);
      console.warn(`issues in imported ${name}:`);
      for (const i of issues.slice(0, 3)) console.warn(`  ${i}`);
    }
    const next = replaceQuizInBundleFile(src, serializeQuiz(quiz));
    if (!dryRun) writeFileSync(path, next);
    updated++;
  }
  console.log(`imported practice items: ${itemFiles.length} inspected`);
}

if (!only || only === 'curated') {
  const curated = findCuratedPracticeFiles().filter(({ id }) => !filterId || id === filterId);
  for (const { id, path, dir } of curated) {
    const src = readFileSync(path, 'utf8');
    if (!/export const quiz/.test(src)) {
      console.warn(`skip curated ${id}: no quiz export`);
      continue;
    }
    const quizAt = src.search(/export const quiz(?::\s*QuizQuestion\[\])?\s*=\s*\[/);
    const quizEq = quizAt < 0 ? -1 : src.indexOf('=', quizAt);
    if (
      !force &&
      !CURATED_QUIZ_OVERRIDES[id] &&
      hasQuizQuestions(src, quizAt, src.indexOf('[', quizEq))
    ) {
      preserved++;
      continue;
    }
    const meta = loadCuratedMeta(dir, id);
    const quiz =
      CURATED_QUIZ_OVERRIDES[id] ??
      buildProblemQuiz({
        id,
        title: meta.title || titleFromId(id),
        pattern: meta.pattern,
        visual: meta.visual || meta.summary,
        memorize: meta.memorize || meta.summary,
        summary: meta.summary,
        tags: meta.tags,
        time: meta.time,
        space: meta.space,
      });
    const issues = validateQuiz(id, quiz);
    if (issues.length) {
      allIssues.push(...issues);
      console.warn(`issues in curated ${id}:`);
      for (const i of issues.slice(0, 3)) console.warn(`  ${i}`);
    }
    const next = replaceQuizInPracticeTs(src, serializeQuiz(quiz));
    if (!dryRun) writeFileSync(path, next);
    updated++;
  }
  console.log(`curated practice.ts: ${curated.length} inspected`);
}

console.log(
  `generate-all-problem-quizzes: ${updated} file(s)${dryRun ? ' (dry-run)' : ''}${preserved ? `, ${preserved} preserved` : ''}${helperSkipped ? `, ${helperSkipped} helper-authored skipped` : ''}`,
);
if (force && filterId && helperSkipped) {
  throw new Error('helper-authored quiz cannot be regenerated with --force: ' + filterId);
}
if (filterId && updated === 0 && preserved === 0)
  throw new Error('no quiz source found for ' + filterId);
if (allIssues.length) {
  console.warn(`total issues: ${allIssues.length} (first 12):`);
  for (const i of allIssues.slice(0, 12)) console.warn(`  ${i}`);
  process.exit(1);
}
