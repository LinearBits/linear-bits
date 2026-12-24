import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const animationRoot = resolve(root, '../packages/anim-animations');
const ignoredNames = new Set(['.git', 'node_modules', 'dist', 'coverage', '.vite-temp']);
const ignoredFiles = new Set([
  'scripts/gates/check-content-provenance.mjs',
  // Build-time company-interview inventory. Learner-facing JSON is rewritten
  // without third-party platform names; these files keep upstream citations.
  'scripts/generators/build-company-interviews.mts',
  // Internal reference data, developer tools, and tests retain source names.
  'scripts/catalog/check-difficulty.mts',
  'scripts/catalog/export-catalog-csv.mts',
  'src/content/catalogLint.test.ts',
  'src/content/companyInterviews.test.ts',
  'src/content/leetcodeReference.ts',
  'src/content/problemTitleRules.ts',
]);
const ignoredDirectories = new Set(['scripts/data/company-interviews']);
const allowedReferences = new Map([
  [
    '../ATTRIBUTIONS.md',
    [
      'The optional practice-pattern extension targets LeetCode.',
      'https://github.com/krishnadey30/LeetCode-Questions-CompanyWise',
    ],
  ],
  ['../README.md', ['Chrome MV3 browser extensions (`creators`, `job-companion`, `leetcode`)']],
]);
// Migration files are checksummed after application; this historical migration
// is intentionally immutable. Migration 163 removes its old learner-facing
// title while preserving the stable template id used by saved plans.
// Migration 169 names competitors only in its header comment, as the recorded
// rationale for a pricing decision — engineering history, never learner-facing
// content — and it is already applied and checksummed.
// Migration 20261217120000 names one only in a table comment, which no learner sees.
const ignoredHistoricalFiles = new Set([
  '../backend/db/migrations/089_crack_code_signal_plan_template.sql',
  '../backend/db/migrations/169_learn_three_cycle_pricing.sql',
  '../backend/db/migrations/369_catalog_titles_difficulty_wings.sql',
  '../backend/db/migrations/372_catalog_heaps_tries_prefix_sum_wings.sql',
  '../backend/db/migrations/20261217120000_study_lists_and_flagship_plans.sql',
]);

const joined = (...parts) => parts.join('');
const spaced = (...parts) => `\\b${parts.join('(?:\\s*|[-_])')}\\b`;
const compactSpaced = (...parts) => `\\b${parts.join('\\s*')}\\b`;
const providerPatterns = [
  [joined('leet', 'code'), new RegExp(spaced('leet', 'code'), 'i')],
  [joined('algo', 'expert'), new RegExp(spaced('algo', 'expert'), 'i')],
  [joined('hacker', 'rank'), new RegExp(spaced('hacker', 'rank'), 'i')],
  [joined('neet', 'code'), new RegExp(spaced('neet', 'code'), 'i')],
  [joined('geeks', 'for', 'geeks'), new RegExp(spaced('geeks', 'for', 'geeks'), 'i')],
  [joined('interview', 'bit'), new RegExp(spaced('interview', 'bit'), 'i')],
  [joined('coding', 'ninja'), new RegExp(spaced('coding', 'ninja'), 'i')],
  ['educative', /\beducative\b/i],
  [joined('algo', 'monster'), new RegExp(spaced('algo', 'monster'), 'i')],
  [joined('at', 'coder'), new RegExp(spaced('at', 'coder'), 'i')],
  ['usaco', /\busaco\b/i],
  [joined('free', 'code', 'camp'), new RegExp(spaced('free', 'code', 'camp'), 'i')],
  [joined('cp', 'algorithms'), new RegExp(spaced('cp', 'algorithms'), 'i')],
  ['toptal', /\btoptal\b/i],
  ['topcoder', /\btopcoder\b/i],
  ['codewars', /\bcodewars\b/i],
  ['codility', /\bcodility\b/i],
  ['codeforces', /\bcodeforces\b/i],
  ['spoj', /\bspoj\b/i],
  [joined('project', 'euler'), new RegExp(spaced('project', 'euler'), 'i')],
  ['kattis', /\bkattis\b/i],
  [joined('code', 'signal'), new RegExp(compactSpaced('code', 'signal'), 'i')],
];

function filesUnder(directory) {
  const files = [];
  const initialStat = statSafe(directory);
  if (initialStat?.isFile()) return [directory];
  if (!initialStat?.isDirectory()) return files;
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (ignoredNames.has(entry.name)) continue;
      const path = join(current, entry.name);
      const rel = relative(root, path);
      if ([...ignoredDirectories].some((dir) => rel === dir || rel.startsWith(`${dir}/`))) {
        continue;
      }
      if (entry.isDirectory()) {
        visit(path);
      } else if (entry.isFile() && !ignoredFiles.has(rel) && !ignoredHistoricalFiles.has(rel)) {
        files.push(path);
      }
    }
  };
  visit(directory);
  return files;
}

function statSafe(path) {
  try {
    return statSync(path);
  } catch {
    return null;
  }
}

const targets = [
  join(root, 'src'),
  join(root, 'server'),
  join(root, 'scripts'),
  join(root, 'public'),
  join(root, 'package.json'),
  join(root, 'vite.config.ts'),
  join(root, '../ATTRIBUTIONS.md'),
  join(root, '../README.md'),
  join(animationRoot, 'src'),
  join(animationRoot, 'manifest.json'),
  join(root, '../backend/internal'),
  join(root, '../backend/db/migrations'),
  join(root, '../backend/db/seeds/content_seed.sql'),
];
const findings = [];
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
for (const target of targets) {
  for (const path of filesUnder(target)) {
    const stat = statSafe(path);
    if (!stat || stat.size > 8 * 1024 * 1024) continue;
    let text;
    try {
      const bytes = readFileSync(path);
      if (bytes.includes(0)) continue;
      text = utf8Decoder.decode(bytes);
    } catch {
      continue;
    }
    const repoPath = relative(root, path);
    const references = allowedReferences.get(repoPath) ?? [];
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      const content = references.reduce(
        (value, reference) => value.replaceAll(reference, ''),
        line,
      );
      for (const [label, pattern] of providerPatterns) {
        if (pattern.test(content)) {
          findings.push(`${repoPath}:${index + 1}: ${label}`);
          break;
        }
      }
    });
  }
}

if (findings.length > 0) {
  console.error('Content provenance check found third-party coding-platform references:');
  for (const finding of [...new Set(findings)].sort()) console.error(`- ${finding}`);
  process.exitCode = 1;
} else {
  console.log('Content provenance check passed.');
}
