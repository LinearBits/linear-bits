#!/usr/bin/env node
// Content gates for a release: when a change touches the sibling pins, the
// pack catalog, the seeds or the content sources, check every generated
// content artifact against the pinned course packs and encyclopedia, and run
// the course review and lesson-link tests. A release that changes only
// content otherwise runs no content checks at all.
//
//   node scripts/release/content-gates.mjs --base <git-ref>   # only if content changed since <ref>
//   node scripts/release/content-gates.mjs                    # always
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const CONTENT_PATHS = [
  '.github/workspace-revisions.json',
  'backend/packs/',
  'backend/db/seeds/',
  'backend/internal/domains/learning/techskills/tech_skills.json',
  'backend/internal/platform/itemalias/',
  'web/src/content/',
  'web/src/lib/_generated/',
  'web/scripts/generators/',
  'packages/sdk/',
];

export const CONTENT_GATES = [
  ['npm', ['--prefix', 'web', 'run', 'check-pack-catalog']],
  ['npm', ['--prefix', 'web', 'run', 'check-content-sql']],
  ['npm', ['--prefix', 'web', 'run', 'check-browse-taxonomy']],
  ['npm', ['--prefix', 'web', 'run', 'check-tech-skills']],
  ['npm', ['--prefix', 'web', 'run', 'check-content-snapshot']],
  ['npm', ['--prefix', 'web', 'run', 'check:course-review']],
  [
    'npm',
    [
      'exec',
      '--workspace',
      'web',
      '--',
      'vitest',
      'run',
      'src/content/encyclopediaLessonLinks.test.ts',
    ],
  ],
  ['go', ['-C', 'backend', 'test', './internal/platform/itemalias', '-count=1']],
  [
    'go',
    [
      '-C',
      'backend',
      'test',
      './internal/domains/learning/content',
      '-run',
      '^TestCommittedCoursePackCatalogIsValid$',
      '-count=1',
    ],
  ],
];

/** Whether any of `files` (repo-relative) feeds the content artifacts. */
export function touchesContent(files) {
  return files.some((file) =>
    CONTENT_PATHS.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path)),
  );
}

/** Tracked files that differ between `base` and the working tree, plus untracked ones. */
export function changedFiles(base, cwd = repoRoot) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  return [
    ...git('diff', '--name-only', base, '--').split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(Boolean);
}

export function runContentGates({ base, cwd = repoRoot, env = process.env, run = spawnSync } = {}) {
  if (base && !touchesContent(changedFiles(base, cwd))) {
    console.log(`==> No content changes since ${base.slice(0, 8)}; skipping the content gates.`);
    return true;
  }
  const childEnv = {
    LINEARBITS_REQUIRE_COURSES_SOURCE: '1',
    LINEARBITS_REQUIRE_ENCYCLOPEDIA_SOURCE: '1',
    ...env,
  };
  for (const [command, args] of CONTENT_GATES) {
    console.log(`==> ${command} ${args.join(' ')}`);
    const result = run(command, args, { cwd, env: childEnv, stdio: 'inherit' });
    if (result.status !== 0) {
      console.error(`Content gate failed: ${command} ${args.join(' ')}`);
      return false;
    }
  }
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf('--base');
  const base = baseIndex >= 0 ? args[baseIndex + 1] : undefined;
  if (baseIndex >= 0 && !base) {
    console.error('Usage: node scripts/release/content-gates.mjs [--base <git-ref>]');
    process.exit(2);
  }
  process.exit(runContentGates({ base }) ? 0 : 1);
}
